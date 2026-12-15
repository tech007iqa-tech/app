<?php
declare(strict_types=1);

require_once __DIR__ . '/../../src/Database/Connection.php';
require_once __DIR__ . '/../../src/Repositories/PricingRuleRepository.php';
require_once __DIR__ . '/../../src/Services/PricingEngine.php';

use PricingApp\Database\Connection;
use PricingApp\Repositories\PricingRuleRepository;
use PricingApp\Services\PricingEngine;

// CORS headers for Chrome/Edge Extension Side Panel and local XAMPP origins
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$config = Connection::getConfig();
$allowedOrigins = $config['allowed_cors_origins'] ?? [];

$originAllowed = false;
if ($origin !== '') {
    foreach ($allowedOrigins as $allowed) {
        if ($origin === $allowed || str_starts_with($origin, $allowed . ':')) {
            $originAllowed = true;
            break;
        }
    }
    if (str_starts_with($origin, 'chrome-extension://') || str_starts_with($origin, 'extension://')) {
        $originAllowed = true;
    }
}

if ($originAllowed) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');

$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';

if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($method !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed. Use POST.']);
    exit;
}

try {
    $rawBody = file_get_contents('php://input') ?: '';
    $payload = json_decode($rawBody, true);

    if (!is_array($payload)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid JSON request body.']);
        exit;
    }

    $items = $payload['items'] ?? null;
    if (!is_array($items)) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'Missing "items" array in payload.']);
        exit;
    }

    $repo = new PricingRuleRepository();
    $engine = new PricingEngine();

    $rules = $repo->getAllRules();
    if (isset($payload['rules_override']) && is_array($payload['rules_override'])) {
        $rules = $engine->applyRuleOverrides($rules, $payload['rules_override']);
    }

    $quote = $engine->calculateOrder($items, $rules);
    $strThreshold = isset($rules['str_slow_mover_threshold'])
        ? (float)$rules['str_slow_mover_threshold']['value']
        : 15.0;

    echo json_encode([
        'ok' => true,
        'quote' => $quote,
        'str_threshold' => $strThreshold,
    ], JSON_UNESCAPED_SLASHES);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Server error while calculating quote.',
        'details' => $e->getMessage(),
    ]);
}
