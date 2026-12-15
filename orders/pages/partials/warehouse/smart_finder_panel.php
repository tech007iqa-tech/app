<?php
/**
 * Warehouse Smart Inventory Finder Panel
 * Full-width, keyboard-first smart spreadsheet panel placed alongside Select Working Zone
 * on /app/orders/index.php?view=warehouse for rapid inventory lookup, filtering, grouping,
 * and inline editing.
 */
?>
<section id="smart-finder-panel" class="gate-card smart-finder-panel" aria-label="Smart Inventory Finder">
    <!-- Panel Header (mirrors Select Working Zone typography & spacing) -->
    <div class="sf-header">
        <div class="sf-header-title-wrap">
            <div class="sf-title-row">
                <h2 class="sf-title">⚡ Smart Inventory Finder</h2>
                <span id="sf-header-pill" class="sf-live-pill" aria-live="polite">Loading stock...</span>
            </div>
            <p class="sf-subtitle">
                Keyboard-first smart spreadsheet + rapid intake &amp; shelf audit across all zones.
                Press <kbd>/</kbd> to search, <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> to navigate,
                <kbd>Enter</kbd> to edit, <kbd>i</kbd> for intake, <kbd>a</kbd> to audit shelf, <kbd>?</kbd> for shortcuts.
            </p>
        </div>

        <div class="sf-header-actions">
            <!-- Combined Warehouse Inventory & Smart Intake CTA -->
            <button type="button" id="sf-btn-inventory" class="sf-btn sf-btn-inventory" title="Open Rapid Inbound Intake &amp; Smart Pricing (Alt+I or i in grid)">
                <span aria-hidden="true">⚡</span>
                <span>Inventory</span>
            </button>

            <!-- Direct Shelf Audit & Sync CTA -->
            <button type="button" id="sf-btn-audit" class="sf-btn sf-btn-audit" title="Open Shelf Audit &amp; Reconciliation Sync for active or any shelf (a in grid)">
                <span aria-hidden="true">🔄</span>
                <span>Audit Shelf</span>
            </button>

            <!-- Group By Selector -->
            <label class="sf-control-label" for="sf-group-select">
                <span class="sf-control-caption">Group</span>
                <select id="sf-group-select" class="sf-select" aria-label="Group rows by">
                    <option value="none">Flat Sheet</option>
                    <option value="zone">By Zone</option>
                    <option value="location_code">By Shelf</option>
                    <option value="brand">By Brand</option>
                    <option value="cpu">By CPU</option>
                    <option value="condition">By Condition</option>
                    <option value="sector">By Sector</option>
                </select>
            </label>

            <!-- Toggle Inline Column Filters -->
            <button type="button" id="sf-btn-col-filters" class="sf-btn" title="Toggle per-column filter row (Alt+F)" aria-pressed="false">
                <span aria-hidden="true">🎛️</span>
                <span>Col Filters</span>
            </button>

            <!-- Density Toggle -->
            <button type="button" id="sf-btn-density" class="sf-btn" title="Toggle Compact / Comfortable row density">
                <span aria-hidden="true">☰</span>
                <span id="sf-density-label">Compact</span>
            </button>

            <!-- Columns Popover -->
            <div class="sf-popover-anchor">
                <button type="button" id="sf-btn-columns" class="sf-btn" aria-expanded="false" aria-controls="sf-columns-popover" title="Show or hide spreadsheet columns">
                    <span aria-hidden="true">🧱</span>
                    <span>Columns</span>
                </button>
                <div id="sf-columns-popover" class="sf-popover" role="dialog" aria-label="Toggle columns" hidden>
                    <div class="sf-popover-header">
                        <strong>Visible Columns</strong>
                        <button type="button" id="sf-btn-columns-reset" class="sf-link-btn">Reset</button>
                    </div>
                    <div id="sf-columns-list" class="sf-columns-list"></div>
                </div>
            </div>

            <!-- Export CSV -->
            <button type="button" id="sf-btn-export" class="sf-btn" title="Export matching or selected rows to Excel CSV (UTF-8 BOM)">
                <span aria-hidden="true">📊</span>
                <span>Export CSV</span>
            </button>

            <!-- Zen / Expand Mode -->
            <button type="button" id="sf-btn-zen" class="sf-btn" title="Expand Smart Finder to full screen (Alt+Z)" aria-pressed="false">
                <span aria-hidden="true">⤢</span>
                <span id="sf-zen-label">Expand</span>
            </button>

            <!-- Keyboard Shortcuts Cheat Sheet -->
            <button type="button" id="sf-btn-help" class="sf-btn sf-btn-icon" title="Keyboard shortcuts &amp; query syntax (?)" aria-label="Keyboard shortcuts and query syntax">
                <strong>?</strong>
            </button>
        </div>
    </div>

    <!-- Omnibox Smart Query Bar -->
    <div class="sf-omnibox-area">
        <div class="sf-omnibox-wrapper" id="sf-omnibox-wrapper">
            <span class="sf-omnibox-icon" aria-hidden="true">⌘</span>
            <input
                type="text"
                id="sf-omnibox"
                class="sf-omnibox-input"
                placeholder="Type to find anything or use smart syntax:  dell i5 gen:8th qty:&gt;10 zone:H -cond:power  ·  /sort qty desc  ·  /group zone"
                autocomplete="off"
                spellcheck="false"
                aria-label="Smart inventory search and command bar"
                aria-autocomplete="list"
                aria-controls="sf-autocomplete"
                aria-expanded="false"
            >
            <button type="button" id="sf-omnibox-clear" class="sf-omnibox-clear" title="Clear query (Esc)" aria-label="Clear search query" hidden>✕</button>
            <span class="sf-omnibox-kbd" aria-hidden="true"><kbd>/</kbd> or <kbd>Ctrl+K</kbd></span>

            <!-- Live Field & Command Autocomplete Dropdown -->
            <div id="sf-autocomplete" class="sf-autocomplete" role="listbox" hidden></div>
        </div>

        <!-- Active Parsed Filter Chips (live visual feedback for typed tokens) -->
        <div id="sf-active-tokens" class="sf-active-tokens" aria-live="polite" hidden></div>

        <!-- Quick Sector & Stock Facet Pills -->
        <div class="sf-facets-bar" role="toolbar" aria-label="Quick inventory filters">
            <div class="sf-facet-group" id="sf-sector-pills" role="group" aria-label="Filter by sector">
                <button type="button" class="sf-pill active" data-sector="ALL">🌐 All Sectors</button>
                <?php foreach ($sectors as $s): ?>
                    <button type="button" class="sf-pill" data-sector="<?= htmlspecialchars($s['name']) ?>">
                        <?= htmlspecialchars($s['icon']) ?> <?= htmlspecialchars($s['name']) ?>
                    </button>
                <?php endforeach; ?>
            </div>

            <div class="sf-facet-divider" aria-hidden="true"></div>

            <div class="sf-facet-group" id="sf-quick-pills" role="group" aria-label="Quick stock filters">
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="in_stock" title="Only items with quantity greater than 0">📦 In Stock (&gt;0)</button>
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="zero_qty" title="Items with 0 quantity">⚠️ Zero Qty</button>
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="high_qty" title="Items with 20 or more units">🔥 High Qty (20+)</button>
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="no_price" title="Items with $0 price">💲 Missing Price</button>
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="grade_a" title="A Grade condition items">⭐ A Grade</button>
                <button type="button" class="sf-pill sf-pill-toggle" data-quick="untested" title="Untested condition items">🧪 Untested</button>
            </div>

            <button type="button" id="sf-btn-reset-all" class="sf-pill sf-pill-reset" hidden title="Reset all active filters and sorts (X in grid)">
                ✕ Reset Filters
            </button>
        </div>
    </div>

    <!-- Contextual Selection Action Bar (shown when >= 1 row selected) -->
    <div id="sf-selection-bar" class="sf-selection-bar" role="region" aria-label="Selected rows actions" hidden>
        <div class="sf-selection-summary" id="sf-selection-summary">0 selected</div>
        <div class="sf-selection-actions">
            <button type="button" id="sf-sel-copy" class="sf-sel-btn" title="Copy selected rows as TSV for Excel / Google Sheets (Ctrl+C)">
                📋 Copy TSV
            </button>
            <button type="button" id="sf-sel-export" class="sf-sel-btn" title="Export selected rows as CSV">
                📊 Export Selected
            </button>
            <button type="button" id="sf-sel-purge" class="sf-sel-btn sf-sel-btn-danger" title="Record selected items as SOLD and remove from shelves">
                💸 Mark Sold &amp; Purge
            </button>
            <button type="button" id="sf-sel-clear" class="sf-sel-btn sf-sel-btn-ghost" title="Clear row selection">
                ✕ Clear Selection
            </button>
        </div>
    </div>

    <!-- Smart Spreadsheet Grid Viewport -->
    <div id="sf-grid-scroll" class="sf-grid-scroll sf-density-compact" tabindex="0" role="grid" aria-label="Warehouse smart inventory spreadsheet">
        <table class="sf-table" id="sf-table">
            <thead id="sf-thead">
                <tr id="sf-header-row" role="row"></tr>
                <tr id="sf-filter-row" class="sf-filter-row" role="row" hidden></tr>
            </thead>
            <tbody id="sf-tbody">
                <tr>
                    <td colspan="18" class="sf-loading-cell">
                        <div class="sf-loading-state">
                            <span class="sf-spinner" aria-hidden="true"></span>
                            <span>Loading live warehouse inventory...</span>
                        </div>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>

    <!-- Load More / Windowed Rendering Footer (shown only when matching rows exceed current render window) -->
    <div id="sf-window-bar" class="sf-window-bar" hidden>
        <span id="sf-window-info"></span>
        <div class="sf-window-actions">
            <button type="button" id="sf-btn-load-more" class="sf-btn sf-btn-sm">Load 150 More</button>
            <button type="button" id="sf-btn-show-all" class="sf-btn sf-btn-sm">Show All Rows</button>
        </div>
    </div>

    <!-- Spreadsheet Live Status Footer Bar -->
    <footer class="sf-status-bar" aria-live="polite">
        <div class="sf-status-left" id="sf-status-context">
            Ready · Press <kbd>/</kbd> to search or <kbd>↓</kbd> to enter grid
        </div>
        <div class="sf-status-right">
            <span class="sf-metric" id="sf-metric-rows">0 rows</span>
            <span class="sf-metric-sep" aria-hidden="true">·</span>
            <span class="sf-metric sf-metric-strong" id="sf-metric-units">0 units</span>
            <span class="sf-metric-sep" aria-hidden="true">·</span>
            <span class="sf-metric sf-metric-value" id="sf-metric-value">$0</span>
            <span class="sf-metric-sep" aria-hidden="true">|</span>
            <button type="button" id="sf-btn-undo" class="sf-status-btn" disabled title="Undo last cell edit (Ctrl+Z)">↶ Undo</button>
            <button type="button" id="sf-btn-redo" class="sf-status-btn" disabled title="Redo cell edit (Ctrl+Shift+Z)">↷ Redo</button>
            <span class="sf-metric-sep" aria-hidden="true">|</span>
            <button type="button" id="sf-btn-refresh" class="sf-status-btn sf-sync-btn" title="Live SSE sync active · Click to force refresh">
                <span id="sf-sync-dot" class="sf-sync-dot"></span>
                <span id="sf-sync-label">Live</span>
            </button>
        </div>
    </footer>
</section>

<!-- Keyboard Shortcuts & Smart Query Syntax Cheat Sheet Modal -->
<div id="sf-help-modal" class="sf-modal-overlay no-print" role="dialog" aria-modal="true" aria-labelledby="sf-help-title" hidden>
    <div class="sf-modal-card">
        <div class="sf-modal-header">
            <div>
                <h3 id="sf-help-title">⌨️ Smart Inventory Finder — Keyboard &amp; Query Reference</h3>
                <p>Keep your hands on the keyboard for maximum speed.</p>
            </div>
            <button type="button" id="sf-help-close" class="sf-btn sf-btn-icon" aria-label="Close shortcuts dialog">✕</button>
        </div>

        <div class="sf-modal-body">
            <div class="sf-help-grid">
                <div class="sf-help-section">
                    <h4>🧭 Navigation &amp; Selection</h4>
                    <dl class="sf-kbd-list">
                        <div><dt><kbd>/</kbd> or <kbd>Ctrl+K</kbd></dt><dd>Focus Smart Omnibox search bar</dd></div>
                        <div><dt><kbd>↓</kbd> from Omnibox</dt><dd>Drop directly into Row 1 of grid</dd></div>
                        <div><dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></dt><dd>Move active cell cursor</dd></div>
                        <div><dt><kbd>Ctrl</kbd> + Arrows</dt><dd>Jump to first/last row or column</dd></div>
                        <div><dt><kbd>Tab</kbd> / <kbd>Shift+Tab</kbd></dt><dd>Step right / left across cells</dd></div>
                        <div><dt><kbd>Space</kbd></dt><dd>Toggle row selection checkbox</dd></div>
                        <div><dt><kbd>Shift</kbd> + <kbd>↑</kbd>/<kbd>↓</kbd></dt><dd>Extend multi-row selection</dd></div>
                        <div><dt><kbd>Ctrl+C</kbd></dt><dd>Copy selected rows (or cell) as TSV for Excel</dd></div>
                    </dl>
                </div>

                <div class="sf-help-section">
                    <h4>⚡ Power Actions &amp; Editing</h4>
                    <dl class="sf-kbd-list">
                        <div><dt><kbd>Enter</kbd> or <kbd>F2</kbd></dt><dd>Edit active cell inline (saves to DB)</dd></div>
                        <div><dt><kbd>Esc</kbd></dt><dd>Cancel edit / clear query / exit Zen</dd></div>
                        <div><dt><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Shift+Z</kbd></dt><dd>Undo / Redo inline spreadsheet edits</dd></div>
                        <div><dt><kbd>i</kbd> / <kbd>Alt+I</kbd></dt><dd>Open Rapid Inbound Intake &amp; Smart Pricing</dd></div>
                        <div><dt><kbd>n</kbd></dt><dd>Clone active row into Rapid Inbound Intake</dd></div>
                        <div><dt><kbd>a</kbd></dt><dd>Open Shelf Audit &amp; Sync for active row's shelf</dd></div>
                        <div><dt><kbd>g</kbd> / <kbd>Shift+G</kbd></dt><dd>Go to active row's Shelf / Working Zone</dd></div>
                        <div><dt><kbd>f</kbd> / <kbd>-</kbd></dt><dd>Filter IN / Filter OUT active cell value</dd></div>
                        <div><dt><kbd>s</kbd></dt><dd>Sort by active column (asc → desc → off)</dd></div>
                        <div><dt><kbd>Alt+F</kbd> / <kbd>Alt+Z</kbd></dt><dd>Toggle Column Filters / Zen Fullscreen</dd></div>
                    </dl>
                </div>

                <div class="sf-help-section sf-help-wide">
                    <h4>🔎 Smart Query Syntax (Omnibox)</h4>
                    <div class="sf-syntax-examples">
                        <div><code>dell i5 8th</code> <span>Multi-word fuzzy match across all fields</span></div>
                        <div><code>zone:H</code> or <code>loc:A1</code> <span>Filter by Working Zone or Shelf code</span></div>
                        <div><code>brand:lenovo cpu:i5|i7</code> <span>Exact/contains with OR via <code>|</code> or <code>OR</code></span></div>
                        <div><code>qty:&gt;=20 price:20..80</code> <span>Numeric comparisons (<code>&gt;</code> <code>&gt;=</code> <code>&lt;</code> <code>&lt;=</code> <code>=</code> <code>..</code>)</span></div>
                        <div><code>-cond:"no power" -brand:apple</code> <span>Exclude matching values with <code>-</code> or <code>!</code></span></div>
                        <div><code>/intake</code> · <code>/audit H-1</code> · <code>/sort qty desc</code> · <code>/group zone</code> · <code>/export</code> <span>Instant slash commands</span></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
