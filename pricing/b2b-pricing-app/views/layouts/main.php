<?php
declare(strict_types=1);

/**
 * Shared compact desktop layout.
 * Expected variables:
 *   $pageTitle (string)
 *   $activeNav ('grid' | 'settings' | 'research')
 *   $content (string)
 *   $pageScripts (array<int, string>, optional)
 */
$pageTitle = $pageTitle ?? 'B2B Pricing Engine';
$activeNav = $activeNav ?? 'settings';
$pageScripts = $pageScripts ?? [];
$cssPath = __DIR__ . '/../../public/assets/css/app.css';
$cssVer = is_file($cssPath) ? filemtime($cssPath) : time();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= htmlspecialchars($pageTitle) ?> | B2B Pricing Engine</title>
    <link rel="stylesheet" href="assets/css/app.css?v=<?= $cssVer ?>">
</head>
<body>
    <header class="topbar">
        <div class="topbar-left">
            <div class="brand">
                <span class="brand-mark">$</span>
                <span class="brand-name">B2B Pricing Engine</span>
                <span class="brand-tag">Standalone v1</span>
            </div>
            <nav class="topnav" aria-label="Primary Navigation">
                <a href="index.php" class="nav-link <?= $activeNav === 'grid' ? 'active' : '' ?>">
                    Pricing Grid
                </a>
                <a href="settings.php" class="nav-link <?= $activeNav === 'settings' ? 'active' : '' ?>">
                    Settings &amp; Sandbox
                </a>
                <a href="research.php" class="nav-link <?= $activeNav === 'research' ? 'active' : '' ?>">
                    Saved Research
                </a>
            </nav>
        </div>
        <div class="topbar-right">
            <span class="db-pill" id="db-status-pill" title="SQLite WAL auto-initialized">SQLite WAL Ready</span>
        </div>
    </header>

    <main class="page-shell">
        <?= $content ?>
    </main>

    <div id="toast-container" class="toast-container" aria-live="polite"></div>

    <script src="assets/js/api-client.js?v=<?= is_file(__DIR__ . '/../../public/assets/js/api-client.js') ? filemtime(__DIR__ . '/../../public/assets/js/api-client.js') : time() ?>"></script>
    <?php foreach ($pageScripts as $script): ?>
        <?php
        $fullScriptPath = __DIR__ . '/../../public/' . $script;
        $ver = is_file($fullScriptPath) ? filemtime($fullScriptPath) : time();
        ?>
        <script src="<?= htmlspecialchars($script) ?>?v=<?= $ver ?>"></script>
    <?php endforeach; ?>
</body>
</html>
