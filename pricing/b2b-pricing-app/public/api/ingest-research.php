<?php
declare(strict_types=1);

require_once __DIR__ . '/../../src/Database/Connection.php';
require_once __DIR__ . '/../../src/Repositories/MarketResearchRepository.php';
require_once __DIR__ . '/../../src/Services/ResearchParser.php';

use PricingApp\Database\Connection;
use PricingApp\Repositories\MarketResearchRepository;
use PricingApp\Services\ResearchParser;

// CORS headers for Chrome Extension (ebay.com) and local XAMPP origins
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

    $saveToDb = array_key_exists('save', $payload) ? (bool)$payload['save'] : true;
    $parser = new ResearchParser();
    $repo = new MarketResearchRepository();

    $recordsToProcess = [];
    if (isset($payload['raw_text']) && is_string($payload['raw_text'])) {
        $recordsToProcess = $parser->parse($payload['raw_text']);
    } else {
        // Direct structured JSON payload (e.g. from Chrome Extension or manual API POST)
        $recordsToProcess = $parser->parse(json_encode($payload));
    }

    $outputRecords = [];
    $passthroughKeys = ['qty', 'untested', 'no_ram', 'no_ssd', 'dedicated_gpu', 'feature_touchscreen', 'feature_2in1_x360', 'feature_rgb'];
    foreach ($recordsToProcess as $rec) {
        if ($saveToDb) {
            $saved = $repo->upsertResearch($rec);
            // Keep null STR (not entered) and Quick Price toggles from the pasted payload
            if (!isset($rec['sell_through_rate']) || $rec['sell_through_rate'] === null) {
                $saved['sell_through_rate'] = null;
            }
            foreach ($passthroughKeys as $k) {
                if (array_key_exists($k, $rec)) {
                    $saved[$k] = $rec[$k];
                }
            }
            $outputRecords[] = $saved;
        } else {
            $outputRecords[] = $rec;
        }
    }

    echo json_encode([
        'ok' => true,
        'saved' => $saveToDb,
        'count' => count($outputRecords),
        'records' => $outputRecords,
    ], JSON_UNESCAPED_SLASHES);
} catch (\InvalidArgumentException $e) {
    http_response_code(422);
    echo json_encode([
        'ok' => false,
        'error' => $e->getMessage(),
    ]);
} catch (\Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Server error while ingesting market research.',
        'details' => $e->getMessage(),
    ]);
}
