<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Database/Connection.php';
require_once __DIR__ . '/../src/Repositories/MarketResearchRepository.php';

use PricingApp\Repositories\MarketResearchRepository;

$repo = new MarketResearchRepository();
$initialModels = $repo->getAll();

$pageTitle = 'Saved Market Research';
$activeNav = 'research';
$pageScripts = ['assets/js/research.js'];

ob_start();
?>
<div class="research-workspace">
    <section class="panel">
        <div class="panel-header">
            <div>
                <h1>Saved Market Research Baselines</h1>
                <p class="subtitle">Stored locally in SQLite (<span class="mono">market_research</span>). Click <strong>+ Grid</strong> to drop any baseline straight into the Pricing Grid, or type its name for autocomplete.</p>
            </div>
            <div class="header-actions">
                <input
                    type="search"
                    id="research-search"
                    class="research-search-input"
                    placeholder="Filter by model, make, CPU..."
                    autocomplete="off"
                >
                <button type="button" id="btn-add-baseline" class="btn btn-primary">+ Add Manual Baseline</button>
            </div>
        </div>

        <div class="table-wrap">
            <table class="data-table research-table" id="research-table">
                <thead>
                    <tr>
                        <th>Search Query / Model</th>
                        <th style="width: 82px;">Make</th>
                        <th style="width: 96px;">Type</th>
                        <th style="width: 78px;">Screen</th>
                        <th class="col-right" style="width: 96px;">Avg Sold $</th>
                        <th class="col-right" style="width: 108px;">Sold / Active</th>
                        <th class="col-right" style="width: 74px;">STR %</th>
                        <th class="col-center" style="width: 86px;">Baseline</th>
                        <th style="width: 126px;">Updated</th>
                        <th class="col-center" style="width: 158px;">Actions</th>
                    </tr>
                </thead>
                <tbody id="research-tbody">
                    <tr>
                        <td colspan="10" class="muted-cell">Loading saved research...</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</div>

<!-- Add / Edit Baseline Modal -->
<div id="baseline-modal-backdrop" class="modal-backdrop hidden" aria-hidden="true"></div>
<div id="baseline-modal" class="modal-card hidden" role="dialog" aria-modal="true" aria-labelledby="baseline-modal-title">
    <div class="modal-header">
        <h2 id="baseline-modal-title">Add Manual Baseline</h2>
        <button type="button" id="btn-close-modal" class="btn btn-xs btn-ghost">✕ Close</button>
    </div>

    <form id="baseline-form" class="modal-body" autocomplete="off">
        <input type="hidden" id="bm-id" value="">

        <label class="field">
            <span>Search Query (Unique Key) *</span>
            <input type="text" id="bm-query" required placeholder="e.g. Dell Latitude 5420 i5 11th">
        </label>

        <div class="form-grid-2">
            <label class="field">
                <span>Model Display Name</span>
                <input type="text" id="bm-model" placeholder="Defaults to search query">
            </label>
            <label class="field">
                <span>CPU Gen (optional)</span>
                <input type="text" id="bm-cpu" placeholder="e.g. i5 11th">
            </label>
        </div>

        <div class="form-grid-3">
            <label class="field">
                <span>Device Type</span>
                <select id="bm-type">
                    <option value="Laptop">Laptop</option>
                    <option value="Chromebook">Chromebook</option>
                    <option value="Toughbook">Toughbook</option>
                </select>
            </label>
            <label class="field">
                <span>Make</span>
                <select id="bm-make">
                    <option value="Dell">Dell</option>
                    <option value="HP">HP</option>
                    <option value="Lenovo">Lenovo</option>
                    <option value="Apple">Apple</option>
                    <option value="Other">Other</option>
                </select>
            </label>
            <label class="field">
                <span>Screen Tier</span>
                <select id="bm-screen">
                    <option value="Small">Small (11"–13")</option>
                    <option value="Medium" selected>Medium (14"–15")</option>
                    <option value="Large">Large (16"+)</option>
                </select>
            </label>
        </div>

        <div class="form-grid-3">
            <label class="field">
                <span>Avg Sold Price ($) *</span>
                <input type="number" id="bm-avg-sold" step="0.01" min="0" required class="mono" placeholder="185.50">
            </label>
            <label class="field">
                <span>Total Sold</span>
                <input type="number" id="bm-total-sold" step="1" min="0" value="0" class="mono">
            </label>
            <label class="field">
                <span>Avg Active Price ($)</span>
                <input type="number" id="bm-avg-active" step="0.01" min="0" value="0" class="mono">
            </label>
        </div>

        <div class="form-grid-2">
            <label class="field">
                <span>Total Active</span>
                <input type="number" id="bm-total-active" step="1" min="0" value="0" class="mono">
            </label>
            <label class="field">
                <span>Sell-Through Rate (%) — auto if blank</span>
                <input type="number" id="bm-str" step="0.1" min="0" max="100" class="mono" placeholder="Auto-calculated">
            </label>
        </div>

        <label class="check-chip check-chip-warn" style="width: fit-content;">
            <input type="checkbox" id="bm-barebones">
            <span>Already Barebones / Untested Baseline</span>
        </label>

        <div class="modal-footer">
            <button type="button" id="btn-cancel-modal" class="btn btn-ghost">Cancel</button>
            <button type="submit" id="btn-save-baseline" class="btn btn-primary">Save Baseline</button>
        </div>
    </form>
</div>

<script>
    window.__INITIAL_MODELS__ = <?= json_encode($initialModels, JSON_UNESCAPED_SLASHES) ?>;
</script>
<?php
$content = ob_get_clean();
require __DIR__ . '/../views/layouts/main.php';
