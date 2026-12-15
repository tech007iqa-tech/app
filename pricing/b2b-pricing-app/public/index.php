<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Database/Connection.php';
require_once __DIR__ . '/../src/Repositories/PricingRuleRepository.php';

use PricingApp\Repositories\PricingRuleRepository;

// Ensure pricing.db is initialized on first visit even if user lands directly on index.php
$repo = new PricingRuleRepository();
$activeRules = $repo->getAllRules();
$strThreshold = isset($activeRules['str_slow_mover_threshold'])
    ? (float)$activeRules['str_slow_mover_threshold']['value']
    : 15.0;

$pageTitle = 'Pricing Grid';
$activeNav = 'grid';
$pageScripts = [
    'assets/js/clipboard.js',
    'assets/js/quote-grid.js',
];

ob_start();
?>
<div class="grid-workspace">
    <?php require __DIR__ . '/../views/partials/summary-bar.php'; ?>
    <?php require __DIR__ . '/../views/partials/paste-bar.php'; ?>
    <?php require __DIR__ . '/../views/partials/quote-grid.php'; ?>
</div>

<script>
    window.__PRICING_GRID_CONFIG__ = {
        strSlowMoverThreshold: <?= json_encode($strThreshold) ?>
    };
</script>
<?php
$content = ob_get_clean();
require __DIR__ . '/../views/layouts/main.php';
