<?php
/**
 * Global Portal Authentication Guard
 * Enforces that any signed user has access, and unauthenticated users are redirected or rejected.
 */

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

class AuthGuard {
    /**
     * Enforces that the current session is authenticated.
     * Any signed user (Admin, Manager, Operator, Technician, Sales, Marketing, Front Desk) is granted access.
     * Unauthenticated page requests are redirected to the portal login screen with a return URL.
     * Unauthenticated API/AJAX requests receive a 401 Unauthorized JSON response.
     *
     * @return bool True if authenticated or running via CLI.
     */
    public static function check() {
        if (php_sapi_name() === 'cli') {
            return true;
        }

        if (isset($_SESSION['authenticated']) && $_SESSION['authenticated'] === true) {
            return true;
        }

        $script_name = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
        $is_ajax = (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest')
            || (isset($_SERVER['HTTP_ACCEPT']) && strpos($_SERVER['HTTP_ACCEPT'], 'application/json') !== false)
            || (strpos($script_name, '/api/') !== false);

        if ($is_ajax) {
            http_response_code(401);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Authentication required. Please log in.']);
            exit();
        }

        // Determine login path dynamically based on current web path
        if (preg_match('#^(.*?)/(?:orders|labels|marketing|tech|sampleWHdata|setup|store|core|assets|db|DOCS)/#i', $script_name, $m)) {
            $base_path = $m[1];
        } else {
            $base_path = rtrim(str_replace('\\', '/', dirname($script_name)), '/\\');
            if ($base_path === '.' || $base_path === '/' || $base_path === '\\') {
                $base_path = '';
            }
        }
        $login_path = ($base_path !== '' ? $base_path : '') . '/orders/core/login.php';

        $current_uri = $_SERVER['REQUEST_URI'] ?? '';
        $redirect_target = $login_path;
        if (!empty($current_uri)) {
            $safe_return = self::sanitizeReturnUrl($current_uri);
            if ($safe_return !== '') {
                $redirect_target .= (strpos($login_path, '?') !== false ? '&' : '?') . 'return_url=' . urlencode($safe_return);
            }
        }

        header("Location: " . $redirect_target);
        exit();
    }

    /**
     * Validates and sanitizes a return_url to prevent open redirects, CRLF injection,
     * and redirect loops back to login or logout endpoints.
     *
     * @param string|null $url Raw return URL candidate.
     * @return string Safe root-relative or parent-relative URL, or empty string if invalid.
     */
    public static function sanitizeReturnUrl(?string $url): string {
        $url = trim((string)($url ?? ''));
        if ($url === '') {
            return '';
        }

        // Reject control characters, backslashes, protocol-relative URLs, and explicit schemes
        if (preg_match('/[\x00-\x1F\x7F\\\\]/', $url) || str_starts_with($url, '//') || str_contains($url, '://')) {
            return '';
        }

        // Allow only root-relative (/...) or parent-relative (../...) paths with safe URL characters
        if (!preg_match('#^(/|\.\./)[a-zA-Z0-9_\-\./\?=&%\#\+~:@,;\(\)]*$#', $url)) {
            return '';
        }

        // Prevent redirect loops back to login or logout scripts
        $path = parse_url($url, PHP_URL_PATH);
        if (!is_string($path) || $path === '' || preg_match('#(?:^|/)(?:login|logout)\.php$#i', $path)) {
            return '';
        }

        return $url;
    }

    /**
     * Resolves the return URL from POST, GET, or (when not coming from an explicit logout)
     * same-origin HTTP_REFERER.
     *
     * @param array|null $post Optional override for testing (defaults to $_POST).
     * @param array|null $get Optional override for testing (defaults to $_GET).
     * @param array|null $server Optional override for testing (defaults to $_SERVER).
     * @return string Sanitized return URL, or empty string if none applies.
     */
    public static function resolveReturnUrl(?array $post = null, ?array $get = null, ?array $server = null): string {
        $post = $post ?? $_POST;
        $get = $get ?? $_GET;
        $server = $server ?? $_SERVER;

        foreach ([$post['return_url'] ?? '', $get['return_url'] ?? ''] as $candidate) {
            $clean = self::sanitizeReturnUrl((string)$candidate);
            if ($clean !== '') {
                return $clean;
            }
        }

        // Fallback to same-origin HTTP_REFERER when no explicit return_url was provided
        $referer = trim((string)($server['HTTP_REFERER'] ?? ''));
        $host = strtolower((string)($server['HTTP_HOST'] ?? ''));
        if ($referer !== '' && $host !== '' && empty($get['logged_out'])) {
            $parts = parse_url($referer);
            if (is_array($parts) && !empty($parts['host'])) {
                $scheme = strtolower($parts['scheme'] ?? '');
                $ref_host = strtolower($parts['host']);
                if (!empty($parts['port'])) {
                    $is_default_port = ($scheme === 'http' && (int)$parts['port'] === 80)
                        || ($scheme === 'https' && (int)$parts['port'] === 443);
                    if (!$is_default_port) {
                        $ref_host .= ':' . (int)$parts['port'];
                    }
                }
                if ($ref_host === $host) {
                    $ref_uri = ($parts['path'] ?? '/')
                        . (isset($parts['query']) && $parts['query'] !== '' ? '?' . $parts['query'] : '')
                        . (isset($parts['fragment']) && $parts['fragment'] !== '' ? '#' . $parts['fragment'] : '');
                    return self::sanitizeReturnUrl($ref_uri);
                }
            }
        }

        return '';
    }
}
