<?php
/**
 * Warehouse Shelf Audit & Sold History API
 * Dynamically loads live shelf stock and recent sold/reconciled logs for any location
 * so Shelf Audit & Sync works seamlessly from /app/orders/index.php?view=warehouse.
 */
require_once __DIR__ . '/../core/ApiResponse.php';
require_once __DIR__ . '/../core/database.php';

ApiResponse::requireAuth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    ApiResponse::methodNotAllowed('Only GET requests are allowed.');
}

$loc = trim((string)($_GET['loc'] ?? ''));
$sector = trim((string)($_GET['sector'] ?? 'ALL'));

if ($loc === '') {
    ApiResponse::error('Shelf location code (loc) is required.', 400);
}

try {
    $conn_wh = Database::warehouse();

    // Location metadata
    $stmt_loc = $conn_wh->prepare("
        SELECT location_code,
               COALESCE(NULLIF(TRIM(working_zone_name), ''), 'General') AS working_zone_name,
               COALESCE(NULLIF(TRIM(status), ''), 'Idle') AS status
        FROM locations
        WHERE location_code = ?
        LIMIT 1
    ");
    $stmt_loc->execute([$loc]);
    $loc_meta = $stmt_loc->fetch(PDO::FETCH_ASSOC) ?: [
        'location_code' => $loc,
        'working_zone_name' => 'General',
        'status' => 'Idle'
    ];

    $filter_by_sector = ($sector !== '' && strtoupper($sector) !== 'ALL' && strcasecmp($sector, 'Master') !== 0);

    // Shelf inventory items
    if ($filter_by_sector) {
        $stmt_items = $conn_wh->prepare("
            SELECT id, sector, location_code, brand, model, specs_json, quantity, price, updated_at
            FROM inventory
            WHERE location_code = ? AND sector = ?
            ORDER BY id DESC
        ");
        $stmt_items->execute([$loc, $sector]);
    } else {
        $stmt_items = $conn_wh->prepare("
            SELECT id, sector, location_code, brand, model, specs_json, quantity, price, updated_at
            FROM inventory
            WHERE location_code = ?
            ORDER BY sector ASC, id DESC
        ");
        $stmt_items->execute([$loc]);
    }
    $raw_items = $stmt_items->fetchAll(PDO::FETCH_ASSOC);

    $items = [];
    $total_units = 0;
    $total_value = 0.0;

    foreach ($raw_items as $it) {
        $specs = json_decode($it['specs_json'] ?: '{}', true);
        if (!is_array($specs)) {
            $specs = [];
        }

        $spec_parts = array_values(array_filter([
            $specs['cpu'] ?? ($specs['cpu_gen'] ?? ''),
            $specs['gen'] ?? '',
            $specs['ram'] ?? '',
            $specs['storage'] ?? '',
            $specs['series'] ?? '',
            $specs['condition'] ?? '',
            $specs['notes'] ?? ''
        ], function ($v) {
            $s = trim((string)$v);
            return $s !== '' && $s !== '-';
        }));

        $qty = (int)($it['quantity'] ?? 0);
        $price = round((float)($it['price'] ?? 0.0), 2);
        $total_units += $qty;
        $total_value += ($qty * $price);

        $items[] = [
            'id' => (int)$it['id'],
            'sector' => (string)($it['sector'] ?? 'Laptops'),
            'location_code' => (string)$it['location_code'],
            'brand' => (string)$it['brand'],
            'model' => (string)$it['model'],
            'quantity' => $qty,
            'price' => $price,
            'spec_summary' => implode(' • ', $spec_parts),
            'search_blob' => strtolower(trim($it['brand'] . ' ' . $it['model'] . ' ' . ($it['sector'] ?? '') . ' ' . implode(' ', $spec_parts)))
        ];
    }

    // Recent sold / reconciled log for this shelf
    $recent_sold = [];
    try {
        if ($filter_by_sector) {
            $stmt_sold = $conn_wh->prepare("
                SELECT id, location_code, sector, brand, model, quantity, sold_price, sold_by, reason, sold_at
                FROM sold_items
                WHERE location_code = ? AND sector = ?
                ORDER BY id DESC
                LIMIT 20
            ");
            $stmt_sold->execute([$loc, $sector]);
        } else {
            $stmt_sold = $conn_wh->prepare("
                SELECT id, location_code, sector, brand, model, quantity, sold_price, sold_by, reason, sold_at
                FROM sold_items
                WHERE location_code = ?
                ORDER BY id DESC
                LIMIT 20
            ");
            $stmt_sold->execute([$loc]);
        }
        $recent_sold = $stmt_sold->fetchAll(PDO::FETCH_ASSOC);
    } catch (Exception $e) {
        $recent_sold = [];
    }

    ApiResponse::success([
        'location' => $loc_meta,
        'sector' => $filter_by_sector ? $sector : 'ALL',
        'items' => $items,
        'recent_sold' => $recent_sold,
        'totals' => [
            'row_count' => count($items),
            'total_units' => $total_units,
            'total_value' => round($total_value, 2)
        ]
    ], 'Shelf audit snapshot loaded.');
} catch (Exception $e) {
    ApiResponse::error('Failed to load shelf audit data: ' . $e->getMessage(), 500);
}
