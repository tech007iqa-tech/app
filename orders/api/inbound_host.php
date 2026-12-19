<?php
/**
 * Inbound Terminal Host Configuration, Live Health Check & Remote Sync API
 * Stores remote sampleWHdata host URL in warehouse.db (settings table),
 * checks live connectivity with automatic fallback to local ../sampleWHdata,
 * and syncs committed intake rows from a remote LAN workstation into local intake.db.
 */

require_once __DIR__ . '/../core/ApiResponse.php';
require_once __DIR__ . '/../core/database.php';
require_once __DIR__ . '/../../core/Security.php';
if (file_exists(__DIR__ . '/../core/Audit.php')) {
    require_once __DIR__ . '/../core/Audit.php';
}

ApiResponse::requireAuth();

function inbound_get_setting(PDO $conn_wh, string $key, string $default = ''): string
{
    $stmt = $conn_wh->prepare("SELECT value FROM settings WHERE key = ? LIMIT 1");
    $stmt->execute([$key]);
    $val = $stmt->fetchColumn();
    return ($val !== false && $val !== null) ? (string)$val : $default;
}

function inbound_set_setting(PDO $conn_wh, string $key, string $value): void
{
    $stmt = $conn_wh->prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
    $stmt->execute([$key, $value]);
}

/**
 * Normalizes and validates an HTTP/HTTPS base URL pointing to a sampleWHdata folder.
 * Returns '' for blank input (use local default) or throws InvalidArgumentException.
 */
function inbound_normalize_host_url(string $raw): string
{
    $url = trim($raw);
    if ($url === '') {
        return '';
    }
    if (preg_match('/[\x00-\x1F\x7F\s]/', $url)) {
        throw new InvalidArgumentException('URL cannot contain spaces or control characters.');
    }
    if (!preg_match('#^https?://#i', $url)) {
        $url = 'http://' . $url;
    }
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        throw new InvalidArgumentException('Enter a valid URL (e.g. http://192.168.3.200/sampleWHdata).');
    }
    $scheme = strtolower($parts['scheme']);
    if (!in_array($scheme, ['http', 'https'], true)) {
        throw new InvalidArgumentException('Only http:// and https:// URLs are allowed.');
    }

    $port = !empty($parts['port']) ? ':' . (int)$parts['port'] : '';
    $path = isset($parts['path']) ? $parts['path'] : '';
    // Strip trailing file names if user pasted audit.html / process.php / history.html
    $path = preg_replace('#/(?:audit\.html|history\.html|settings\.html|process\.php)$#i', '', $path);
    $path = rtrim($path, '/');

    return $scheme . '://' . $parts['host'] . $port . $path;
}

/**
 * Performs an HTTP GET against a LAN/remote URL with a short timeout.
 *
 * @return array{ok: bool, http_code: int, latency_ms: int, body: string, error: string}
 */
function inbound_http_get(string $url, int $timeoutSec = 3): array
{
    $start = microtime(true);

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => $timeoutSec,
            CURLOPT_TIMEOUT => $timeoutSec + 2,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
        ]);
        $body = curl_exec($ch);
        $err = curl_error($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $latency = (int)round((microtime(true) - $start) * 1000);

        if ($body === false) {
            return ['ok' => false, 'http_code' => $code, 'latency_ms' => $latency, 'body' => '', 'error' => $err ?: 'Host unreachable'];
        }
        return ['ok' => ($code >= 200 && $code < 300), 'http_code' => $code, 'latency_ms' => $latency, 'body' => (string)$body, 'error' => ($code >= 200 && $code < 300) ? '' : "HTTP {$code}"];
    }

    $ctx = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => $timeoutSec,
            'ignore_errors' => true,
            'header' => "Accept: application/json\r\n",
        ],
    ]);
    $body = @file_get_contents($url, false, $ctx);
    $latency = (int)round((microtime(true) - $start) * 1000);
    $code = 0;
    if (!empty($http_response_header) && preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0], $m)) {
        $code = (int)$m[1];
    }
    if ($body === false) {
        return ['ok' => false, 'http_code' => $code, 'latency_ms' => $latency, 'body' => '', 'error' => 'Connection timed out or refused'];
    }
    return ['ok' => ($code >= 200 && $code < 300), 'http_code' => $code, 'latency_ms' => $latency, 'body' => (string)$body, 'error' => ($code >= 200 && $code < 300) ? '' : "HTTP {$code}"];
}

function inbound_probe_remote(string $baseUrl): array
{
    $pingUrl = rtrim($baseUrl, '/') . '/process.php?action=ping';
    $res = inbound_http_get($pingUrl, 3);
    if (!$res['ok']) {
        return [
            'reachable' => false,
            'latency_ms' => $res['latency_ms'],
            'error' => $res['error'] ?: 'Remote host unreachable',
            'has_key' => false,
            'committed_count' => 0,
            'standalone' => true,
        ];
    }

    $decoded = json_decode($res['body'], true);
    if (!is_array($decoded) || empty($decoded['success']) || ($decoded['service'] ?? '') !== 'sampleWHdata') {
        return [
            'reachable' => false,
            'latency_ms' => $res['latency_ms'],
            'error' => 'Host responded, but not a valid sampleWHdata endpoint (make sure the updated sampleWHdata folder is on that PC).',
            'has_key' => false,
            'committed_count' => 0,
            'standalone' => true,
        ];
    }

    return [
        'reachable' => true,
        'latency_ms' => $res['latency_ms'],
        'error' => '',
        'has_key' => !empty($decoded['has_key']),
        'committed_count' => (int)($decoded['committed_count'] ?? 0),
        'standalone' => !empty($decoded['standalone']),
    ];
}

function inbound_local_row_count(): int
{
    try {
        $conn_in = Database::intake();
        return (int)$conn_in->query("SELECT COUNT(*) FROM committed_intakes")->fetchColumn();
    } catch (Exception $e) {
        return 0;
    }
}

function inbound_server_lan_hint(): string
{
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    if (stripos($host, 'localhost') !== false || strpos($host, '127.0.0.1') !== false) {
        $lanIp = gethostbyname(gethostname());
        if ($lanIp && $lanIp !== '127.0.0.1' && filter_var($lanIp, FILTER_VALIDATE_IP)) {
            $port = (!empty($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] !== 80 && (int)$_SERVER['SERVER_PORT'] !== 443)
                ? ':' . (int)$_SERVER['SERVER_PORT']
                : '';
            $host = $lanIp . $port;
        }
    }
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/app/orders/api/inbound_host.php', 3)), '/');
    if ($scriptDir === '.' || $scriptDir === '\\') {
        $scriptDir = '';
    }
    return $scheme . '://' . $host . $scriptDir . '/orders/index.php?view=inbound';
}

function inbound_build_status(PDO $conn_wh, ?string $overrideTestUrl = null): array
{
    $savedUrl = inbound_get_setting($conn_wh, 'inbound_host_url', '');
    $mode = inbound_get_setting($conn_wh, 'inbound_mode', 'ocr_only');
    if (!in_array($mode, ['ocr_only', 'auto', 'local'], true)) {
        $mode = 'ocr_only';
    }
    $lastSync = inbound_get_setting($conn_wh, 'inbound_last_sync', '');
    $localRows = inbound_local_row_count();

    $targetUrl = $overrideTestUrl !== null ? $overrideTestUrl : $savedUrl;
    $useRemote = ($overrideTestUrl !== null)
        ? ($targetUrl !== '')
        : (($mode === 'auto' || $mode === 'ocr_only') && $targetUrl !== '');

    $probe = null;
    $connected = true;
    $activeSource = 'local';
    $fallbackUsed = false;
    $iframeUrl = '../sampleWHdata/audit.html';
    $remoteOrigin = '';
    $error = '';

    if ($useRemote) {
        $probe = inbound_probe_remote($targetUrl);
        if ($probe['reachable']) {
            $connected = true;
            if ($mode === 'ocr_only' && $overrideTestUrl === null) {
                // Hybrid mode: local mirror UI + remote laptop AI OCR
                $activeSource = 'hybrid';
                $iframeUrl = '../sampleWHdata/audit.html';
            } else {
                $activeSource = ($mode === 'ocr_only') ? 'hybrid' : 'remote';
                $iframeUrl = ($mode === 'ocr_only')
                    ? '../sampleWHdata/audit.html'
                    : (rtrim($targetUrl, '/') . '/audit.html');
            }
            $fallbackUsed = false;
            $p = parse_url($targetUrl);
            if (is_array($p) && !empty($p['scheme']) && !empty($p['host'])) {
                $remoteOrigin = strtolower($p['scheme']) . '://' . $p['host'] . (!empty($p['port']) ? ':' . (int)$p['port'] : '');
            }
        } else {
            $connected = false;
            $activeSource = 'local';
            $fallbackUsed = true;
            $iframeUrl = '../sampleWHdata/audit.html';
            $error = $probe['error'];
        }
    }

    return [
        'host_url' => $savedUrl,
        'tested_url' => $targetUrl,
        'mode' => $mode,
        'connected' => $connected,
        'active_source' => $activeSource,
        'fallback_used' => $fallbackUsed,
        'iframe_url' => $iframeUrl,
        'remote_origin' => $remoteOrigin,
        'latency_ms' => $probe ? $probe['latency_ms'] : 0,
        'remote_rows' => $probe ? $probe['committed_count'] : 0,
        'remote_has_key' => $probe ? $probe['has_key'] : false,
        'local_rows' => $localRows,
        'last_sync' => $lastSync,
        'server_lan_url' => inbound_server_lan_hint(),
        'error' => $error,
    ];
}

try {
    $conn_wh = Database::warehouse();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $action = trim((string)($_GET['action'] ?? 'status'));
        if ($action === 'status') {
            $testUrl = null;
            if (isset($_GET['test_url']) && trim((string)$_GET['test_url']) !== '') {
                $testUrl = inbound_normalize_host_url((string)$_GET['test_url']);
            }
            ApiResponse::success(inbound_build_status($conn_wh, $testUrl));
        }
        ApiResponse::error('Unsupported GET action.', 400);
    }

    if ($method === 'POST') {
        $input = ApiResponse::getJsonInput();
        $action = trim((string)($input['action'] ?? $_POST['action'] ?? ''));
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $input['csrf_token'] ?? $_POST['csrf_token'] ?? '';

        if (!Security::validate($token)) {
            ApiResponse::forbidden('Invalid or missing CSRF token.');
        }

        if ($action === 'save_host') {
            $rawUrl = (string)($input['host_url'] ?? $_POST['host_url'] ?? '');
            $mode = trim((string)($input['mode'] ?? $_POST['mode'] ?? 'ocr_only'));
            if (!in_array($mode, ['ocr_only', 'auto', 'local'], true)) {
                $mode = 'ocr_only';
            }

            $normalized = inbound_normalize_host_url($rawUrl);
            if ($normalized === '') {
                $mode = 'local';
            }

            inbound_set_setting($conn_wh, 'inbound_host_url', $normalized);
            inbound_set_setting($conn_wh, 'inbound_mode', $mode);

            if (class_exists('Audit')) {
                Audit::log('UPDATE_INBOUND_HOST', $normalized ?: 'local', json_encode(['mode' => $mode, 'host_url' => $normalized]), 'warehouse');
            }

            $status = inbound_build_status($conn_wh);
            $msg = ($status['active_source'] === 'hybrid')
                ? "Local mirror active + Remote AI connected ({$status['latency_ms']}ms)."
                : (($status['active_source'] === 'remote')
                    ? "Connected to full remote Inbound terminal ({$status['latency_ms']}ms)."
                    : ($status['fallback_used']
                        ? "Saved IP, but remote laptop is unreachable — defaulted to Local."
                        : "Switched Inbound Terminal to Local only."));

            ApiResponse::success($status, $msg);
        }

        if ($action === 'sync') {
            $status = inbound_build_status($conn_wh);
            $nowIso = gmdate('Y-m-d H:i:s');

            if (!in_array($status['active_source'], ['remote', 'hybrid'], true) || empty($status['host_url'])) {
                inbound_set_setting($conn_wh, 'inbound_last_sync', $nowIso);
                $status['last_sync'] = $nowIso;
                $status['synced_new'] = 0;
                $msg = $status['fallback_used']
                    ? "Remote host offline ({$status['error']}) — running on Local fallback."
                    : "Local server verified ({$status['local_rows']} committed rows).";
                ApiResponse::success($status, $msg);
            }

            // Pull committed rows from remote sampleWHdata workstation and merge new rows into local intake.db
            $fetchUrl = rtrim($status['host_url'], '/') . '/process.php?action=get_committed';
            $res = inbound_http_get($fetchUrl, 5);
            if (!$res['ok']) {
                ApiResponse::error('Connected to ping, but failed to fetch remote committed rows: ' . $res['error'], 502);
            }

            $decoded = json_decode($res['body'], true);
            $remoteRows = (is_array($decoded) && !empty($decoded['success']) && is_array($decoded['data'] ?? null))
                ? $decoded['data']
                : [];

            $conn_in = Database::intake();
            $existingRows = $conn_in->query("SELECT date, qty, item, serial, location, notes FROM committed_intakes")->fetchAll(PDO::FETCH_ASSOC);
            $existingSet = [];
            foreach ($existingRows as $er) {
                $sig = strtolower(trim((string)($er['date'] ?? ''))) . '|'
                    . (int)($er['qty'] ?? 0) . '|'
                    . strtolower(trim((string)($er['item'] ?? ''))) . '|'
                    . strtolower(trim((string)($er['serial'] ?? ''))) . '|'
                    . strtolower(trim((string)($er['location'] ?? ''))) . '|'
                    . strtolower(trim((string)($er['notes'] ?? '')));
                $existingSet[$sig] = true;
            }

            $inserted = 0;
            $stmtIns = $conn_in->prepare("INSERT INTO committed_intakes (date, qty, item, serial, location, notes) VALUES (?, ?, ?, ?, ?, ?)");
            $conn_in->beginTransaction();
            try {
                foreach ($remoteRows as $rr) {
                    $date = trim((string)($rr['date'] ?? $rr['Date'] ?? date('Y-m-d')));
                    $qty = (int)($rr['qty'] ?? $rr['QTY'] ?? 1);
                    $item = trim((string)($rr['item'] ?? $rr['Item'] ?? ''));
                    $serial = trim((string)($rr['serial'] ?? $rr['Serial'] ?? ''));
                    $location = trim((string)($rr['location'] ?? $rr['Location'] ?? ''));
                    $notes = trim((string)($rr['notes'] ?? $rr['Notes'] ?? ''));
                    if ($item === '' && $location === '') {
                        continue;
                    }
                    $sig = strtolower($date) . '|' . $qty . '|' . strtolower($item) . '|' . strtolower($serial) . '|' . strtolower($location) . '|' . strtolower($notes);
                    if (isset($existingSet[$sig])) {
                        continue;
                    }
                    $stmtIns->execute([$date, $qty, $item, $serial, $location, $notes]);
                    $existingSet[$sig] = true;
                    $inserted++;
                }
                $conn_in->commit();
            } catch (Exception $e) {
                if ($conn_in->inTransaction()) {
                    $conn_in->rollBack();
                }
                throw $e;
            }

            inbound_set_setting($conn_wh, 'inbound_last_sync', $nowIso);
            if (class_exists('Audit')) {
                Audit::log('SYNC_INBOUND_HOST', $status['host_url'], json_encode(['remote_total' => count($remoteRows), 'inserted_new' => $inserted]), 'warehouse');
            }

            $status = inbound_build_status($conn_wh);
            $status['synced_new'] = $inserted;
            $msg = $inserted > 0
                ? "Synced +{$inserted} new row(s) from remote host ({$status['latency_ms']}ms)."
                : "Remote host in sync — 0 new rows ({$status['latency_ms']}ms).";

            ApiResponse::success($status, $msg);
        }

        ApiResponse::error('Unsupported POST action.', 400);
    }

    ApiResponse::methodNotAllowed('Only GET and POST are allowed.');
} catch (InvalidArgumentException $e) {
    ApiResponse::error($e->getMessage(), 422);
} catch (Exception $e) {
    ApiResponse::error('Inbound host error: ' . $e->getMessage(), 500);
}
