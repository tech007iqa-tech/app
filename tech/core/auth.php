<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
date_default_timezone_set('America/Los_Angeles');
require_once __DIR__ . '/../../core/Auth.php';

$script_name = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
$is_subpage = (strpos($script_name, '/pages/') !== false);
$is_ajax = (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest')
    || (isset($_SERVER['HTTP_ACCEPT']) && strpos($_SERVER['HTTP_ACCEPT'], 'application/json') !== false)
    || (strpos($script_name, '/api/') !== false);

/**
 * Technician Access Control Layer
 * Checks if a session is authenticated and has the Technician role.
 */
if (php_sapi_name() === 'cli') {
    $has_access = true;
    if (!isset($_SESSION['username'])) $_SESSION['username'] = 'cli_admin';
    if (!isset($_SESSION['role'])) $_SESSION['role'] = 'Admin';
} else {
    if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
        if ($is_ajax) {
            http_response_code(401);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Authentication required. Please log in.']);
            exit();
        }
        $login_url = $is_subpage ? '../core/login.php' : 'core/login.php';
        $safe_return = AuthGuard::sanitizeReturnUrl($_SERVER['REQUEST_URI'] ?? '');
        if ($safe_return !== '') {
            $login_url .= '?return_url=' . urlencode($safe_return);
        }
        header("Location: " . $login_url);
        exit();
    }

    $user_role = $_SESSION['role'] ?? '';
    $has_access = false;

    // Admins and Technicians have access.
    if ($user_role === 'Admin' || strpos($user_role, 'Technician') !== false) {
        $has_access = true;
    }

    if (!$has_access) {
        die("Access Denied: You do not have Technician privileges. Please contact an Administrator.");
    }
}

// Enforce password change if force_password_change is active
if (isset($_SESSION['force_password_change']) && $_SESSION['force_password_change'] === true) {
    $request_uri = $_SERVER['REQUEST_URI'] ?? '';
    $is_api = (strpos($request_uri, '/api/') !== false);

    if ($is_api) {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode(['success' => false, 'error' => 'Password change required.']);
        exit();
    } else {
        $is_settings = (basename($script_name) === 'settings.php');
        if (!$is_settings) {
            $redirect_url = $is_subpage ? 'settings.php' : 'pages/settings.php';
            header("Location: " . $redirect_url);
            exit();
        }
    }
}
?>
