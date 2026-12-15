<?php
declare(strict_types=1);
?>
<section class="panel summary-bar" aria-label="Order Quote Summary">
    <div class="summary-metrics">
        <div class="summary-metric">
            <span class="summary-label">Total Units</span>
            <span class="summary-val mono" id="sum-total-units">0</span>
        </div>

        <div class="summary-divider" aria-hidden="true"></div>

        <div class="summary-metric">
            <span class="summary-label">Active Volume Tier</span>
            <span class="tier-badge tier-1" id="sum-tier-badge">&lt; 100 Units (Standard)</span>
        </div>

        <div class="summary-divider" aria-hidden="true"></div>

        <div class="summary-metric summary-metric-total">
            <span class="summary-label">Suggested Order Total</span>
            <span class="summary-val summary-grand mono" id="sum-grand-total">$0.00</span>
        </div>
    </div>

    <div class="summary-actions">
        <button type="button" id="btn-copy-tsv" class="btn btn-primary" title="Copy tab-separated rows for Excel or Google Sheets">
            Copy for Excel / Sheets
        </button>
        <button type="button" id="btn-copy-text" class="btn btn-ghost" title="Copy clean summary for Email or WhatsApp">
            Copy Quote Text
        </button>
        <button type="button" id="btn-export-csv" class="btn btn-ghost" title="Download Excel-ready UTF-8 CSV">
            Export CSV
        </button>
    </div>
</section>

<div id="grid-upsell-banner" class="grid-upsell-banner hidden" role="status"></div>
