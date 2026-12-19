<?php
/**
 * Warehouse Smart Inventory Finder API
 * Returns full normalized warehouse inventory joined with working zones, location statuses,
 * unpacked specifications, and live facet catalogs for zero-latency keyboard-first filtering.
 */
require_once __DIR__ . '/../core/ApiResponse.php';
require_once __DIR__ . '/../core/database.php';

ApiResponse::requireAuth();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    ApiResponse::methodNotAllowed('Only GET requests are allowed.');
}

try {
    $conn_wh = Database::warehouse();
    $include_archived = isset($_GET['include_archived']) && $_GET['include_archived'] === '1';

    $sql = "
        SELECT
            i.id,
            i.sector,
            i.location_code,
            i.brand,
            i.model,
            i.specs_json,
            i.quantity,
            i.price,
            i.status,
            i.user_owner,
            i.last_updated_by,
            i.created_at,
            i.updated_at,
            COALESCE(NULLIF(TRIM(l.working_zone_name), ''), 'General') AS working_zone_name,
            COALESCE(TRIM(wz.display_title), '') AS zone_title,
            COALESCE(TRIM(wz.description), '') AS zone_description,
            COALESCE(NULLIF(TRIM(l.status), ''), 'Idle') AS location_status,
            COALESCE(l.is_archived, 0) AS is_archived
        FROM inventory i
        LEFT JOIN locations l ON i.location_code = l.location_code
        LEFT JOIN working_zones wz ON COALESCE(NULLIF(TRIM(l.working_zone_name), ''), 'General') = wz.name
    ";

    $params = [];
    if (!$include_archived) {
        $sql .= " WHERE COALESCE(l.is_archived, 0) = 0";
    }
    $sql .= " ORDER BY i.id DESC";

    $stmt = $conn_wh->prepare($sql);
    $stmt->execute($params);
    $raw_rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $tz_utc = new DateTimeZone('UTC');
    $tz_local = new DateTimeZone('America/Los_Angeles');

    $items = [];
    $facet_buckets = [
        'zones' => [],
        'locations' => [],
        'sectors' => [],
        'brands' => [],
        'cpus' => [],
        'gens' => [],
        'conditions' => []
    ];
    $add_facet = function (string $bucket, string $val) use (&$facet_buckets): void {
        $v = trim($val);
        if ($v === '') return;
        $k = strtolower($v);
        if (!isset($facet_buckets[$bucket][$k])) {
            $facet_buckets[$bucket][$k] = ['label' => $v, 'count' => 1];
        } else {
            $facet_buckets[$bucket][$k]['count']++;
        }
    };
    $total_units = 0;
    $total_value = 0.0;

    foreach ($raw_rows as $row) {
        $specs = json_decode($row['specs_json'] ?: '{}', true);
        if (!is_array($specs)) {
            $specs = [];
        }

        $sector = trim((string)($row['sector'] ?? 'Laptops'));
        $zone = trim((string)($row['working_zone_name'] ?? 'General'));
        $loc = trim((string)($row['location_code'] ?? ''));
        $brand = trim((string)($row['brand'] ?? ''));
        $model = trim((string)($row['model'] ?? ''));
        $qty = (int)($row['quantity'] ?? 0);
        $price = round((float)($row['price'] ?? 0.0), 2);
        $line_total = round($qty * $price, 2);

        $series = trim((string)($specs['series'] ?? ''));
        $cpu = trim((string)($specs['cpu'] ?? ''));
        $gen = trim((string)($specs['gen'] ?? ''));
        $cpu_gen = trim((string)($specs['cpu_gen'] ?? ''));
        if ($cpu === '' && $cpu_gen !== '') {
            $cpu = $cpu_gen;
        }
        $gpu = trim((string)($specs['gpu'] ?? ''));
        $ram = trim((string)($specs['ram'] ?? ''));
        $storage = trim((string)($specs['storage'] ?? ''));
        $battery = trim((string)($specs['battery'] ?? ''));
        $condition = trim((string)($specs['condition'] ?? ''));
        $notes = trim((string)($specs['notes'] ?? ''));
        $gaming_cat = trim((string)($specs['category'] ?? ($specs['gaming_category'] ?? '')));
        $dev_type = trim((string)($specs['type'] ?? ''));
        $voltage = trim((string)($specs['voltage'] ?? ''));

        $updated_raw = !empty($row['updated_at']) ? $row['updated_at'] : ($row['created_at'] ?? '');
        $updated_ts = 0;
        $updated_short = '';
        $created_date = '';
        $created_time = '';

        if (!empty($updated_raw)) {
            try {
                $dt = new DateTime($updated_raw, $tz_utc);
                $dt->setTimezone($tz_local);
                $updated_ts = $dt->getTimestamp();
                $updated_short = $dt->format('m/d/y');
            } catch (Exception $e) {
                $updated_short = substr($updated_raw, 0, 10);
            }
        }

        if (!empty($row['created_at'])) {
            try {
                $dtc = new DateTime($row['created_at'], $tz_utc);
                $dtc->setTimezone($tz_local);
                $created_date = $dtc->format('m/d/y');
                $created_time = $dtc->format('h:i A');
            } catch (Exception $e) {
                $created_date = substr($row['created_at'], 0, 10);
            }
        }

        $items[] = [
            'id' => (int)$row['id'],
            'zone' => $zone,
            'zone_title' => trim((string)($row['zone_title'] ?? '')),
            'zone_description' => trim((string)($row['zone_description'] ?? '')),
            'location_code' => $loc,
            'location_status' => trim((string)($row['location_status'] ?? 'Idle')),
            'is_archived' => (int)($row['is_archived'] ?? 0),
            'sector' => $sector,
            'brand' => $brand,
            'model' => $model,
            'series' => $series,
            'cpu' => $cpu,
            'gen' => $gen,
            'cpu_gen' => $cpu_gen,
            'gpu' => $gpu,
            'ram' => $ram,
            'storage' => $storage,
            'battery' => $battery,
            'condition' => $condition !== '' ? $condition : 'Untested',
            'qty' => $qty,
            'price' => $price,
            'total' => $line_total,
            'notes' => $notes,
            'gaming_category' => $gaming_cat,
            'type' => $dev_type,
            'voltage' => $voltage,
            'status' => trim((string)($row['status'] ?? '')),
            'owner' => trim((string)($row['user_owner'] ?? '')),
            'updated_by' => trim((string)($row['last_updated_by'] ?? '')),
            'updated_short' => $updated_short,
            'updated_ts' => $updated_ts,
            'created_date' => $created_date,
            'created_time' => $created_time
        ];

        $total_units += $qty;
        $total_value += $line_total;

        $add_facet('zones', $zone);
        $add_facet('locations', $loc);
        $add_facet('sectors', $sector);
        $add_facet('brands', $brand);
        if ($cpu !== '' && $cpu !== '-' && strtoupper($cpu) !== 'N/A') $add_facet('cpus', $cpu);
        if ($gen !== '' && $gen !== '-' && strtoupper($gen) !== 'N/A') $add_facet('gens', $gen);
        $cond_key = $condition !== '' ? $condition : 'Untested';
        $add_facet('conditions', $cond_key);
    }

    // Flatten case-folded facet buckets into clean label => count maps
    $flatten_facet = function (array $bucket, bool $sort_alpha = false): array {
        $out = [];
        foreach ($bucket as $entry) {
            $out[$entry['label']] = $entry['count'];
        }
        if ($sort_alpha) {
            uksort($out, 'strnatcasecmp');
        } else {
            arsort($out);
        }
        return $out;
    };

    $facet_zones = $flatten_facet($facet_buckets['zones'], true);
    $facet_locations = $flatten_facet($facet_buckets['locations'], true);
    $facet_sectors = $flatten_facet($facet_buckets['sectors'], false);
    $facet_brands = $flatten_facet($facet_buckets['brands'], false);
    $facet_cpus = $flatten_facet($facet_buckets['cpus'], false);
    $facet_gens = $flatten_facet($facet_buckets['gens'], false);
    $facet_conditions = $flatten_facet($facet_buckets['conditions'], false);

    $db_dir = Database::getDbDir();
    $wh_db_path = $db_dir . '/warehouse.db';
    $wh_wal_path = $wh_db_path . '-wal';
    $mtime = 0;
    if (file_exists($wh_db_path)) $mtime = max($mtime, (int)filemtime($wh_db_path));
    if (file_exists($wh_wal_path)) $mtime = max($mtime, (int)filemtime($wh_wal_path));

    ApiResponse::success([
        'items' => $items,
        'facets' => [
            'zones' => $facet_zones,
            'locations' => $facet_locations,
            'sectors' => $facet_sectors,
            'brands' => $facet_brands,
            'cpus' => $facet_cpus,
            'gens' => $facet_gens,
            'conditions' => $facet_conditions
        ],
        'meta' => [
            'total_rows' => count($items),
            'total_units' => $total_units,
            'total_value' => round($total_value, 2),
            'mtime' => $mtime,
            'generated_at' => gmdate('c')
        ]
    ], 'Smart inventory catalog loaded.');
} catch (Exception $e) {
    ApiResponse::error('Failed to load smart inventory catalog: ' . $e->getMessage(), 500);
}
