<?php
if (!ob_start('ob_gzhandler')) {
    ob_start();
}
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");
header("Pragma: no-cache");
header("Expires: 0");
require_once 'core/database.php';
require_once __DIR__ . '/core/UI.php';
include 'core/auth.php';

// --- ROUTING & LOGIC PHASE (Pre-Output) ---
if (isset($_GET['reset'])) {
    unset($_SESSION['active_customer_id']);
    unset($_SESSION['return_customer_id']);
    unset($_SESSION['last_viewed_order_id']);
}
$view = $_GET['view'] ?? 'default';
$is_new_order = (!isset($_GET['view']) || $_GET['view'] === 'new_order') && !empty($_GET['customer_id']);

$routes = [
    'register'          => ['page' =>'pages/new_customer.php',     'css' => 'customer_registry.css'],
    'orders'            => ['page' =>'pages/orders.php',           'css' => 'orders.css'],
    'leads'             => ['page' =>'pages/leads.php',            'css' => 'leads.css'],
    'warehouse'         => ['page' =>'pages/warehouse.php',        'css' => 'warehouse.css'],
    'import_warehouse'  => ['page' =>'pages/import_warehouse.php', 'css' => 'warehouse.css'],
    'inbound'           => ['page' =>'pages/inbound.php',          'css' => 'inbound.css'],
    'settings'          => ['page' =>'pages/settings.php',         'css' => 'style.css'],
    'calendar'          => ['page' =>'pages/calendar.php',         'css' => 'calendar.css'],
    'default'           => ['page' =>'pages/customer_registry.php','css' => 'customer_registry.css'],
    'new_order'         => ['page' =>'pages/new_order.php',        'css' => 'new_order.css'],
    'trends'            => ['page' =>'pages/trends.php',           'css' => 'trends.css'],
    'import_sales'      => ['page' =>'pages/import_sales.php',      'css' => 'orders.css']
];

$active_key = $is_new_order ? 'new_order' : (isset($routes[$view]) ? $view : 'default');

// --- ROLE BASED ACCESS CONTROL ---
$user_role = $_SESSION['role'] ?? 'Operator';

// Technicians cannot access Orders — redirect to Tech Dashboard
if ($user_role === 'Technician') {
    header("Location: ../tech/index.php");
    exit();
}

if ($user_role === 'Operator') {
    $allowed_operator_keys = ['warehouse', 'import_warehouse', 'inbound', 'settings', 'trends'];
    if (!in_array($active_key, $allowed_operator_keys)) {
        $active_key = 'warehouse';
    } elseif ($active_key === 'trends') {
        $_GET['tab'] = 'tab-matrix';
    }
} elseif ($user_role === 'Front Desk') {
    $allowed_front_desk_keys = ['trends', 'calendar', 'settings'];
    if (!in_array($active_key, $allowed_front_desk_keys)) {
        $active_key = 'calendar';
    }
} elseif ($user_role !== 'Admin') {
    $active_key = 'warehouse';
}

$active_route = $routes[$active_key];

// Global State Initialization
$selected_sector = $_GET['sector'] ?? 'Laptops';
$selected_loc = $_GET['loc'] ?? null;
$selected_zone = $_GET['zone'] ?? null;

if ($selected_loc && !$selected_zone) {
    try {
        $conn_wh_check = Database::warehouse();
        $stmt_zc = $conn_wh_check->prepare("SELECT working_zone_name FROM locations WHERE location_code = ? LIMIT 1");
        $stmt_zc->execute([$selected_loc]);
        $selected_zone = $stmt_zc->fetchColumn() ?: null;
    } catch (Exception $e) {}
}

// Order Creation Logic (Move here to prevent headers already sent)
if (isset($_GET['action']) && $_GET['action'] === 'create_new_order' && isset($_GET['customer_id'])) {
    $conn_o = Database::orders();
    $new_order_id = 'ORD-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
    $stmt = $conn_o->prepare("INSERT INTO orders (order_id, customer_id, status) VALUES (?, ?, 'active')");
    $stmt->execute([$new_order_id, $_GET['customer_id']]);
    header("Location: index.php?customer_id=" . urlencode($_GET['customer_id']) . "&order_id=" . $new_order_id);
    exit();
}

if ($is_new_order) {
    $current_customer = $_GET['customer_id'];
    $current_order = $_GET['order_id'] ?? null;
}

// Build structured breadcrumb trail for the active route and role
$crumb_customer_name = '';
if ($is_new_order && !empty($current_customer)) {
    try {
        $conn_crumb_cust = Database::customers();
        $stmt_cc = $conn_crumb_cust->prepare("SELECT company_name FROM customers WHERE customer_id = ? LIMIT 1");
        $stmt_cc->execute([$current_customer]);
        $crumb_customer_name = trim((string)($stmt_cc->fetchColumn() ?: ''));
    } catch (Exception $e) {
        $crumb_customer_name = '';
    }
}

$customers_reset_onclick = "if (typeof clearActiveCustomer === 'function') { clearActiveCustomer(); }";
$breadcrumbs = [];

switch ($active_key) {
    case 'default':
        $breadcrumbs[] = [
            'icon'    => '👥',
            'label'   => 'Customers',
            'href'    => 'index.php?reset=1',
            'onclick' => $customers_reset_onclick,
            'active'  => true,
        ];
        break;

    case 'register':
        $breadcrumbs[] = [
            'icon'    => '👥',
            'label'   => 'Customers',
            'href'    => 'index.php?reset=1',
            'onclick' => $customers_reset_onclick,
            'active'  => false,
        ];
        $breadcrumbs[] = [
            'icon'    => '➕',
            'label'   => 'Register Customer',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'new_order':
        $breadcrumbs[] = [
            'icon'    => '👥',
            'label'   => 'Customers',
            'href'    => 'index.php?reset=1',
            'onclick' => $customers_reset_onclick,
            'active'  => false,
        ];
        if ($crumb_customer_name !== '') {
            $encoded_cid = urlencode($current_customer);
            $breadcrumbs[] = [
                'icon'    => '🏢',
                'label'   => $crumb_customer_name,
                'href'    => 'index.php?select_customer=' . $encoded_cid . '#customer-' . $encoded_cid,
                'onclick' => null,
                'active'  => false,
            ];
        }
        $breadcrumbs[] = [
            'icon'    => '📝',
            'label'   => !empty($current_order) ? 'Order ' . $current_order : 'Order Entry',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'warehouse':
        $has_zone = !empty($selected_zone);
        $has_loc  = !empty($selected_loc);
        $breadcrumbs[] = [
            'icon'    => '🏬',
            'label'   => 'Warehouse',
            'href'    => ($has_zone || $has_loc) ? 'index.php?view=warehouse' : null,
            'onclick' => null,
            'active'  => (!$has_zone && !$has_loc),
        ];
        if ($has_zone) {
            $breadcrumbs[] = [
                'icon'    => '🏢',
                'label'   => 'Zone ' . $selected_zone,
                'href'    => $has_loc ? 'index.php?view=warehouse&sector=' . urlencode($selected_sector) . '&zone=' . urlencode($selected_zone) : null,
                'onclick' => null,
                'active'  => !$has_loc,
            ];
        }
        if ($has_loc) {
            $breadcrumbs[] = [
                'icon'    => '📍',
                'label'   => 'Shelf ' . $selected_loc,
                'href'    => null,
                'onclick' => null,
                'active'  => true,
            ];
        }
        break;

    case 'import_warehouse':
        $breadcrumbs[] = [
            'icon'    => '🏬',
            'label'   => 'Warehouse',
            'href'    => 'index.php?view=warehouse',
            'onclick' => null,
            'active'  => false,
        ];
        $breadcrumbs[] = [
            'icon'    => '📥',
            'label'   => 'Import Manifest',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'orders':
        $order_type = $_GET['type'] ?? '';
        $order_type_map = [
            'completed' => ['icon' => '✅', 'label' => 'Finalized History'],
            'weekly'    => ['icon' => '📊', 'label' => 'Weekly Summary'],
            'active'    => ['icon' => '⚡', 'label' => 'Active Batches'],
        ];
        $has_order_type = isset($order_type_map[$order_type]);
        $breadcrumbs[] = [
            'icon'    => '📦',
            'label'   => 'All Orders',
            'href'    => $has_order_type ? 'index.php?view=orders' : null,
            'onclick' => null,
            'active'  => !$has_order_type,
        ];
        if ($has_order_type) {
            $breadcrumbs[] = [
                'icon'    => $order_type_map[$order_type]['icon'],
                'label'   => $order_type_map[$order_type]['label'],
                'href'    => null,
                'onclick' => null,
                'active'  => true,
            ];
        }
        break;

    case 'import_sales':
        $breadcrumbs[] = [
            'icon'    => '📦',
            'label'   => 'All Orders',
            'href'    => 'index.php?view=orders',
            'onclick' => null,
            'active'  => false,
        ];
        $breadcrumbs[] = [
            'icon'    => '📥',
            'label'   => 'Import Sales',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'leads':
        $breadcrumbs[] = [
            'icon'    => '🎯',
            'label'   => 'Leads',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'trends':
        if ($user_role === 'Operator') {
            $breadcrumbs[] = [
                'icon'    => '💵',
                'label'   => 'B2B Untested',
                'href'    => null,
                'onclick' => null,
                'active'  => true,
            ];
        } else {
            $trends_tab = $_GET['tab'] ?? '';
            $trends_tab_map = [
                'tab-velocity'  => ['icon' => '🔥', 'label' => 'Demand Velocity'],
                'tab-pricing'   => ['icon' => '💹', 'label' => 'Pricing Curves'],
                'tab-cpu'       => ['icon' => '🖥️', 'label' => 'CPU Pricing'],
                'tab-customers' => ['icon' => '👥', 'label' => 'Customer Insights'],
                'tab-matrix'    => ['icon' => '💵', 'label' => 'B2B Untested'],
                'tab-tested'    => ['icon' => '🏷️', 'label' => 'Tested Market'],
            ];
            if (isset($trends_tab_map[$trends_tab])) {
                $breadcrumbs[] = [
                    'icon'    => '📈',
                    'label'   => 'Trends',
                    'href'    => 'index.php?view=trends',
                    'onclick' => null,
                    'active'  => false,
                ];
                $breadcrumbs[] = [
                    'icon'    => $trends_tab_map[$trends_tab]['icon'],
                    'label'   => $trends_tab_map[$trends_tab]['label'],
                    'href'    => null,
                    'onclick' => null,
                    'active'  => true,
                ];
            } else {
                $breadcrumbs[] = [
                    'icon'    => '📈',
                    'label'   => 'Trends Analysis',
                    'href'    => null,
                    'onclick' => null,
                    'active'  => true,
                ];
            }
        }
        break;

    case 'calendar':
        $breadcrumbs[] = [
            'icon'    => '📅',
            'label'   => 'Calendar',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'inbound':
        $breadcrumbs[] = [
            'icon'    => '📥',
            'label'   => 'Inbound',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;

    case 'settings':
        $breadcrumbs[] = [
            'icon'    => '⚙️',
            'label'   => 'Settings',
            'href'    => null,
            'onclick' => null,
            'active'  => true,
        ];
        break;
}

// BUFFERS the page content so sub-pages can still do redirects or set headers if needed (though top-level is better)
ob_start();
include $active_route['page'];
$page_content = ob_get_clean();
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Order Entry | System</title>
    <meta name="description" content="System Order Management and Warehouse Control System. Efficiently manage batches, and customer fulfillments.">

    <!-- Optimize Third-Party Connections (Non-blocking Fonts) -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap" media="print" onload="this.media='all'">
    <noscript>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap">
    </noscript>

    <!-- Global Component Styles -->
    <link rel="stylesheet" href="assets/styles/components.css">
    <link rel="stylesheet" href="assets/styles/dialogs.css?v=<?= filemtime('assets/styles/dialogs.css') ?>">

    <!-- Primary Stylesheet (LCP Priority) -->
    <link rel="stylesheet" href="assets/styles/style.css?v=<?= filemtime('assets/styles/style.css') ?>">

    <!-- Conditional Style Discovery -->
    <?php
        if ($active_route['css'] !== 'style.css') {
            $css_path = 'assets/styles/' . $active_route['css'];
            echo '<link rel="stylesheet" href="'.$css_path.'?v='.filemtime($css_path).'">';
        }
    ?>

    <link rel="icon" type="image/png" href="assets/icon/smart-home-sensor-wifi-black-outline-25276_1024.png">

    <!-- Security & CSRF Context -->
    <meta name="csrf-token" content="<?= htmlspecialchars(Security::getToken()) ?>">

    <!-- Global API & Sync Engine (AppSync) -->
    <script src="assets/js/app_sync.js?v=<?= filemtime('assets/js/app_sync.js') ?>"></script>

    <!-- Logic Initialization (Deferred) -->
    <script src="assets/js/sync.js?v=<?= filemtime('assets/js/sync.js') ?>" defer></script>
</head>

<body class="modern-theme">
    <?= UI::theme_init_script() ?>
    <?= UI::render_notifications() ?>
    <div class="breadcrumb-container" role="banner">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
            <!-- Order Manager Root Pill + Pop-Out Portal Return Pill -->
            <div class="breadcrumb-portal-group" id="breadcrumb-portal-group">
                <button type="button"
                    id="portal-pill-trigger"
                    class="crumb crumb-root"
                    onclick="togglePortalPill(event)"
                    aria-expanded="false"
                    aria-controls="portal-back-pill"
                    title="Tap to reveal link back to Operations Portal (/app/)">
                    <span class="crumb-root-badge" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="18" y1="20" x2="18" y2="10"></line>
                            <line x1="12" y1="20" x2="12" y2="4"></line>
                            <line x1="6" y1="20" x2="6" y2="14"></line>
                        </svg>
                    </span>
                    <span class="crumb-label">Order Manager</span>
                    <span class="crumb-root-caret" aria-hidden="true">›</span>
                </button>
                <a href="../index.php"
                    id="portal-back-pill"
                    class="crumb crumb-portal-pop"
                    hidden
                    title="Return to Operations Portal (/app/)">
                    <span class="portal-pop-arrow" aria-hidden="true">←</span>
                    <span class="crumb-label">Back to /app/</span>
                </a>
            </div>

            <?php foreach ($breadcrumbs as $crumb): ?>
                <span class="separator" aria-hidden="true">›</span>
                <?php if (!empty($crumb['href'])): ?>
                    <a href="<?= htmlspecialchars($crumb['href']) ?>"
                        <?= !empty($crumb['onclick']) ? 'onclick="' . htmlspecialchars($crumb['onclick'], ENT_QUOTES) . '"' : '' ?>
                        class="crumb <?= !empty($crumb['active']) ? 'active' : '' ?>"
                        <?= !empty($crumb['active']) ? 'aria-current="page"' : '' ?>>
                        <span class="crumb-icon" aria-hidden="true"><?= $crumb['icon'] ?></span>
                        <span class="crumb-label"><?= htmlspecialchars($crumb['label']) ?></span>
                    </a>
                <?php else: ?>
                    <span class="crumb <?= !empty($crumb['active']) ? 'active' : '' ?>"
                        <?= !empty($crumb['active']) ? 'aria-current="page"' : '' ?>>
                        <span class="crumb-icon" aria-hidden="true"><?= $crumb['icon'] ?></span>
                        <span class="crumb-label"><?= htmlspecialchars($crumb['label']) ?></span>
                    </span>
                <?php endif; ?>
            <?php endforeach; ?>
        </nav>

        <?php if ($active_key === 'inbound'): ?>
        <!-- Inbound Terminal Host Connection & Sync Bar -->
        <div id="inbound-host-toolbar" class="inbound-host-toolbar" aria-label="Inbound Server Connection">
            <button type="button" id="inbound-conn-pill" class="inbound-conn-pill is-checking" onclick="InboundHost.openModal()" title="Configure Inbound Terminal Host URL">
                <span class="inbound-conn-dot" aria-hidden="true"></span>
                <span id="inbound-conn-label">Checking host…</span>
            </button>
            <button type="button" id="btn-inbound-sync" class="inbound-toolbar-btn" onclick="InboundHost.syncNow()" title="Test connection and sync committed rows">
                <span id="inbound-sync-icon">↻</span>
                <span>Sync</span>
            </button>
            <button type="button" id="btn-inbound-host-settings" class="inbound-toolbar-btn inbound-toolbar-btn-settings" onclick="InboundHost.openModal()" title="Set remote sampleWHdata server URL">
                <span>⚙</span>
                <span>Host</span>
            </button>
        </div>
        <?php endif; ?>

        <!-- Consolidated Hamburger Navigation Menu -->
        <div class="nav-hamburger-container">
            <button type="button"
                id="btn-hamburger-toggle"
                class="btn-hamburger"
                onclick="toggleNavDropdown(event)"
                aria-label="Toggle navigation menu"
                aria-expanded="false"
                aria-controls="nav-dropdown-menu">
                ☰
            </button>
            <div id="nav-dropdown-menu" class="nav-dropdown" hidden>
                <?php if ($user_role === 'Admin'): ?>
                    <a href="index.php?reset=1"
                        onclick="<?= htmlspecialchars($customers_reset_onclick, ENT_QUOTES) ?>"
                        class="dropdown-item <?= $active_key === 'default' ? 'active' : '' ?>">
                        <span>👥</span> Customers
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin' || $user_role === 'Front Desk'): ?>
                    <a href="index.php?view=calendar" class="dropdown-item <?= $active_key === 'calendar' ? 'active' : '' ?>">
                        <span>📅</span> Calendar
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin'): ?>
                    <a href="index.php?view=leads" class="dropdown-item <?= $active_key === 'leads' ? 'active' : '' ?>">
                        <span>🎯</span> Leads
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin' || $user_role === 'Operator'): ?>
                    <a href="index.php?view=warehouse" class="dropdown-item <?= in_array($active_key, ['warehouse', 'import_warehouse']) ? 'active' : '' ?>">
                        <span>🏬</span> Warehouse
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin'): ?>
                    <a href="index.php?view=orders" class="dropdown-item <?= in_array($active_key, ['orders', 'import_sales']) ? 'active' : '' ?>">
                        <span>📦</span> All Orders
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin' || $user_role === 'Front Desk'): ?>
                    <a href="index.php?view=trends" class="dropdown-item <?= $active_key === 'trends' && (!isset($_GET['tab']) || $_GET['tab'] !== 'tab-matrix') ? 'active' : '' ?>">
                        <span>📈</span> Trends Analysis
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin' || $user_role === 'Operator'): ?>
                    <a href="index.php?view=trends&tab=tab-matrix" class="dropdown-item <?= $active_key === 'trends' && isset($_GET['tab']) && $_GET['tab'] === 'tab-matrix' ? 'active' : '' ?>">
                        <span>💵</span> B2B Untested
                    </a>
                <?php endif; ?>

                <?php if ($user_role === 'Admin' || $user_role === 'Operator'): ?>
                    <a href="index.php?view=inbound" class="dropdown-item <?= $active_key === 'inbound' ? 'active' : '' ?>">
                        <span>📥</span> Inbound
                    </a>
                <?php endif; ?>

                <a href="index.php?view=settings" class="dropdown-item <?= $active_key === 'settings' ? 'active' : '' ?>">
                    <span>⚙️</span> Settings
                </a>
            </div>
        </div>

        <script>
        (function () {
            function closePortalPill() {
                const group = document.getElementById('breadcrumb-portal-group');
                const trigger = document.getElementById('portal-pill-trigger');
                const popPill = document.getElementById('portal-back-pill');
                if (group) group.classList.remove('is-open');
                if (trigger) trigger.setAttribute('aria-expanded', 'false');
                if (popPill) popPill.hidden = true;
            }

            function closeNavDropdown() {
                const menu = document.getElementById('nav-dropdown-menu');
                const btn = document.getElementById('btn-hamburger-toggle');
                if (menu) menu.hidden = true;
                if (btn) btn.setAttribute('aria-expanded', 'false');
            }

            window.togglePortalPill = function (event) {
                event.stopPropagation();
                const group = document.getElementById('breadcrumb-portal-group');
                const trigger = document.getElementById('portal-pill-trigger');
                const popPill = document.getElementById('portal-back-pill');
                if (!group || !trigger || !popPill) return;

                const willOpen = popPill.hidden;
                closeNavDropdown();

                if (willOpen) {
                    popPill.hidden = false;
                    group.classList.add('is-open');
                    trigger.setAttribute('aria-expanded', 'true');
                } else {
                    closePortalPill();
                }
            };

            window.toggleNavDropdown = function (event) {
                event.stopPropagation();
                const menu = document.getElementById('nav-dropdown-menu');
                const btn = document.getElementById('btn-hamburger-toggle');
                if (!menu || !btn) return;

                const willOpen = menu.hidden;
                closePortalPill();

                if (willOpen) {
                    menu.hidden = false;
                    btn.setAttribute('aria-expanded', 'true');
                } else {
                    closeNavDropdown();
                }
            };

            document.addEventListener('click', function (e) {
                const group = document.getElementById('breadcrumb-portal-group');
                if (group && !group.contains(e.target)) {
                    closePortalPill();
                }
                const navContainer = document.querySelector('.nav-hamburger-container');
                if (navContainer && !navContainer.contains(e.target)) {
                    closeNavDropdown();
                }
            });

            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') {
                    closePortalPill();
                    closeNavDropdown();
                }
            });
        })();
        </script>
    </div>

    <div class="container <?= in_array($active_key, ['new_order', 'orders', 'warehouse', 'leads', 'import_warehouse', 'calendar', 'inbound', 'trends']) ? 'order-view' : '' ?>" role="main">
        <?= $page_content ?>
    </div>
    <?php if ($active_key !== 'calendar'): ?>
    <footer class="footer" role="contentinfo">
        <p style="text-align: center;" ><a href="#">&copy; <?= date('M Y') ?> System</a> | Managed Inventory & Order Fulfillments</p>
    </footer>
    <?php endif; ?>
    <!-- Load view-specific JavaScript -->
    <?php if (in_array($active_key, ['new_order', 'warehouse', 'import_warehouse'])): ?>
        <script src="assets/js/inventory_data.js?v=<?= filemtime('assets/js/inventory_data.js') ?>" defer></script>
        <script src="assets/js/vocabulary.js?v=<?= filemtime('assets/js/vocabulary.js') ?>" defer></script>
    <?php endif; ?>
    <?php if ($active_key === 'new_order'): ?>
        <script src="assets/js/new_order.js?v=<?= filemtime('assets/js/new_order.js') ?>" defer></script>
        <script src="assets/js/import_work_order.js?v=<?= filemtime('assets/js/import_work_order.js') ?>" defer></script>
    <?php elseif ($active_key === 'warehouse'): ?>
        <script src="assets/js/camera_uploader.js?v=<?= filemtime('assets/js/camera_uploader.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_gate.js?v=<?= filemtime('assets/js/warehouse/warehouse_gate.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_form.js?v=<?= filemtime('assets/js/warehouse/warehouse_form.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_spreadsheet.js?v=<?= filemtime('assets/js/warehouse/warehouse_spreadsheet.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_bulk.js?v=<?= filemtime('assets/js/warehouse/warehouse_bulk.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_modals.js?v=<?= filemtime('assets/js/warehouse/warehouse_modals.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_inventory.js?v=<?= filemtime('assets/js/warehouse/warehouse_inventory.js') ?>" defer></script>
        <script src="assets/js/warehouse/warehouse_smart_finder.js?v=<?= filemtime('assets/js/warehouse/warehouse_smart_finder.js') ?>" defer></script>
        <script src="assets/js/warehouse.js?v=<?= filemtime('assets/js/warehouse.js') ?>" defer></script>
    <?php elseif ($active_key === 'import_warehouse'): ?>
        <script src="assets/js/import_warehouse.js?v=<?= filemtime('assets/js/import_warehouse.js') ?>" defer></script>
    <?php elseif ($active_key === 'default' || $active_key === 'register'): ?>
        <script src="assets/js/customer_registry.js?v=<?= filemtime('assets/js/customer_registry.js') ?>" defer></script>
        <script src="assets/js/pipeline.js?v=<?= filemtime('assets/js/pipeline.js') ?>" defer></script>
    <?php elseif ($active_key === 'leads' && file_exists('assets/js/leads.js')): ?>
        <script src="assets/js/leads.js?v=<?= filemtime('assets/js/leads.js') ?>" defer></script>
    <?php elseif ($active_key === 'orders'): ?>
        <script src="assets/js/chart.min.js?v=<?= file_exists('assets/js/chart.min.js') ? filemtime('assets/js/chart.min.js') : '1' ?>" defer></script>
        <script src="assets/js/orders.js?v=<?= filemtime('assets/js/orders.js') ?>" defer></script>
        <script src="assets/js/weekly_orders.js?v=<?= file_exists('assets/js/weekly_orders.js') ? filemtime('assets/js/weekly_orders.js') : '1' ?>" defer></script>
    <?php elseif ($active_key === 'inbound'): ?>
        <script src="assets/js/inbound.js?v=<?= filemtime('assets/js/inbound.js') ?>" defer></script>
    <?php elseif ($active_key === 'trends'): ?>
        <script src="assets/js/chart.min.js?v=<?= file_exists('assets/js/chart.min.js') ? filemtime('assets/js/chart.min.js') : '1' ?>" defer></script>
        <script src="assets/js/trends/trends_nav.js?v=<?= filemtime('assets/js/trends/trends_nav.js') ?>" defer></script>
        <script src="assets/js/trends/trends_charts.js?v=<?= filemtime('assets/js/trends/trends_charts.js') ?>" defer></script>
        <script src="assets/js/trends/trends_widgets.js?v=<?= filemtime('assets/js/trends/trends_widgets.js') ?>" defer></script>
        <script src="assets/js/trends/trends_modals.js?v=<?= filemtime('assets/js/trends/trends_modals.js') ?>" defer></script>
        <script src="assets/js/trends.js?v=<?= filemtime('assets/js/trends.js') ?>" defer></script>
    <?php elseif ($active_key === 'settings'): ?>
        <script src="assets/js/settings.js?v=<?= filemtime('assets/js/settings.js') ?>" defer></script>
    <?php endif; ?>
    <!-- Global Dialog Engine -->
    <script src="assets/js/dialogEngine.js?v=<?= filemtime('assets/js/dialogEngine.js') ?>"></script>
    <!-- Global Notifications Engine -->
    <script src="assets/js/notifications.js?v=<?= filemtime('assets/js/notifications.js') ?>"></script>
</body>

</html>