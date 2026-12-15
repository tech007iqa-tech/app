<?php
declare(strict_types=1);
?>
<section class="panel paste-bar" aria-label="Paste Extension Research Data">
    <div class="paste-bar-row">
        <div class="paste-bar-label">
            <span class="paste-icon" aria-hidden="true">📋</span>
            <span>Paste Research</span>
        </div>

        <input
            type="text"
            id="paste-research-input"
            class="paste-input mono"
            placeholder="Paste Chrome Extension JSON or a Tab-Separated row (Model [TAB] Avg Sold [TAB] Total Sold...) — auto-adds on paste"
            autocomplete="off"
        >

        <label class="paste-save-toggle" title="Save pasted baselines into SQLite market_research for future autocomplete">
            <input type="checkbox" id="paste-save-db" checked>
            <span>Save to DB</span>
        </label>

        <button type="button" id="btn-paste-parse" class="btn btn-primary">Parse &amp; Add</button>
    </div>
</section>
