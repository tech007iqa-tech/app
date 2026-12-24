<?php
/**
 * Weekly Orders Daily Cutoff Time Setting API (America/Los_Angeles)
 * Saves/reads 'weekly_order_cutoff_time' in warehouse.db settings table.
 * '00:00' = standard Pacific calendar day (12:00 AM - 11:59 PM PT, no rollover).
 * Any other 'HH:MM' (e.g. '17:00') rolls orders placed at/after that Pacific time to the next day.
 */

require_once __DIR__ . '/../core/ApiResponse.php';
require_once __DIR__ . '/../core/database.php';
require_once __DIR__ . '/../../core/Security.php';
if (file_exists(__DIR__ . '/../core/Audit.php')) {
    require_once __DIR__ . '/../core/Audit.php';
}

ApiResponse::requireAuth();

function weekly_cutoff_format_label(string $hhmm): string
{
    if ($hhmm === '' || $hhmm === '00:00') {
        return 'Midnight (End of Day PT)';
    }
    $dt = DateTime::createFromFormat('H:i', $hhmm);
    return $dt ? ($dt->format('g:i A') . ' PT') : $hhmm;
}

try {
    $conn_wh = Database::warehouse();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $stmt = $conn_wh->prepare("SELECT value FROM settings WHERE key = 'weekly_order_cutoff_time' LIMIT 1");
        $stmt->execute();
        $val = (string)($stmt->fetchColumn() ?: '00:00');
        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $val)) {
            $val = '00:00';
        }
        ApiResponse::success([
            'cutoff_time' => $val,
            'cutoff_label' => weekly_cutoff_format_label($val),
            'timezone' => 'America/Los_Angeles'
        ]);
    }

    if ($method === 'POST') {
        $input = ApiResponse::getJsonInput();
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $input['csrf_token'] ?? $_POST['csrf_token'] ?? '';
        if (!Security::validate($token)) {
            ApiResponse::forbidden('Invalid or missing CSRF token.');
        }

        $cutoff = trim((string)($input['cutoff_time'] ?? $_POST['cutoff_time'] ?? '00:00'));
        if ($cutoff === '' || strtolower($cutoff) === 'midnight') {
            $cutoff = '00:00';
        }
        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $cutoff)) {
            ApiResponse::error('Invalid cutoff time format. Expected HH:MM (24-hour Pacific time).', 422);
        }

        $stmt = $conn_wh->prepare("INSERT INTO settings (key, value) VALUES ('weekly_order_cutoff_time', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
        $stmt->execute([$cutoff]);

        if (class_exists('Audit')) {
            Audit::log('UPDATE_WEEKLY_CUTOFF', 'weekly_order_cutoff_time', json_encode(['cutoff_time' => $cutoff, 'timezone' => 'America/Los_Angeles']), 'orders');
        }

        ApiResponse::success([
            'cutoff_time' => $cutoff,
            'cutoff_label' => weekly_cutoff_format_label($cutoff),
            'timezone' => 'America/Los_Angeles'
        ], 'Daily cutoff updated to ' . weekly_cutoff_format_label($cutoff) . '.');
    }

    ApiResponse::methodNotAllowed('Only GET and POST requests are allowed.');
} catch (Exception $e) {
    ApiResponse::error('Failed to process weekly cutoff setting: ' . $e->getMessage(), 500);
}
