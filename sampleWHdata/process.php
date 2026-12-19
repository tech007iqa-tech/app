<?php
header('Content-Type: application/json');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$parent_core_dir = dirname(__DIR__) . '/core';
$has_parent_core = file_exists($parent_core_dir . '/Auth.php');

// When running standalone on another LAN computer, allow cross-origin LAN requests cleanly
if (!$has_parent_core) {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && preg_match('#^https?://(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|[a-zA-Z0-9._-]+)(?::\d+)?$#', $origin)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

$action = $_GET['action'] ?? '';

// Lightweight health check endpoint (safe non-sensitive metadata for LAN connection verification)
if ($action === 'ping') {
    require_once __DIR__ . '/src/Config.php';
    require_once __DIR__ . '/src/DbHandler.php';
    $cfgObj = new \Src\Config();
    $cfgData = $cfgObj->loadConfig();
    $rowCount = 0;
    try {
        $db = new \Src\DbHandler();
        $rowCount = count($db->fetchAll());
    } catch (\Exception $e) {}
    echo json_encode([
        'success' => true,
        'service' => 'sampleWHdata',
        'standalone' => !$has_parent_core,
        'has_key' => !empty($cfgData['gemini_api_key']),
        'committed_count' => $rowCount,
        'server_time' => gmdate('c')
    ]);
    exit;
}

// Enforce portal authentication if integrated with parent system
if ($has_parent_core) {
    require_once $parent_core_dir . '/Auth.php';
    if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required. Please log in to the Operations Portal.']);
        exit;
    }
}

if (file_exists($parent_core_dir . '/Security.php')) {
    require_once $parent_core_dir . '/Security.php';
}

require_once __DIR__ . '/src/Config.php';
require_once __DIR__ . '/src/Normalizer.php';
require_once __DIR__ . '/src/DbHandler.php';
require_once __DIR__ . '/src/OcrEngine.php';

use Src\Config;
use Src\Normalizer;
use Src\DbHandler;
use Src\OcrEngine;

function sendError($msg, $code = 400)
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $msg]);
    exit;
}

function checkAdminRole()
{
    if (isset($_SESSION['authenticated']) && isset($_SESSION['role'])) {
        $allowed = ['Admin', 'Manager'];
        if (!in_array($_SESSION['role'], $allowed)) {
            sendError('Forbidden: Administrative privileges required.', 403);
        }
    }
}

function checkCsrf($payload = [])
{
    if (!class_exists('Security') || empty($_SESSION['csrf_token'])) {
        return;
    }
    $token = $_SERVER['HTTP_X_CSRF_TOKEN']
        ?? $_POST['csrf_token']
        ?? ($payload['csrf_token'] ?? '');

    if (!Security::validate($token)) {
        sendError('Security Error: Invalid or missing CSRF token.', 403);
    }
}

$configHandler = new Config();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if ($action === 'save') {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !is_array($data)) {
            sendError('Invalid input data');
        }
        checkCsrf(is_array($data) ? $data : []);

        try {
            $dbHandler = new DbHandler();
            if ($dbHandler->insertRows($data)) {
                echo json_encode(['success' => true]);
            } else {
                sendError('Failed to save to database', 500);
            }
        } catch (\Exception $e) {
            sendError($e->getMessage(), 500);
        }
        exit;
    }

    if ($action === 'save_config') {
        checkAdminRole();
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) {
            sendError('Invalid config data');
        }
        checkCsrf($data);

        // Preserve existing Gemini API key if submitted blank or masked
        $existingConfig = $configHandler->loadConfig();
        if (empty($data['gemini_api_key']) || strpos($data['gemini_api_key'], '••••') !== false) {
            $data['gemini_api_key'] = $existingConfig['gemini_api_key'] ?? '';
        }

        if ($configHandler->saveConfig($data)) {
            echo json_encode(['success' => true]);
        } else {
            sendError('Failed to save config', 500);
        }
        exit;
    }

    if ($action === 'clear_committed') {
        checkAdminRole();
        $data = json_decode(file_get_contents('php://input'), true);
        checkCsrf(is_array($data) ? $data : []);

        try {
            $dbHandler = new DbHandler();
            if ($dbHandler->clearAll()) {
                echo json_encode(['success' => true]);
            } else {
                sendError('Failed to clear database', 500);
            }
        } catch (\Exception $e) {
            sendError($e->getMessage(), 500);
        }
        exit;
    }

    if ($action === 'normalize') {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) {
            sendError('Invalid data');
        }
        $normalizer = new Normalizer();
        foreach ($data as &$row) {
            $row = $normalizer->normalizeRow($row);
        }
        echo json_encode(['success' => true, 'data' => $data]);
        exit;
    }

    if ($action === 'extract') {
        checkCsrf();
        if (empty($_FILES['images']['name'][0])) {
            sendError('No files uploaded');
        }

        $config = $configHandler->loadConfig();
        $apiKey = $config['gemini_api_key'] ?? '';
        $promptSettings = $config['prompt_settings'] ?? [];

        // Build prompt dynamically from settings
        $prompt = OcrEngine::buildPrompt($promptSettings);

        $file = [
            'name' => $_FILES['images']['name'][0],
            'type' => $_FILES['images']['type'][0],
            'tmp_name' => $_FILES['images']['tmp_name'][0],
            'error' => $_FILES['images']['error'][0],
            'size' => $_FILES['images']['size'][0]
        ];

        try {
            // Hybrid Mode: If configured to run AI OCR on a remote LAN laptop (inbound_mode = 'ocr_only'),
            // forward the uploaded image directly to that laptop and normalize/save locally here!
            $remoteAiUrl = '';
            $remoteMode = '';
            if ($has_parent_core && file_exists($parent_core_dir . '/Database.php')) {
                require_once $parent_core_dir . '/Database.php';
                if (class_exists('\\Database')) {
                    try {
                        $conn_wh_ocr = \Database::warehouse();
                        $stmt_s = $conn_wh_ocr->prepare("SELECT key, value FROM settings WHERE key IN ('inbound_host_url', 'inbound_mode')");
                        $stmt_s->execute();
                        foreach ($stmt_s->fetchAll(\PDO::FETCH_ASSOC) as $row_s) {
                            if ($row_s['key'] === 'inbound_host_url') $remoteAiUrl = trim((string)$row_s['value']);
                            if ($row_s['key'] === 'inbound_mode') $remoteMode = trim((string)$row_s['value']);
                        }
                    } catch (\Exception $e) {}
                }
            }

            $ocrResult = null;
            $ocrSource = 'local';
            $fallbackNote = '';

            if ($remoteMode === 'ocr_only' && $remoteAiUrl !== '' && function_exists('curl_init')) {
                $targetExtractUrl = rtrim($remoteAiUrl, '/') . '/process.php?action=extract';
                $cfile = new \CURLFile($file['tmp_name'], $file['type'] ?: 'image/jpeg', $file['name'] ?: 'intake.jpg');
                $ch = curl_init($targetExtractUrl);
                curl_setopt_array($ch, [
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_POST => true,
                    CURLOPT_CONNECTTIMEOUT => 4,
                    CURLOPT_TIMEOUT => 120,
                    CURLOPT_POSTFIELDS => ['images[0]' => $cfile],
                    CURLOPT_SSL_VERIFYPEER => false,
                    CURLOPT_SSL_VERIFYHOST => false,
                ]);
                $remoteResp = curl_exec($ch);
                $remoteErr = curl_error($ch);
                $remoteHttp = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);

                if ($remoteResp !== false && $remoteHttp >= 200 && $remoteHttp < 300) {
                    $decodedRemote = json_decode((string)$remoteResp, true);
                    if (is_array($decodedRemote) && !empty($decodedRemote['success']) && isset($decodedRemote['data']['rows'])) {
                        $hostLabel = parse_url($remoteAiUrl, PHP_URL_HOST) ?: $remoteAiUrl;
                        $ocrResult = [
                            'rows' => $decodedRemote['data']['rows'],
                            'rawOCR' => "[Remote AI @ {$hostLabel}]\n" . (string)($decodedRemote['data']['RawOCR'] ?? '')
                        ];
                        $ocrSource = 'remote_ai';
                    } else {
                        $errMsg = is_array($decodedRemote) && !empty($decodedRemote['error']) ? $decodedRemote['error'] : 'Invalid remote AI JSON';
                        sendError("Remote AI ({$remoteAiUrl}) error: " . $errMsg, 502);
                    }
                } elseif ($remoteResp !== false && $remoteHttp >= 400) {
                    $decodedErr = json_decode((string)$remoteResp, true);
                    $errMsg = is_array($decodedErr) && !empty($decodedErr['error']) ? $decodedErr['error'] : "HTTP {$remoteHttp}";
                    sendError("Remote AI ({$remoteAiUrl}) returned error: " . $errMsg, 502);
                } else {
                    // Remote laptop unreachable (offline / IP changed) -> fall back cleanly to local OCR
                    $fallbackNote = "[Remote AI unreachable ({$remoteErr}) — fell back to Local OCR]\n";
                    $ocrSource = 'local_fallback';
                }
            }

            if ($ocrResult === null) {
                $ocrEngine = new OcrEngine($apiKey, $prompt);
                $ocrResult = $ocrEngine->extract($file);
                if ($fallbackNote !== '') {
                    $ocrResult['rawOCR'] = $fallbackNote . (string)($ocrResult['rawOCR'] ?? '');
                }
            }

            $rows = $ocrResult['rows'];
            $rawOCR = $ocrResult['rawOCR'];

            $normalizer = new Normalizer();

            foreach ($rows as &$row) {
                $row = $normalizer->normalizeRow($row);
            }

            echo json_encode([
                'success' => true,
                'ocr_source' => $ocrSource,
                'data' => [
                    'rows' => $rows,
                    'RawOCR' => $rawOCR,
                    'AvgConfidence' => count($rows) > 0 ? array_sum(array_column($rows, 'Confidence')) / count($rows) : 98
                ]
            ]);
        } catch (\Exception $e) {
            sendError($e->getMessage(), 500);
        }
        exit;
    }
}

if ($action === 'get_committed') {
    try {
        $dbHandler = new DbHandler();
        $rows = $dbHandler->fetchAll();
        echo json_encode(['success' => true, 'data' => $rows]);
    } catch (\Exception $e) {
        sendError($e->getMessage(), 500);
    }
    exit;
}

if ($action === 'clear_committed') {
    sendError('Method Not Allowed. POST request required.', 405);
}

if ($action === 'get_config') {
    $config = $configHandler->loadConfig();
    $rawKey = $config['gemini_api_key'] ?? '';
    $user_role = $_SESSION['role'] ?? 'Operator';
    $isAdmin = !isset($_SESSION['authenticated']) || in_array($user_role, ['Admin', 'Manager']);

    // Mask API key for non-administrative roles to prevent credential exposure
    if (!$isAdmin && !empty($rawKey)) {
        $config['gemini_api_key'] = substr($rawKey, 0, 4) . '••••••••' . substr($rawKey, -4);
    }
    $config['has_key'] = !empty($rawKey);

    $csrfToken = class_exists('Security') ? Security::getToken() : ($_SESSION['csrf_token'] ?? '');
    echo json_encode([
        'success' => true,
        'config' => (object) $config,
        'csrf_token' => $csrfToken
    ]);
    exit;
}

// Reject unknown or missing actions instead of dumping config
sendError('Invalid or unsupported action: ' . htmlspecialchars($action), 400);
