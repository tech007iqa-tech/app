<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../src/Database/Connection.php';
require_once __DIR__ . '/../../src/Repositories/MarketResearchRepository.php';

use PricingApp\Repositories\MarketResearchRepository;

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $repo = new MarketResearchRepository();

    if ($method === 'GET') {
        $q = trim((string)($_GET['q'] ?? ''));
        $all = !empty($_GET['all']);

        $models = $all ? $repo->getAll($q) : $repo->searchModels($q, 12);

        echo json_encode([
            'ok' => true,
            'count' => count($models),
            'models' => $models,
        ], JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($method === 'DELETE') {
        $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
        if ($id <= 0) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'Valid numeric id is required.']);
            exit;
        }
        $deleted = $repo->deleteById($id);
        echo json_encode([
            'ok' => true,
            'deleted' => $deleted,
        ]);
        exit;
    }

    if ($method === 'POST') {
        $rawBody = file_get_contents('php://input') ?: '';
        $payload = json_decode($rawBody, true);
        if (!is_array($payload)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Invalid JSON request body.']);
            exit;
        }

        $action = (string)($payload['action'] ?? '');
        if ($action === 'delete') {
            $id = isset($payload['id']) ? (int)$payload['id'] : 0;
            if ($id <= 0) {
                http_response_code(422);
                echo json_encode(['ok' => false, 'error' => 'Valid numeric id is required.']);
                exit;
            }
            $deleted = $repo->deleteById($id);
            echo json_encode(['ok' => true, 'deleted' => $deleted]);
            exit;
        }

        if (!empty($payload['id']) && is_numeric($payload['id'])) {
            $updated = $repo->updateById((int)$payload['id'], $payload);
            if ($updated === null) {
                http_response_code(404);
                echo json_encode(['ok' => false, 'error' => 'Research record not found.']);
                exit;
            }
            echo json_encode([
                'ok' => true,
                'message' => 'Research baseline updated.',
                'model' => $updated,
            ], JSON_UNESCAPED_SLASHES);
            exit;
        }

        $saved = $repo->upsertResearch($payload);
        echo json_encode([
            'ok' => true,
            'message' => 'Research baseline saved.',
            'model' => $saved,
        ], JSON_UNESCAPED_SLASHES);
        exit;
    }

    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed.']);
} catch (\InvalidArgumentException $e) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
} catch (\PDOException $e) {
    $isUnique = str_contains($e->getMessage(), 'UNIQUE');
    http_response_code($isUnique ? 409 : 500);
    echo json_encode([
        'ok' => false,
        'error' => $isUnique ? 'A record with that search query already exists.' : 'Database error.',
        'details' => $e->getMessage(),
    ]);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Server error while managing market research.',
        'details' => $e->getMessage(),
    ]);
}
