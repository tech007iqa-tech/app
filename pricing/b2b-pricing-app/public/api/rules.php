<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../src/Database/Connection.php';
require_once __DIR__ . '/../../src/Repositories/PricingRuleRepository.php';

use PricingApp\Repositories\PricingRuleRepository;

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $repo = new PricingRuleRepository();

    if ($method === 'GET') {
        echo json_encode([
            'ok' => true,
            'rules' => $repo->getAllRulesList(),
        ], JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($method === 'POST') {
        $action = $_GET['action'] ?? '';
        $rawBody = file_get_contents('php://input') ?: '';
        $payload = $rawBody !== '' ? json_decode($rawBody, true) : [];

        if (!is_array($payload)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Invalid JSON request body.']);
            exit;
        }

        if ($action === 'reset' || (($payload['action'] ?? '') === 'reset')) {
            $rules = $repo->resetDefaults();
            echo json_encode([
                'ok' => true,
                'message' => 'Default pricing rules restored.',
                'rules' => $rules,
            ], JSON_UNESCAPED_SLASHES);
            exit;
        }

        $updates = $payload['rules'] ?? null;
        if (!is_array($updates) || count($updates) === 0) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'Expected a non-empty "rules" array.']);
            exit;
        }

        $updatedCount = $repo->updateRulesBatch($updates);

        echo json_encode([
            'ok' => true,
            'updated' => $updatedCount,
            'message' => 'Pricing rules saved.',
            'rules' => $repo->getAllRulesList(),
        ], JSON_UNESCAPED_SLASHES);
        exit;
    }

    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed.']);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Server error while processing pricing rules.',
        'details' => $e->getMessage(),
    ]);
}
