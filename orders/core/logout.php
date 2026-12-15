<?php
require_once __DIR__ . '/../../core/Auth.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$return_url = AuthGuard::sanitizeReturnUrl($_GET['return_url'] ?? '');

/**
 * Destroy existing session and clear all sensitive data.
 */
$_SESSION = array();
session_destroy();

if ($return_url !== '') {
    header("Location: login.php?return_url=" . urlencode($return_url));
} else {
    header("Location: login.php?logged_out=1");
}
exit();
?>
