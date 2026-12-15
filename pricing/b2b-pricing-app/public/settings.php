<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Database/Connection.php';
require_once __DIR__ . '/../src/Repositories/PricingRuleRepository.php';

use PricingApp\Repositories\PricingRuleRepository;

// Touch DB immediately so pricing.db auto-creates & seeds on first visit
$repo = new PricingRuleRepository();
$initialRules = $repo->getAllRulesList();

$pageTitle = 'Settings & Live Formula Sandbox';
$activeNav = 'settings';
$pageScripts = ['assets/js/settings.js'];

ob_start();
?>
<div class="settings-workspace">
    <!-- LEFT COLUMN: Editable Pricing Rules Table -->
    <section class="panel rules-panel">
        <div class="panel-header">
            <div>
                <h1>Pricing Rules &amp; Formula Settings</h1>
                <p class="subtitle">Edit any multiplier, deduction, threshold, or floor. Changes preview immediately in the Sandbox on the right; click <strong>Save Changes</strong> to persist to SQLite.</p>
            </div>
            <div class="header-actions">
                <span id="dirty-indicator" class="status-badge badge-unsaved hidden">Unsaved edits</span>
                <button type="button" id="btn-reset-defaults" class="btn btn-ghost">Reset Defaults</button>
                <button type="button" id="btn-save-rules" class="btn btn-primary" disabled>Save Changes</button>
            </div>
        </div>

        <div class="table-wrap">
            <table class="data-table rules-table" id="rules-table">
                <thead>
                    <tr>
                        <th style="width: 44px;" class="col-center">On</th>
                        <th style="width: 220px;">Rule</th>
                        <th style="width: 92px;">Type</th>
                        <th style="width: 118px;" class="col-right">Value</th>
                        <th>Description</th>
                    </tr>
                </thead>
                <tbody id="rules-tbody">
                    <tr>
                        <td colspan="5" class="muted-cell">Loading pricing rules...</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>

    <!-- RIGHT COLUMN: Sticky Live Formula Sandbox -->
    <aside class="panel sandbox-panel">
        <div class="panel-header sandbox-header">
            <div>
                <h2>Live Formula Sandbox</h2>
                <p class="subtitle">Test real-world laptops against your current (even unsaved) rules.</p>
            </div>
            <button type="button" id="btn-sandbox-reset" class="btn btn-xs btn-ghost">Reset Test</button>
        </div>

        <!-- Sandbox Result KPI Banner -->
        <div class="sandbox-kpi-bar">
            <div class="kpi-box kpi-primary">
                <span class="kpi-label">Suggested Unit Price</span>
                <span class="kpi-value mono" id="sb-unit-price">$0.00</span>
                <span class="kpi-sub" id="sb-floor-note"></span>
            </div>
            <div class="kpi-box">
                <span class="kpi-label">Line Total</span>
                <span class="kpi-value mono" id="sb-line-total">$0.00</span>
                <span class="kpi-sub" id="sb-tier-label">Standard Tier</span>
            </div>
        </div>

        <div id="sb-upsell-banner" class="upsell-strip hidden"></div>

        <!-- Sandbox Inputs Form -->
        <form id="sandbox-form" class="sandbox-form" autocomplete="off">
            <div class="form-grid-3">
                <label class="field">
                    <span>Retail Avg Sold ($)</span>
                    <input type="number" id="sb-retail" step="0.01" min="0" value="200.00" class="mono">
                </label>
                <label class="field">
                    <span>Order Qty</span>
                    <input type="number" id="sb-qty" step="1" min="1" value="10" class="mono">
                </label>
                <label class="field">
                    <span>STR % (optional)</span>
                    <input type="number" id="sb-str" step="0.1" min="0" max="100" placeholder="e.g. 45" class="mono">
                </label>
            </div>

            <div class="form-grid-2">
                <label class="field">
                    <span>Device Type</span>
                    <select id="sb-device-type">
                        <option value="Laptop" selected>Laptop</option>
                        <option value="Chromebook">Chromebook</option>
                        <option value="Toughbook">Toughbook</option>
                    </select>
                </label>
                <label class="field">
                    <span>Screen Tier</span>
                    <select id="sb-screen-tier">
                        <option value="Small">Small (11"–13")</option>
                        <option value="Medium" selected>Medium (14"–15")</option>
                        <option value="Large">Large (16"+)</option>
                    </select>
                </label>
            </div>

            <div class="toggle-group-label">Condition &amp; Hardware</div>
            <div class="checkbox-grid">
                <label class="check-chip">
                    <input type="checkbox" id="sb-untested" checked>
                    <span>Untested</span>
                </label>
                <label class="check-chip">
                    <input type="checkbox" id="sb-no-ram" checked>
                    <span>No RAM</span>
                </label>
                <label class="check-chip">
                    <input type="checkbox" id="sb-no-ssd" checked>
                    <span>No SSD</span>
                </label>
                <label class="check-chip">
                    <input type="checkbox" id="sb-gpu">
                    <span>Dedicated GPU</span>
                </label>
                <label class="check-chip check-chip-warn">
                    <input type="checkbox" id="sb-barebones">
                    <span>Already Barebones</span>
                </label>
            </div>

            <div class="toggle-group-label">Bonus Features</div>
            <div class="checkbox-grid">
                <label class="check-chip">
                    <input type="checkbox" id="sb-touch">
                    <span>Touchscreen</span>
                </label>
                <label class="check-chip">
                    <input type="checkbox" id="sb-2in1">
                    <span>2-in-1 / x360</span>
                </label>
                <label class="check-chip">
                    <input type="checkbox" id="sb-rgb">
                    <span>Premium</span>
                </label>
            </div>
        </form>

        <!-- Step-by-step Math Trace -->
        <div class="trace-section">
            <div class="trace-header">Step-by-Step Math Trace</div>
            <table class="data-table trace-table">
                <thead>
                    <tr>
                        <th>Step</th>
                        <th class="col-right">Effect</th>
                        <th class="col-right">Running $</th>
                    </tr>
                </thead>
                <tbody id="sb-trace-tbody">
                    <tr>
                        <td colspan="3" class="muted-cell">Calculating...</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </aside>
</div>

<script>
    window.__INITIAL_RULES__ = <?= json_encode($initialRules, JSON_UNESCAPED_SLASHES) ?>;
</script>
<?php
$content = ob_get_clean();
require __DIR__ . '/../views/layouts/main.php';
