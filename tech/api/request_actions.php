<?php
require_once __DIR__ . '/../core/database.php';
require_once __DIR__ . '/../core/auth.php';
if (file_exists(__DIR__ . '/../../orders/core/Audit.php')) {
    require_once __DIR__ . '/../../orders/core/Audit.php';
}

header('Content-Type: application/json');

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    echo json_encode(['success' => false, 'error' => 'Invalid request method.']);
    exit();
}

$action = trim($_POST['action'] ?? '');
$id = (int)($_POST['id'] ?? 0);
$username = $_SESSION['username'] ?? '';
$user_role = $_SESSION['role'] ?? '';
$is_admin = (
    strtolower($user_role) === 'admin' || 
    strtolower($username) === 'admin' || 
    strpos(strtolower($user_role), 'admin') !== false
);

if ($id <= 0) {
    echo json_encode(['success' => false, 'error' => 'Invalid Log ID.']);
    exit();
}

try {
    $conn = Database::tech();

    // Check if the log belongs to this user (or user is Admin)
    $stmt_check = $conn->prepare("SELECT * FROM logs WHERE id = ?");
    $stmt_check->execute([$id]);
    $log = $stmt_check->fetch(PDO::FETCH_ASSOC);

    if (!$log) {
        echo json_encode(['success' => false, 'error' => 'Log entry not found.']);
        exit();
    }

    if (!$is_admin && $log['tech_id'] !== $username) {
        if ($action === 'request_delete') {
            $stmt_req = $conn->prepare("UPDATE logs SET delete_requested = 1 WHERE id = ?");
            $stmt_req->execute([$id]);
            echo json_encode(['success' => true, 'pending' => true, 'message' => 'Delete request submitted to Admin for approval.']);
            exit();
        } elseif ($action === 'toggle_status') {
            $stmt_req = $conn->prepare("UPDATE logs SET status_change_requested = 'Bad' WHERE id = ?");
            $stmt_req->execute([$id]);
            echo json_encode(['success' => true, 'pending' => true, 'message' => 'Status change request submitted to Admin for approval.']);
            exit();
        } else {
            echo json_encode(['success' => false, 'error' => 'Access Denied: You cannot modify logs belonging to other technicians.']);
            exit();
        }
    }

    // Handle Actions
    if ($action === 'edit') {
        $qty = max(1, (int)($_POST['qty'] ?? 1));
        $make = trim($_POST['make'] ?? '');
        $model = trim($_POST['model'] ?? '');
        $series = trim($_POST['series'] ?? '');
        $serial_number = trim($_POST['serial_number'] ?? '');
        $location = trim($_POST['location'] ?? '');
        $delivery_status = trim($_POST['delivery_status'] ?? 'Delivered to Shelf');
        $delivery_destination = trim($_POST['delivery_destination'] ?? '');
        if ($delivery_destination === '' && $location !== '' && $delivery_status === 'Delivered to Shelf') {
            $delivery_destination = $location;
        }
        $ready_for_warehouse = ($delivery_status === 'Delivered to Shelf') ? 1 : 0;

        $cpu_gen   = trim($_POST['cpu_gen'] ?? '');
        $cpu_specs = trim($_POST['cpu_specs'] ?? '');
        $cpu_cores = trim($_POST['cpu_cores'] ?? '');
        $cpu_speed = trim($_POST['cpu_speed'] ?? '');
        $cpu_raw   = trim($_POST['cpu'] ?? '');

        if ($cpu_specs !== '' || $cpu_gen !== '') {
            $cpu = trim($cpu_specs . ($cpu_gen !== '' ? " ({$cpu_gen})" : ''));
        } else {
            $cpu = $cpu_raw;
        }

        $gpu            = trim($_POST['gpu'] ?? '');
        $screen_res     = trim($_POST['screen_res'] ?? '');
        $ram            = trim($_POST['ram'] ?? '');
        $storage        = trim($_POST['storage'] ?? '');
        $battery        = trim($_POST['battery'] ?? '');
        $battery_specs  = trim($_POST['battery_specs'] ?? '');
        $bios_state     = trim($_POST['bios_state'] ?? '');
        $os             = trim($_POST['os'] ?? '');
        $cosmetic_grade = trim($_POST['cosmetic_grade'] ?? '');
        $batch_number   = trim($_POST['batch_number'] ?? '');
        $notes          = trim($_POST['notes'] ?? '');

        // Admins can optionally adjust Good/Bad status directly inside Edit Modal
        $new_status = $log['status'];
        if ($is_admin && isset($_POST['status'])) {
            $req_status = trim($_POST['status']);
            if ($req_status === 'Good' || $req_status === 'Bad') {
                $new_status = $req_status;
            }
        }

        if (empty($make) || empty($model)) {
            echo json_encode(['success' => false, 'error' => 'Make and Model are required.']);
            exit();
        }

        // ── SYNCHRONIZE WITH LABELS.DB ──
        $conn_labels = Database::labels();
        $notes_words = array_values(array_filter(preg_split('/\s+/', $notes), fn($w) => $w !== ''));
        $notes_clean = implode(' ', array_slice($notes_words, 0, 3));
        $battery_int = (stripos($battery, 'Good') !== false || $battery === '1')
            ? 1
            : ((stripos($battery, 'Dead') !== false || stripos($battery, 'Missing') !== false || $battery === '0') ? 0 : null);
        $label_cpu_specs = $cpu_specs !== '' ? $cpu_specs : $cpu;

        $current_label_id = (int)($log['label_id'] ?? 0);
        $final_label_id = $current_label_id;

        $other_logs_count = 0;
        if ($current_label_id > 0) {
            $stmt_cnt = $conn->prepare("SELECT COUNT(*) FROM logs WHERE label_id = ? AND id != ?");
            $stmt_cnt->execute([$current_label_id, $id]);
            $other_logs_count = (int)$stmt_cnt->fetchColumn();
        }

        if ($current_label_id > 0 && $other_logs_count === 0) {
            // Only this log uses this label: update the existing master label in labels.db directly!
            $stmt_lbl_up = $conn_labels->prepare("
                UPDATE items SET
                    brand = ?, model = ?, series = ?, serial_number = ?,
                    cpu_gen = ?, cpu_specs = ?, cpu_cores = ?, cpu_speed = ?,
                    ram = ?, storage = ?, gpu = ?, screen_res = ?,
                    os_version = ?, cosmetic_grade = ?, warehouse_location = ?, work_notes = ?,
                    bios_state = ?, battery = ?, battery_specs = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            ");
            $stmt_lbl_up->execute([
                $make, $model, $series, $serial_number,
                $cpu_gen, $label_cpu_specs, $cpu_cores, $cpu_speed,
                $ram, $storage, $gpu, $screen_res,
                $os, $cosmetic_grade, $location, $notes_clean,
                $bios_state, $battery_int, $battery_specs, $current_label_id
            ]);
            $final_label_id = $current_label_id;
        } else {
            // Other logs share this label or no label exists: match exact specs (including CPU, OS, Battery, BIOS, GPU) or create a new label
            $stmt_spec = $conn_labels->prepare("
                SELECT id FROM items
                WHERE LOWER(TRIM(brand)) = LOWER(TRIM(:brand))
                  AND LOWER(TRIM(model)) = LOWER(TRIM(:model))
                  AND (LOWER(TRIM(COALESCE(series, ''))) = LOWER(TRIM(:series)) OR (:series = '' AND (series IS NULL OR series = '')))
                  AND (LOWER(TRIM(COALESCE(cpu_specs, ''))) = LOWER(TRIM(:cpu_specs)) OR (:cpu_specs = '' AND (cpu_specs IS NULL OR cpu_specs = '')))
                  AND (LOWER(TRIM(COALESCE(cpu_gen, ''))) = LOWER(TRIM(:cpu_gen)) OR (:cpu_gen = '' AND (cpu_gen IS NULL OR cpu_gen = '')))
                  AND (LOWER(TRIM(COALESCE(ram, ''))) = LOWER(TRIM(:ram)) OR (:ram = '' AND (ram IS NULL OR ram = '')))
                  AND (LOWER(TRIM(COALESCE(storage, ''))) = LOWER(TRIM(:storage)) OR (:storage = '' AND (storage IS NULL OR storage = '')))
                  AND (LOWER(TRIM(COALESCE(os_version, ''))) = LOWER(TRIM(:os)) OR (:os = '' AND (os_version IS NULL OR os_version = '')))
                  AND (LOWER(TRIM(COALESCE(gpu, ''))) = LOWER(TRIM(:gpu)) OR (:gpu = '' AND (gpu IS NULL OR gpu = '')))
                  AND (LOWER(TRIM(COALESCE(bios_state, ''))) = LOWER(TRIM(:bios_state)) OR (:bios_state = '' AND (bios_state IS NULL OR bios_state = '')))
                  AND (
                        (:battery IS NULL AND battery IS NULL)
                        OR (:battery IS NOT NULL AND battery = :battery)
                      )
                ORDER BY id ASC LIMIT 1
            ");
            $stmt_spec->execute([
                ':brand'      => $make,
                ':model'      => $model,
                ':series'     => $series,
                ':cpu_specs'  => $label_cpu_specs,
                ':cpu_gen'    => $cpu_gen,
                ':ram'        => $ram,
                ':storage'    => $storage,
                ':os'         => $os,
                ':gpu'        => $gpu,
                ':bios_state' => $bios_state,
                ':battery'    => $battery_int
            ]);
            $matched_id = $stmt_spec->fetchColumn();

            if ($matched_id) {
                $final_label_id = (int)$matched_id;
            } else {
                $stmt_ins = $conn_labels->prepare("
                    INSERT INTO items (
                        brand, model, series, serial_number,
                        cpu_gen, cpu_specs, cpu_cores, cpu_speed,
                        ram, storage, gpu, screen_res,
                        os_version, cosmetic_grade, warehouse_location, work_notes,
                        bios_state, battery, battery_specs, description, status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Refurbished', 'Tested')
                ");
                $stmt_ins->execute([
                    $make, $model, $series, $serial_number,
                    $cpu_gen, $label_cpu_specs, $cpu_cores, $cpu_speed,
                    $ram, $storage, $gpu, $screen_res,
                    $os, $cosmetic_grade, $location, $notes_clean,
                    $bios_state, $battery_int, $battery_specs
                ]);
                $final_label_id = (int)$conn_labels->lastInsertId();
            }
        }

        $stmt_up = $conn->prepare("
            UPDATE logs
            SET status = ?, qty = ?, make = ?, model = ?, series = ?, serial_number = ?,
                location = ?, delivery_status = ?, delivery_destination = ?, ready_for_warehouse = ?, batch_number = ?,
                cpu = ?, cpu_gen = ?, cpu_specs = ?, cpu_cores = ?, cpu_speed = ?,
                gpu = ?, screen_res = ?, ram = ?, storage = ?,
                battery = ?, battery_specs = ?, bios_state = ?, os = ?, cosmetic_grade = ?,
                notes = ?, label_id = ?, edited = 1
            WHERE id = ?
        ");
        $stmt_up->execute([
            $new_status, $qty, $make, $model, $series, $serial_number,
            $location, $delivery_status, $delivery_destination, $ready_for_warehouse, $batch_number,
            $cpu, $cpu_gen, $cpu_specs, $cpu_cores, $cpu_speed,
            $gpu, $screen_res, $ram, $storage,
            $battery, $battery_specs, $bios_state, $os, $cosmetic_grade,
            $notes, $final_label_id, $id
        ]);

        if (class_exists('Audit')) {
            Audit::log('EDIT_TECH_LOG', (string)$id, json_encode(['make' => $make, 'model' => $model, 'cpu' => $cpu, 'ram' => $ram, 'storage' => $storage, 'label_id' => $final_label_id]), 'tech');
        }

        echo json_encode(['success' => true, 'id' => $id, 'message' => 'Log updated successfully.', 'label_id' => $final_label_id]);
        exit();

    } elseif ($action === 'request_delete' || $action === 'admin_delete' || $action === 'delete') {
        if ($is_admin) {
            // Admin deletes immediately
            $stmt_del = $conn->prepare("DELETE FROM logs WHERE id = ?");
            $stmt_del->execute([$id]);
            echo json_encode(['success' => true, 'immediate' => true, 'message' => 'Log entry deleted immediately by Admin.']);
            exit();
        } else {
            // Technician requests delete
            $stmt_req = $conn->prepare("UPDATE logs SET delete_requested = 1 WHERE id = ?");
            $stmt_req->execute([$id]);
            echo json_encode(['success' => true, 'pending' => true, 'message' => 'Delete request submitted to Admin.']);
            exit();
        }

    } elseif ($action === 'approve_delete') {
        if (!$is_admin) {
            echo json_encode(['success' => false, 'error' => 'Access Denied: Admin role required to approve deletion.']);
            exit();
        }
        $stmt_del = $conn->prepare("DELETE FROM logs WHERE id = ?");
        $stmt_del->execute([$id]);
        echo json_encode(['success' => true, 'immediate' => true, 'message' => 'Delete request approved and log entry deleted.']);
        exit();

    } elseif ($action === 'toggle_status') {
        $current_status = $log['status'];

        if ($current_status === 'Bad') {
            // Toggle Bad -> Good is allowed immediately
            $stmt_up = $conn->prepare("UPDATE logs SET status = 'Good', status_change_requested = '' WHERE id = ?");
            $stmt_up->execute([$id]);
            echo json_encode(['success' => true, 'immediate' => true, 'status' => 'Good', 'message' => 'Status changed immediately to Good.']);
            exit();
        } else {
            // Toggle Good -> Bad is limited to 5/day per technician
            if ($is_admin) {
                // Admin has no limit
                $stmt_up = $conn->prepare("UPDATE logs SET status = 'Bad', status_change_requested = '' WHERE id = ?");
                $stmt_up->execute([$id]);
                echo json_encode(['success' => true, 'immediate' => true, 'status' => 'Bad', 'message' => 'Status changed immediately to Bad by Admin.']);
                exit();
            }

            // Check technician daily limit (Pacific Time)
            $tech_id = $log['tech_id'];
            $today = date('Y-m-d');

            $stmt_limit = $conn->prepare("SELECT change_count FROM daily_status_changes WHERE tech_id = ? AND change_date = ?");
            $stmt_limit->execute([$tech_id, $today]);
            $count = $stmt_limit->fetchColumn();

            if ($count === false) {
                // First change today
                $stmt_ins = $conn->prepare("INSERT INTO daily_status_changes (tech_id, change_date, change_count) VALUES (?, ?, 1)");
                $stmt_ins->execute([$tech_id, $today]);

                $stmt_up = $conn->prepare("UPDATE logs SET status = 'Bad', status_change_requested = '' WHERE id = ?");
                $stmt_up->execute([$id]);

                echo json_encode(['success' => true, 'immediate' => true, 'status' => 'Bad', 'message' => 'Status changed to Bad. Daily change count: 1/5.']);
                exit();
            } elseif ((int)$count < 5) {
                // Below daily limit
                $new_count = (int)$count + 1;
                $stmt_up_count = $conn->prepare("UPDATE daily_status_changes SET change_count = ? WHERE tech_id = ? AND change_date = ?");
                $stmt_up_count->execute([$new_count, $tech_id, $today]);

                $stmt_up = $conn->prepare("UPDATE logs SET status = 'Bad', status_change_requested = '' WHERE id = ?");
                $stmt_up->execute([$id]);

                echo json_encode(['success' => true, 'immediate' => true, 'status' => 'Bad', 'message' => "Status changed to Bad. Daily change count: {$new_count}/5."]);
                exit();
            } else {
                // Limit reached: request status change
                $stmt_req = $conn->prepare("UPDATE logs SET status_change_requested = 'Bad' WHERE id = ?");
                $stmt_req->execute([$id]);

                echo json_encode(['success' => true, 'pending' => true, 'message' => 'Daily limit of 5 status changes reached. Request submitted to Admin.']);
                exit();
            }
        }
    } else {
        echo json_encode(['success' => false, 'error' => 'Unknown action.']);
        exit();
    }

} catch (PDOException $e) {
    echo json_encode(['success' => false, 'error' => 'Database error: ' . $e->getMessage()]);
}
?>
