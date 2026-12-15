<?php
declare(strict_types=1);
?>
<section class="panel grid-panel">
    <div class="grid-toolbar">
        <div class="grid-toolbar-left">
            <h1>Suggested Price Spreadsheet</h1>
            <span class="toolbar-hint">Keyboard: <kbd>Tab</kbd> across cells &bull; <kbd>Enter</kbd> on Qty (or <kbd>Alt+N</kbd>) adds a row &bull; Click <kbd>?</kbd> for step-by-step math</span>
        </div>
        <div class="grid-toolbar-right">
            <button type="button" id="btn-add-row" class="btn btn-primary">+ Add Row</button>
            <button type="button" id="btn-clear-grid" class="btn btn-ghost">Clear Grid</button>
        </div>
    </div>

    <div class="table-wrap grid-table-wrap">
        <table class="data-table grid-table" id="quote-grid-table">
            <thead>
                <tr>
                    <th class="col-center" style="width: 30px;">#</th>
                    <th class="col-right" style="width: 68px;">Qty</th>
                    <th class="col-right" style="width: 106px;">Suggested Unit</th>
                    <th style="min-width: 210px;">Model / Query</th>
                    <th class="col-right" style="width: 88px;">Retail $</th>
                    <th class="col-right" style="width: 68px;" title="Sell-Through Rate % (optional; triggers slow-mover discount below threshold)">STR %</th>
                    <th style="width: 108px;">Type</th>
                    <th style="width: 96px;">Screen</th>
                    <th class="col-center" style="width: 64px;" title="Check if Retail $ is already from a barebones/untested query (bypasses Untested, No RAM, No SSD deductions)">Bareb.</th>
                    <th class="col-center" style="width: 58px;" title="Untested unit (verified good screen)">Untest</th>
                    <th class="col-center" style="width: 58px;" title="Missing RAM">No RAM</th>
                    <th class="col-center" style="width: 56px;" title="Missing SSD / Storage">No SSD</th>
                    <th class="col-center" style="width: 44px;" title="Dedicated GPU">GPU</th>
                    <th class="col-center" style="width: 136px;" title="Bonus features: Touchscreen, 2-in-1/x360, Premium">Features</th>
                    <th class="col-right" style="width: 108px;">Line Total</th>
                    <th class="col-center" style="width: 92px;">Actions</th>
                </tr>
            </thead>
            <tbody id="quote-grid-tbody"></tbody>
        </table>
    </div>
</section>

<!-- Slide-Over Math Trace Drawer -->
<div id="trace-drawer-backdrop" class="drawer-backdrop hidden" aria-hidden="true"></div>
<aside id="trace-drawer" class="trace-drawer hidden" aria-label="Step-by-Step Math Trace" role="dialog" aria-modal="true">
    <div class="drawer-header">
        <div>
            <h2 id="drawer-model-title">Math Trace</h2>
            <p class="subtitle" id="drawer-subtitle">Step-by-step calculation from active SQLite rules</p>
        </div>
        <button type="button" id="btn-close-drawer" class="btn btn-xs btn-ghost" title="Close (Esc)">✕ Close</button>
    </div>

    <div class="drawer-kpi-row">
        <div class="kpi-box kpi-primary">
            <span class="kpi-label">Suggested Unit Price</span>
            <span class="kpi-value mono" id="drawer-unit-price">$0.00</span>
            <span class="kpi-sub" id="drawer-floor-note"></span>
        </div>
        <div class="kpi-box">
            <span class="kpi-label">Line Total</span>
            <span class="kpi-value mono" id="drawer-line-total">$0.00</span>
            <span class="kpi-sub" id="drawer-qty-note"></span>
        </div>
        <div class="kpi-box kpi-str" id="drawer-str-box">
            <div class="kpi-str-left">
                <span class="kpi-label">Sell-Through Rate</span>
                <span class="kpi-sub" id="drawer-str-note">Not entered</span>
            </div>
            <span class="kpi-value mono" id="drawer-str-value">—</span>
        </div>
    </div>

    <div class="drawer-body">
        <table class="data-table trace-table">
            <thead>
                <tr>
                    <th>Step</th>
                    <th class="col-right">Effect</th>
                    <th class="col-right">Running $</th>
                </tr>
            </thead>
            <tbody id="drawer-trace-tbody"></tbody>
        </table>
    </div>

    <div class="drawer-footer">
        <a href="settings.php" class="btn btn-ghost">Tune Rules in Settings →</a>
    </div>
</aside>
