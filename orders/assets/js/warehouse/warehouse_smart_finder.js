/**
 * Warehouse Smart Inventory Finder Engine
 * Keyboard-first, high-speed smart spreadsheet for /app/orders/index.php?view=warehouse.
 * Supports natural query syntax, slash commands, autocomplete, multi-column sorting,
 * live grouping, inline editing with optimistic UI + Undo/Redo, TSV clipboard export,
 * UTF-8 BOM CSV export, and real-time SSE sync.
 */
(function (window, document) {
    'use strict';

    const STORAGE_KEYS = {
        columns: 'wh_sf_visible_cols_v1',
        density: 'wh_sf_density_v1',
        groupBy: 'wh_sf_group_by_v1',
        query: 'wh_sf_last_query_v1'
    };

    const CONDITIONS = ['A Grade', 'B Grade', 'C Grade', 'Used', 'Untested', 'No Power', 'No Post'];

    const COLUMNS = [
        { key: 'zone',          label: 'Zone',      filterKey: 'zone',   sortable: true,  editable: false, sticky: true,  width: 108, defaultVisible: true },
        { key: 'location_code', label: 'Shelf',     filterKey: 'loc',    sortable: true,  editable: true,  apiField: 'location_code', sticky: true, width: 104, defaultVisible: true },
        { key: 'sector',        label: 'Sector',    filterKey: 'sector', sortable: true,  editable: false, width: 98,  defaultVisible: true },
        { key: 'brand',         label: 'Brand',     filterKey: 'brand',  sortable: true,  editable: true,  apiField: 'brand',     width: 112, defaultVisible: true },
        { key: 'model',         label: 'Model',     filterKey: 'model',  sortable: true,  editable: true,  apiField: 'model',     width: 140, defaultVisible: true },
        { key: 'series',        label: 'Series',    filterKey: 'series', sortable: true,  editable: true,  apiField: 'series',    width: 110, defaultVisible: true },
        { key: 'cpu',           label: 'CPU',       filterKey: 'cpu',    sortable: true,  editable: true,  apiField: 'cpu',       width: 88,  defaultVisible: true },
        { key: 'gen',           label: 'Gen',       filterKey: 'gen',    sortable: true,  editable: true,  apiField: 'gen',       width: 86,  defaultVisible: true },
        { key: 'ram',           label: 'RAM',       filterKey: 'ram',    sortable: true,  editable: true,  apiField: 'ram',       width: 78,  defaultVisible: true },
        { key: 'storage',       label: 'Storage',   filterKey: 'storage',sortable: true,  editable: true,  apiField: 'storage',   width: 88,  defaultVisible: true },
        { key: 'battery',       label: 'Battery',   filterKey: 'bat',    sortable: true,  editable: true,  apiField: 'battery',   width: 86,  defaultVisible: false },
        { key: 'condition',     label: 'Condition', filterKey: 'cond',   sortable: true,  editable: true,  apiField: 'condition', type: 'condition', width: 112, defaultVisible: true },
        { key: 'qty',           label: 'Qty',       filterKey: 'qty',    sortable: true,  editable: true,  apiField: 'quantity',  type: 'number',    align: 'right', width: 72, defaultVisible: true },
        { key: 'price',         label: 'Price',     filterKey: 'price',  sortable: true,  editable: true,  apiField: 'price',     type: 'currency',  align: 'right', width: 84, defaultVisible: true },
        { key: 'total',         label: 'Value',     filterKey: 'total',  sortable: true,  editable: false, type: 'currency',      align: 'right',     width: 92, defaultVisible: true },
        { key: 'notes',         label: 'Notes',     filterKey: 'notes',  sortable: true,  editable: true,  apiField: 'notes',     width: 170, defaultVisible: true },
        { key: 'updated_short', label: 'Updated',   sortKey: 'updated_ts', sortable: true, editable: false, width: 92, defaultVisible: false },
        { key: 'actions',       label: 'Actions',   sortable: false,     editable: false, alwaysVisible: true, width: 158, defaultVisible: true }
    ];

    const FIELD_ALIASES = {
        zone: 'zone', z: 'zone',
        loc: 'location_code', shelf: 'location_code', l: 'location_code', location: 'location_code',
        sector: 'sector', sec: 'sector',
        brand: 'brand', b: 'brand', make: 'brand',
        model: 'model', m: 'model',
        series: 'series', s: 'series',
        cpu: 'cpu', c: 'cpu',
        gen: 'gen', g: 'gen',
        ram: 'ram', r: 'ram',
        storage: 'storage', ssd: 'storage', hdd: 'storage', disk: 'storage',
        bat: 'battery', battery: 'battery',
        cond: 'condition', condition: 'condition', grade: 'condition',
        qty: 'qty', q: 'qty', count: 'qty',
        price: 'price', p: 'price', '$': 'price',
        total: 'total', val: 'total', value: 'total',
        notes: 'notes', note: 'notes', n: 'notes'
    };

    const NUMERIC_FIELDS = new Set(['qty', 'price', 'total']);

    const SLASH_COMMANDS = [
        { cmd: '/intake',             desc: 'Open Rapid Inbound Intake & Smart Pricing' },
        { cmd: '/audit ',             desc: 'Open Shelf Audit & Sync (e.g. /audit H-1)' },
        { cmd: '/sort qty desc',      desc: 'Sort by highest quantity first' },
        { cmd: '/sort qty asc',       desc: 'Sort by lowest quantity first' },
        { cmd: '/sort price desc',    desc: 'Sort by highest price first' },
        { cmd: '/sort total desc',    desc: 'Sort by highest total value' },
        { cmd: '/sort loc asc',       desc: 'Sort by shelf code A → Z' },
        { cmd: '/sort brand asc',     desc: 'Sort by brand A → Z' },
        { cmd: '/sort updated desc',  desc: 'Sort by most recently updated' },
        { cmd: '/group zone',         desc: 'Group rows by Working Zone' },
        { cmd: '/group shelf',        desc: 'Group rows by Shelf Location' },
        { cmd: '/group brand',        desc: 'Group rows by Brand' },
        { cmd: '/group cpu',          desc: 'Group rows by CPU' },
        { cmd: '/group condition',    desc: 'Group rows by Condition' },
        { cmd: '/group none',         desc: 'Switch back to flat spreadsheet' },
        { cmd: '/export',             desc: 'Download filtered/selected rows as Excel CSV' },
        { cmd: '/zen',                desc: 'Toggle full-screen Zen workspace' },
        { cmd: '/clear',              desc: 'Reset query, facets, and sorting' },
        { cmd: '/help',               desc: 'Open keyboard shortcuts & query guide' }
    ];

    const FIELD_PREFIX_HINTS = [
        { prefix: 'zone:',   desc: 'Filter by Working Zone (e.g. zone:H)' },
        { prefix: 'loc:',    desc: 'Filter by Shelf code (e.g. loc:A1)' },
        { prefix: 'brand:',  desc: 'Filter by Brand (e.g. brand:dell)' },
        { prefix: 'model:',  desc: 'Filter by Model (e.g. model:5420)' },
        { prefix: 'cpu:',    desc: 'Filter by CPU (e.g. cpu:i5|i7)' },
        { prefix: 'gen:',    desc: 'Filter by CPU Generation (e.g. gen:8th)' },
        { prefix: 'cond:',   desc: 'Filter by Condition (e.g. cond:"A Grade")' },
        { prefix: 'sector:', desc: 'Filter by Sector (e.g. sector:laptops)' },
        { prefix: 'qty:',    desc: 'Filter by Qty (e.g. qty:>10, qty:0, qty:5..20)' },
        { prefix: 'price:',  desc: 'Filter by Price (e.g. price:<100, price:20..80)' },
        { prefix: 'notes:',  desc: 'Search inside item notes' }
    ];

    const state = {
        initialized: false,
        loading: false,
        items: [],
        itemsById: new Map(),
        facets: { zones: {}, locations: {}, sectors: {}, brands: {}, cpus: {}, gens: {}, conditions: {} },
        filtered: [],
        displayOrder: [],
        renderedLimit: 150,
        renderChunk: 150,

        // Filters & View State
        query: '',
        sectorFilter: 'ALL',
        quickFilters: new Set(),
        colFiltersVisible: false,
        colFilters: {},
        sorts: [], // [{ key, dir: 'asc'|'desc' }]
        groupBy: 'none',
        collapsedGroups: new Set(),
        density: 'compact',
        zenMode: false,
        visibleCols: new Set(COLUMNS.filter(c => c.defaultVisible || c.alwaysVisible).map(c => c.key)),

        // Grid Focus, Selection & Editing
        activeRowIdx: -1,
        activeColIdx: 0,
        editingCell: null, // { itemId, colKey, td, originalValue }
        selectedIds: new Set(),
        lastSelectedRowIdx: -1,
        undoStack: [],
        redoStack: [],

        // Autocomplete
        acOpen: false,
        acItems: [],
        acIndex: 0,
        acTokenRange: null,

        // Sync
        lastMtime: 0,
        sse: null,
        searchHighlightTerms: []
    };

    // DOM References
    let els = {};

    /* =========================================================================
       UTILITIES
       ========================================================================= */

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function formatCurrency(num) {
        const n = Number(num) || 0;
        if (Math.abs(n - Math.round(n)) < 0.005) {
            return '$' + Math.round(n).toLocaleString();
        }
        return '$' + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function getCsrfToken() {
        if (window.AppSync && typeof window.AppSync.getCsrfToken === 'function') {
            const t = window.AppSync.getCsrfToken();
            if (t) return t;
        }
        const meta = document.querySelector('meta[name="csrf-token"]');
        if (meta && meta.content) return meta.content;
        const inp = document.querySelector('input[name="csrf_token"]');
        return inp ? inp.value : '';
    }

    function notify(type, message) {
        const eng = window.Notifications || window.IQA_Notify;
        if (eng && typeof eng[type] === 'function') {
            eng[type](message);
        } else if (eng && typeof eng.info === 'function') {
            eng.info(message);
        }
    }

    function getVisibleColumns() {
        return COLUMNS.filter(c => c.alwaysVisible || state.visibleCols.has(c.key));
    }

    function buildSearchBlob(it) {
        return [
            it.zone, it.zone_title, it.zone_description, it.location_code, it.sector, it.brand, it.model,
            it.series, it.cpu, it.gen, it.ram, it.storage, it.battery,
            it.condition, it.notes, it.gaming_category, it.type, it.voltage
        ].join(' ').toLowerCase();
    }

    function highlightText(rawText, terms) {
        const safe = escapeHtml(rawText);
        if (!terms || terms.length === 0 || !rawText) return safe;
        const validTerms = terms.filter(t => t && t.length >= 2);
        if (validTerms.length === 0) return safe;
        const pattern = new RegExp('(' + validTerms.map(escapeRegex).join('|') + ')', 'gi');
        return safe.replace(pattern, '<mark class="sf-hl">$1</mark>');
    }

    function conditionBadgeClass(cond) {
        const slug = (cond || 'untested').toLowerCase().trim().replace(/\s+/g, '-');
        return 'sf-cond-' + slug;
    }

    function sectorIcon(sector) {
        switch ((sector || '').toLowerCase()) {
            case 'laptops': return '💻';
            case 'desktops': return '🖥️';
            case 'gaming': return '🎮';
            case 'electronics': return '🔌';
            default: return '📦';
        }
    }

    function buildShelfUrl(item) {
        const params = new URLSearchParams({
            view: 'warehouse',
            sector: item.sector || 'Laptops',
            loc: item.location_code || ''
        });
        if (item.zone) params.set('zone', item.zone);
        return 'index.php?' + params.toString();
    }

    function buildZoneUrl(zoneName, sector) {
        const params = new URLSearchParams({
            view: 'warehouse',
            sector: sector || 'Master',
            zone: zoneName || 'General'
        });
        return 'index.php?' + params.toString();
    }

    /* =========================================================================
       SMART QUERY PARSER (AND / OR / NOT / field:value / numeric operators)
       ========================================================================= */

    function tokenizeQuery(raw) {
        const tokens = [];
        const re = /(-|!)?(?:([a-zA-Z$]+):)?(?:"([^"]*)"|'([^']*)'|(\S+))/g;
        let m;
        while ((m = re.exec(raw)) !== null) {
            const negated = Boolean(m[1]);
            const rawField = m[2] ? m[2].toLowerCase() : null;
            const value = (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : m[5])) || '';
            if (!negated && !rawField && value === 'OR') {
                tokens.push({ type: 'OR', raw: m[0] });
                continue;
            }
            const field = rawField ? (FIELD_ALIASES[rawField] || null) : null;
            if (rawField && !field) {
                // Unknown prefix — treat entire token as free text
                tokens.push({ type: 'TERM', negated, field: null, value: rawField + ':' + value, raw: m[0] });
            } else {
                tokens.push({ type: 'TERM', negated, field, rawField, value, raw: m[0] });
            }
        }
        return tokens;
    }

    function matchNumericExpr(numVal, expr) {
        const clean = expr.replace(/[$,]/g, '').trim();
        if (!clean) return true;

        // Support OR via pipe: qty:0|10..20
        if (clean.includes('|')) {
            return clean.split('|').some(part => matchNumericExpr(numVal, part));
        }

        // Range: min..max
        const rangeMatch = clean.match(/^(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)$/);
        if (rangeMatch) {
            const lo = parseFloat(rangeMatch[1]);
            const hi = parseFloat(rangeMatch[2]);
            return numVal >= Math.min(lo, hi) && numVal <= Math.max(lo, hi);
        }

        const opMatch = clean.match(/^(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)$/);
        if (!opMatch) return true;
        const op = opMatch[1] || '=';
        const target = parseFloat(opMatch[2]);
        switch (op) {
            case '>':  return numVal > target;
            case '>=': return numVal >= target;
            case '<':  return numVal < target;
            case '<=': return numVal <= target;
            case '=':  return Math.abs(numVal - target) < 0.005;
            default:   return true;
        }
    }

    function matchTerm(item, term) {
        let matched = false;
        const val = (term.value || '').trim();
        if (!val) return true;

        if (!term.field) {
            // Free text across search blob (supports pipe OR inside token)
            const parts = val.toLowerCase().split('|').filter(Boolean);
            matched = parts.some(p => item._blob.includes(p));
        } else if (NUMERIC_FIELDS.has(term.field)) {
            const num = Number(item[term.field]) || 0;
            matched = matchNumericExpr(num, val);
        } else if (term.field === 'zone') {
            const zCode = String(item.zone || '').toLowerCase();
            const zTitle = String(item.zone_title || '').toLowerCase();
            const zDesc = String(item.zone_description || '').toLowerCase();
            const parts = val.toLowerCase().split('|').filter(Boolean);
            matched = parts.some(p => {
                if (p.startsWith('=')) {
                    const exact = p.slice(1);
                    return zCode === exact || zTitle === exact;
                }
                return zCode.includes(p) || zTitle.includes(p) || zDesc.includes(p);
            });
        } else {
            const itemVal = String(item[term.field] || '').toLowerCase();
            const parts = val.toLowerCase().split('|').filter(Boolean);
            matched = parts.some(p => {
                if (p.startsWith('=')) return itemVal === p.slice(1);
                return itemVal.includes(p);
            });
        }

        return term.negated ? !matched : matched;
    }

    function compileQuery(raw) {
        const trimmed = (raw || '').trim();
        if (!trimmed || trimmed.startsWith('/')) {
            return { groups: [], chips: [], highlightTerms: [] };
        }

        const tokens = tokenizeQuery(trimmed);
        const groups = [[]]; // Array of AND-groups joined by OR
        const chips = [];
        const highlightTerms = [];

        tokens.forEach((tok, idx) => {
            if (tok.type === 'OR') {
                if (groups[groups.length - 1].length > 0) {
                    groups.push([]);
                }
                return;
            }
            groups[groups.length - 1].push(tok);
            chips.push({
                index: idx,
                raw: tok.raw,
                negated: tok.negated,
                field: tok.rawField || (tok.field ? tok.field : null),
                value: tok.value
            });
            if (!tok.negated && (!tok.field || !NUMERIC_FIELDS.has(tok.field))) {
                tok.value.split('|').forEach(part => {
                    const clean = part.replace(/^=/, '').trim();
                    if (clean.length >= 2) highlightTerms.push(clean);
                });
            }
        });

        return {
            groups: groups.filter(g => g.length > 0),
            chips,
            highlightTerms
        };
    }

    /* =========================================================================
       DATA LOADING & LIVE SSE SYNC
       ========================================================================= */

    async function fetchInventory(silent = false) {
        if (state.loading) return;
        state.loading = true;
        if (!silent && els.syncDot) {
            els.syncDot.classList.add('syncing');
        }

        try {
            const res = await fetch('api/warehouse_smart_finder.php?_t=' + Date.now(), {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (res.status === 401) {
                notify('error', 'Session expired. Please sign in again.');
                return;
            }
            const json = await res.json();
            if (!json || !json.success || !json.data) {
                throw new Error(json?.error || 'Invalid response');
            }

            const payload = json.data;
            state.items = (payload.items || []).map(it => {
                it._blob = buildSearchBlob(it);
                return it;
            });
            state.itemsById = new Map(state.items.map(it => [it.id, it]));
            state.facets = payload.facets || state.facets;
            if (payload.meta && payload.meta.mtime) {
                state.lastMtime = Number(payload.meta.mtime) || state.lastMtime;
            }

            // Drop stale selections
            for (const id of Array.from(state.selectedIds)) {
                if (!state.itemsById.has(id)) state.selectedIds.delete(id);
            }

            applyFilterAndRender({ preserveFocus: silent });

            if (els.headerPill) {
                const m = payload.meta || {};
                els.headerPill.textContent = `${(m.total_rows || state.items.length).toLocaleString()} lines · ${(m.total_units || 0).toLocaleString()} units`;
            }
        } catch (err) {
            console.error('[SmartFinder] Fetch error:', err);
            if (!silent && els.tbody) {
                els.tbody.innerHTML = `<tr><td colspan="18" class="sf-empty-cell">⚠️ Could not load warehouse inventory. <button type="button" class="sf-link-btn" onclick="window.SmartFinder.refresh()">Retry</button></td></tr>`;
            }
        } finally {
            state.loading = false;
            if (els.syncDot) {
                els.syncDot.classList.remove('syncing');
                els.syncDot.classList.add('pulsed');
                setTimeout(() => els.syncDot && els.syncDot.classList.remove('pulsed'), 600);
            }
        }
    }

    function initRealtimeSSE() {
        if (typeof window.EventSource === 'undefined') return;
        if (state.sse) return;

        try {
            const es = new EventSource('api/sync_stream.php');
            state.sse = es;

            es.addEventListener('database-change', (ev) => {
                try {
                    const data = JSON.parse(ev.data || '{}');
                    const mtime = Number(data.mtime) || 0;
                    if (state.lastMtime > 0 && mtime > state.lastMtime) {
                        state.lastMtime = mtime;
                        // Never interrupt an active inline cell edit
                        if (!state.editingCell) {
                            fetchInventory(true);
                        }
                    } else if (state.lastMtime === 0 && mtime > 0) {
                        state.lastMtime = mtime;
                    }
                } catch (_) {}
            });

            const closeSSE = () => {
                if (state.sse) {
                    try { state.sse.close(); } catch (_) {}
                    state.sse = null;
                }
            };
            window.addEventListener('beforeunload', closeSSE);
            window.addEventListener('pagehide', closeSSE);
        } catch (err) {
            console.warn('[SmartFinder] SSE unavailable:', err);
        }
    }

    /* =========================================================================
       FILTERING, SORTING & GROUPING PIPELINE
       ========================================================================= */

    function applyFilterAndRender(options = {}) {
        const compiled = compileQuery(state.query);
        state.searchHighlightTerms = compiled.highlightTerms;

        // Render active token chips
        renderActiveChips(compiled.chips);

        const activeColFilters = Object.entries(state.colFilters).filter(([, v]) => (v || '').trim() !== '');

        const matched = [];
        let sumUnits = 0;
        let sumValue = 0;

        for (let i = 0; i < state.items.length; i++) {
            const it = state.items[i];

            // 1. Sector pill
            if (state.sectorFilter !== 'ALL' && it.sector !== state.sectorFilter) continue;

            // 2. Quick stock/grade pills
            if (state.quickFilters.has('in_stock') && it.qty <= 0) continue;
            if (state.quickFilters.has('zero_qty') && it.qty !== 0) continue;
            if (state.quickFilters.has('high_qty') && it.qty < 20) continue;
            if (state.quickFilters.has('no_price') && it.price > 0) continue;
            if (state.quickFilters.has('grade_a') && it.condition.toLowerCase() !== 'a grade') continue;
            if (state.quickFilters.has('untested') && it.condition.toLowerCase() !== 'untested') continue;

            // 3. Omnibox compiled query (OR of AND-groups)
            if (compiled.groups.length > 0) {
                const ok = compiled.groups.some(andGroup => andGroup.every(term => matchTerm(it, term)));
                if (!ok) continue;
            }

            // 4. Inline per-column filters
            if (activeColFilters.length > 0) {
                let colOk = true;
                for (let j = 0; j < activeColFilters.length; j++) {
                    const [colKey, fVal] = activeColFilters[j];
                    if (NUMERIC_FIELDS.has(colKey)) {
                        if (!matchNumericExpr(Number(it[colKey]) || 0, fVal)) { colOk = false; break; }
                    } else {
                        const cellStr = String(it[colKey] || '').toLowerCase();
                        const needle = fVal.trim().toLowerCase();
                        if (needle.startsWith('-') || needle.startsWith('!')) {
                            if (cellStr.includes(needle.slice(1))) { colOk = false; break; }
                        } else if (!cellStr.includes(needle)) {
                            colOk = false; break;
                        }
                    }
                }
                if (!colOk) continue;
            }

            matched.push(it);
            sumUnits += it.qty;
            sumValue += it.total;
        }

        // 5. Multi-column sort
        if (state.sorts.length > 0) {
            matched.sort((a, b) => {
                for (let s = 0; s < state.sorts.length; s++) {
                    const { key, dir } = state.sorts[s];
                    const colDef = COLUMNS.find(c => c.key === key);
                    const actualKey = (colDef && colDef.sortKey) ? colDef.sortKey : key;
                    const va = a[actualKey];
                    const vb = b[actualKey];
                    let cmp = 0;
                    if (typeof va === 'number' && typeof vb === 'number') {
                        cmp = va - vb;
                    } else {
                        cmp = String(va || '').localeCompare(String(vb || ''), undefined, { numeric: true, sensitivity: 'base' });
                    }
                    if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
                }
                return b.id - a.id;
            });
        }

        state.filtered = matched;
        if (!options.keepWindow) {
            state.renderedLimit = state.renderChunk;
        }

        // Update Reset button visibility
        const hasAnyFilter = Boolean(
            state.query.trim() ||
            state.sectorFilter !== 'ALL' ||
            state.quickFilters.size > 0 ||
            activeColFilters.length > 0 ||
            state.sorts.length > 0
        );
        if (els.btnResetAll) els.btnResetAll.hidden = !hasAnyFilter;

        // Update footer metrics
        if (els.metricRows) {
            els.metricRows.textContent = matched.length === state.items.length
                ? `${matched.length.toLocaleString()} rows`
                : `${matched.length.toLocaleString()} / ${state.items.length.toLocaleString()} rows`;
        }
        if (els.metricUnits) els.metricUnits.textContent = `${sumUnits.toLocaleString()} units`;
        if (els.metricValue) els.metricValue.textContent = formatCurrency(sumValue);

        if (options.rebuildHeader !== false) {
            renderTableHeader();
        } else {
            syncSelectAllCheckbox();
        }
        renderTableBody();
        updateSelectionBar();

        if (!options.preserveFocus) {
            if (state.activeRowIdx >= state.displayOrder.length) {
                state.activeRowIdx = state.displayOrder.length > 0 ? state.displayOrder.length - 1 : -1;
            }
            applyActiveCellHighlight(false);
        } else {
            applyActiveCellHighlight(false);
        }
    }

    function syncSelectAllCheckbox() {
        const selAll = document.getElementById('sf-select-all');
        if (selAll) {
            selAll.checked = state.filtered.length > 0 && state.filtered.every(it => state.selectedIds.has(it.id));
        }
    }

    /* =========================================================================
       RENDERING (HEADER, CHIPS, ROWS, GROUPS)
       ========================================================================= */

    function renderActiveChips(chips) {
        if (!els.activeTokens) return;
        if (!chips || chips.length === 0) {
            els.activeTokens.hidden = true;
            els.activeTokens.innerHTML = '';
            return;
        }
        els.activeTokens.hidden = false;
        els.activeTokens.innerHTML = chips.map(ch => {
            const negBadge = ch.negated ? '<span class="sf-chip-not">NOT</span>' : '';
            const fieldBadge = ch.field ? `<span class="sf-chip-field">${escapeHtml(ch.field)}:</span>` : '';
            return `
                <span class="sf-token-chip ${ch.negated ? 'sf-chip-negated' : ''}">
                    ${negBadge}${fieldBadge}<span class="sf-chip-val">${escapeHtml(ch.value)}</span>
                    <button type="button" class="sf-chip-rm" data-raw="${escapeHtml(ch.raw)}" aria-label="Remove filter ${escapeHtml(ch.raw)}">✕</button>
                </span>
            `;
        }).join('');
    }

    function renderTableHeader() {
        if (!els.headerRow || !els.filterRow) return;
        const cols = getVisibleColumns();

        // Check if all filtered items are selected
        const allSelected = state.filtered.length > 0 && state.filtered.every(it => state.selectedIds.has(it.id));

        let headHtml = `<th class="sf-th sf-col-check sf-sticky-0" role="columnheader">
            <input type="checkbox" id="sf-select-all" ${allSelected ? 'checked' : ''} aria-label="Select all matching rows">
        </th>`;

        let filterHtml = `<th class="sf-th-filter sf-col-check sf-sticky-0"></th>`;

        let stickyLeft = 42;
        cols.forEach((col, colIdx) => {
            const sortIdx = state.sorts.findIndex(s => s.key === col.key);
            const sortObj = sortIdx >= 0 ? state.sorts[sortIdx] : null;
            const sortBadge = sortObj
                ? `<span class="sf-sort-ind">${sortObj.dir === 'asc' ? '▲' : '▼'}${state.sorts.length > 1 ? `<sup>${sortIdx + 1}</sup>` : ''}</span>`
                : (col.sortable ? `<span class="sf-sort-ghost">⇅</span>` : '');

            let stickyStyle = '';
            let stickyClass = '';
            if (col.sticky) {
                stickyClass = ' sf-sticky-col';
                stickyStyle = `left:${stickyLeft}px;`;
                stickyLeft += col.width;
            }
            const alignClass = col.align === 'right' ? ' sf-align-right' : '';
            const sortableClass = col.sortable ? ' sf-sortable' : '';
            const activeSortClass = sortObj ? ' sf-sorted' : '';

            headHtml += `
                <th class="sf-th${stickyClass}${alignClass}${sortableClass}${activeSortClass}"
                    data-col-key="${col.key}" data-col-idx="${colIdx}"
                    style="min-width:${col.width}px; width:${col.width}px; ${stickyStyle}"
                    role="columnheader"
                    title="${col.sortable ? 'Click to sort · Shift+Click for multi-sort' : col.label}">
                    <div class="sf-th-inner">
                        <span>${escapeHtml(col.label)}</span>
                        ${sortBadge}
                    </div>
                </th>
            `;

            if (col.key === 'actions') {
                filterHtml += `<th class="sf-th-filter"></th>`;
            } else {
                const curVal = state.colFilters[col.key] || '';
                const ph = NUMERIC_FIELDS.has(col.key) ? '>0, 5..20' : `Filter ${col.label}...`;
                filterHtml += `
                    <th class="sf-th-filter${stickyClass}" style="min-width:${col.width}px; width:${col.width}px; ${stickyStyle}">
                        <input type="text" class="sf-col-filter-input" data-col-key="${col.key}"
                               value="${escapeHtml(curVal)}" placeholder="${escapeHtml(ph)}"
                               aria-label="Filter by ${escapeHtml(col.label)}" autocomplete="off" spellcheck="false">
                    </th>
                `;
            }
        });

        els.headerRow.innerHTML = headHtml;
        els.filterRow.innerHTML = filterHtml;
        els.filterRow.hidden = !state.colFiltersVisible;

        const selAll = document.getElementById('sf-select-all');
        if (selAll) {
            selAll.addEventListener('change', (e) => {
                if (e.target.checked) {
                    state.filtered.forEach(it => state.selectedIds.add(it.id));
                } else {
                    state.filtered.forEach(it => state.selectedIds.delete(it.id));
                }
                renderTableBody();
                updateSelectionBar();
            });
        }
    }

    function renderRowHtml(item, rowIdx, cols) {
        const isSelected = state.selectedIds.has(item.id);
        const terms = state.searchHighlightTerms;
        let stickyLeft = 42;

        let cellsHtml = `
            <td class="sf-td sf-col-check sf-sticky-0">
                <input type="checkbox" class="sf-row-check" data-id="${item.id}" data-row-idx="${rowIdx}" ${isSelected ? 'checked' : ''} aria-label="Select ${escapeHtml(item.brand)} ${escapeHtml(item.model)}">
            </td>
        `;

        cols.forEach((col, colIdx) => {
            let stickyStyle = '';
            let stickyClass = '';
            if (col.sticky) {
                stickyClass = ' sf-sticky-col';
                stickyStyle = `left:${stickyLeft}px;`;
                stickyLeft += col.width;
            }
            const alignClass = col.align === 'right' ? ' sf-align-right' : '';
            const editableClass = col.editable ? ' sf-editable' : '';
            let content = '';

            if (col.key === 'zone') {
                content = `<button type="button" class="sf-zone-chip" data-filter-zone="${escapeHtml(item.zone)}" title="Click to filter Zone ${escapeHtml(item.zone)} · Shift+Click to open Zone">${highlightText(item.zone, terms)}</button>`;
            } else if (col.key === 'location_code') {
                content = item.location_code
                    ? `<button type="button" class="sf-shelf-btn" data-audit-shelf="${escapeHtml(item.location_code)}" data-audit-sector="${escapeHtml(item.sector)}" title="Click to Audit Shelf ${escapeHtml(item.location_code)} · Double-click cell or press Enter to edit">${highlightText(item.location_code, terms)}</button>`
                    : `<span class="sf-empty-dash">—</span>`;
            } else if (col.key === 'sector') {
                content = `<span class="sf-sector-tag sf-sec-${escapeHtml(item.sector.toLowerCase())}">${sectorIcon(item.sector)} ${escapeHtml(item.sector)}</span>`;
            } else if (col.key === 'condition') {
                content = `<span class="sf-cond-badge ${conditionBadgeClass(item.condition)}">${highlightText(item.condition, terms)}</span>`;
            } else if (col.key === 'qty') {
                const qtyCls = item.qty <= 0 ? 'sf-qty-zero' : (item.qty >= 20 ? 'sf-qty-high' : 'sf-qty-ok');
                content = `<span class="sf-num ${qtyCls}">${item.qty.toLocaleString()}</span>`;
            } else if (col.key === 'price') {
                const pCls = item.price <= 0 ? 'sf-price-zero' : '';
                content = `<span class="sf-num ${pCls}">${formatCurrency(item.price)}</span>`;
            } else if (col.key === 'total') {
                content = `<span class="sf-num sf-total-val">${formatCurrency(item.total)}</span>`;
            } else if (col.key === 'actions') {
                content = `
                    <div class="sf-row-actions">
                        <button type="button" class="sf-act-btn sf-act-intake" data-clone-intake="${item.id}" title="Clone &amp; Add to Shelf ${escapeHtml(item.location_code)} (key: n)">➕</button>
                        <button type="button" class="sf-act-btn sf-act-sell" data-quick-deplete="${item.id}" title="Sell / Deplete 1 unit (records in sold log)">−1</button>
                        <a href="${escapeHtml(buildShelfUrl(item))}" class="sf-open-link" title="Open Shelf ${escapeHtml(item.location_code)} full page (key: g)">Open →</a>
                    </div>
                `;
            } else if (col.key === 'brand') {
                content = `<strong class="sf-cell-text">${highlightText(item.brand, terms)}</strong>`;
            } else if (col.key === 'model') {
                content = `<span class="sf-cell-text sf-model-text">${highlightText(item.model, terms)}</span>`;
            } else if (col.key === 'updated_short') {
                const by = item.updated_by || item.owner || '';
                content = `<span class="sf-muted" title="${escapeHtml(by ? 'By ' + by : '')}">${escapeHtml(item.updated_short || '—')}</span>`;
            } else {
                const rawVal = item[col.key] || '';
                content = rawVal
                    ? `<span class="sf-cell-text" title="${escapeHtml(rawVal)}">${highlightText(rawVal, terms)}</span>`
                    : `<span class="sf-empty-dash">—</span>`;
            }

            cellsHtml += `
                <td class="sf-td${stickyClass}${alignClass}${editableClass}"
                    data-row-idx="${rowIdx}" data-col-idx="${colIdx}" data-col-key="${col.key}" data-id="${item.id}"
                    style="${stickyStyle}" role="gridcell">
                    ${content}
                </td>
            `;
        });

        return `<tr class="sf-row${isSelected ? ' sf-row-selected' : ''}" data-id="${item.id}" data-row-idx="${rowIdx}" role="row">${cellsHtml}</tr>`;
    }

    function renderTableBody() {
        if (!els.tbody) return;
        const cols = getVisibleColumns();
        const colSpan = cols.length + 1;

        if (state.filtered.length === 0) {
            state.displayOrder = [];
            els.tbody.innerHTML = `
                <tr>
                    <td colspan="${colSpan}" class="sf-empty-cell">
                        <div class="sf-empty-state">
                            <div class="sf-empty-icon">🕵️‍♂️</div>
                            <div class="sf-empty-title">No inventory matches your current filter</div>
                            <div class="sf-empty-sub">Try broadening your query, removing a token chip, or pressing <kbd>Esc</kbd> to clear.</div>
                            <button type="button" class="sf-btn sf-btn-primary" onclick="window.SmartFinder.resetAll()">✕ Reset All Filters</button>
                        </div>
                    </td>
                </tr>
            `;
            if (els.windowBar) els.windowBar.hidden = true;
            return;
        }

        const totalFiltered = state.filtered.length;
        let html = '';
        let sliceCount = 0;

        if (state.groupBy === 'none') {
            state.displayOrder = state.filtered;
            sliceCount = Math.min(totalFiltered, state.renderedLimit);
            for (let i = 0; i < sliceCount; i++) {
                html += renderRowHtml(state.displayOrder[i], i, cols);
            }
        } else {
            // Group across ALL filtered rows so group totals are 100% exact
            const groupMap = new Map();
            state.filtered.forEach((it) => {
                const rawKey = String(it[state.groupBy] || 'Unspecified').trim() || 'Unspecified';
                if (!groupMap.has(rawKey)) {
                    groupMap.set(rawKey, { name: rawKey, rows: [], units: 0, value: 0 });
                }
                const g = groupMap.get(rawKey);
                g.rows.push(it);
                g.units += it.qty;
                g.value += it.total;
            });

            const sortedGroups = Array.from(groupMap.values()).sort((a, b) =>
                a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
            );

            // Build exact visual display order for smooth ↑/↓ keyboard navigation across groups
            const ordered = [];
            sortedGroups.forEach((grp) => {
                const isCollapsed = state.collapsedGroups.has(grp.name);
                if (!isCollapsed) {
                    grp.rows.forEach(it => ordered.push(it));
                }
            });
            state.displayOrder = ordered;

            let visualIdx = 0;
            for (const grp of sortedGroups) {
                const isCollapsed = state.collapsedGroups.has(grp.name);
                html += `
                    <tr class="sf-group-row" data-group-name="${escapeHtml(grp.name)}">
                        <td colspan="${colSpan}" class="sf-group-cell">
                            <button type="button" class="sf-group-toggle" data-group-toggle="${escapeHtml(grp.name)}" aria-expanded="${!isCollapsed}">
                                <span class="sf-group-caret">${isCollapsed ? '▸' : '▾'}</span>
                                <span class="sf-group-title">${escapeHtml(grp.name)}</span>
                                <span class="sf-group-stats">
                                    <strong>${grp.rows.length}</strong> lines ·
                                    <strong>${grp.units.toLocaleString()}</strong> units ·
                                    <strong>${formatCurrency(grp.value)}</strong>
                                </span>
                            </button>
                        </td>
                    </tr>
                `;
                if (!isCollapsed) {
                    for (const it of grp.rows) {
                        if (visualIdx < state.renderedLimit) {
                            html += renderRowHtml(it, visualIdx, cols);
                            sliceCount++;
                        }
                        visualIdx++;
                    }
                }
            }
        }

        els.tbody.innerHTML = html;

        // Windowed loading bar
        const totalDisplayable = state.displayOrder.length;
        if (els.windowBar && els.windowInfo) {
            if (totalDisplayable > sliceCount) {
                els.windowBar.hidden = false;
                els.windowInfo.textContent = `Showing ${sliceCount.toLocaleString()} of ${totalDisplayable.toLocaleString()} matching rows (aggregates reflect all ${totalFiltered.toLocaleString()} rows)`;
            } else {
                els.windowBar.hidden = true;
            }
        }
    }

    function applyActiveCellHighlight(scrollIntoView = true) {
        if (!els.tbody) return;

        // Clear previous active classes
        const prevCell = els.tbody.querySelector('.sf-cell-active');
        if (prevCell) prevCell.classList.remove('sf-cell-active');
        const prevRow = els.tbody.querySelector('.sf-row-active');
        if (prevRow) prevRow.classList.remove('sf-row-active');
        const prevCol = els.headerRow ? els.headerRow.querySelector('.sf-th-active') : null;
        if (prevCol) prevCol.classList.remove('sf-th-active');

        if (state.activeRowIdx < 0 || state.activeRowIdx >= state.displayOrder.length) {
            updateStatusContext();
            return;
        }

        const cols = getVisibleColumns();
        if (state.activeColIdx < 0) state.activeColIdx = 0;
        if (state.activeColIdx >= cols.length) state.activeColIdx = cols.length - 1;

        // Ensure target row is within rendered window
        if (state.activeRowIdx >= state.renderedLimit) {
            state.renderedLimit = state.activeRowIdx + 60;
            renderTableBody();
        }

        const rowEl = els.tbody.querySelector(`tr.sf-row[data-row-idx="${state.activeRowIdx}"]`);
        if (rowEl) {
            rowEl.classList.add('sf-row-active');
            const cellEl = rowEl.querySelector(`td[data-col-idx="${state.activeColIdx}"]`);
            if (cellEl) {
                cellEl.classList.add('sf-cell-active');
                if (scrollIntoView) {
                    cellEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }
            }
        }

        if (els.headerRow) {
            const th = els.headerRow.querySelector(`th[data-col-idx="${state.activeColIdx}"]`);
            if (th) th.classList.add('sf-th-active');
        }

        updateStatusContext();
    }

    function updateStatusContext() {
        if (!els.statusContext) return;
        if (state.activeRowIdx >= 0 && state.activeRowIdx < state.displayOrder.length) {
            const item = state.displayOrder[state.activeRowIdx];
            const cols = getVisibleColumns();
            const col = cols[state.activeColIdx];
            const editHint = col && col.editable ? '<kbd>Enter</kbd> Edit · ' : '';
            els.statusContext.innerHTML = `
                <strong>Row ${state.activeRowIdx + 1}/${state.displayOrder.length}</strong> ·
                <span>${escapeHtml(item.brand)} ${escapeHtml(item.model)}</span> ·
                <span class="sf-ctx-loc">📍 ${escapeHtml(item.location_code)} (Zone ${escapeHtml(item.zone)})</span> ·
                <span class="sf-ctx-hints">${editHint}<kbd>i</kbd> Intake · <kbd>a</kbd> Audit · <kbd>g</kbd> Open Shelf · <kbd>f</kbd> Filter Cell</span>
            `;
        } else {
            els.statusContext.innerHTML = `Ready · Press <kbd>/</kbd> to search or <kbd>↓</kbd> to enter grid`;
        }
    }

    function updateSelectionBar() {
        if (!els.selectionBar || !els.selectionSummary) return;
        const count = state.selectedIds.size;
        if (count === 0) {
            els.selectionBar.hidden = true;
            return;
        }
        let selUnits = 0;
        let selValue = 0;
        state.selectedIds.forEach(id => {
            const it = state.itemsById.get(id);
            if (it) {
                selUnits += it.qty;
                selValue += it.total;
            }
        });
        els.selectionBar.hidden = false;
        els.selectionSummary.innerHTML = `<strong>${count.toLocaleString()}</strong> selected · <strong>${selUnits.toLocaleString()}</strong> units · <strong>${formatCurrency(selValue)}</strong>`;
    }

    function updateUndoRedoButtons() {
        if (els.btnUndo) els.btnUndo.disabled = state.undoStack.length === 0;
        if (els.btnRedo) els.btnRedo.disabled = state.redoStack.length === 0;
    }

    /* =========================================================================
       INLINE CELL EDITING & UNDO / REDO STACK
       ========================================================================= */

    function findNextEditableColIdx(startIdx, delta) {
        const cols = getVisibleColumns();
        let idx = startIdx + delta;
        while (idx >= 0 && idx < cols.length) {
            if (cols[idx].editable) return idx;
            idx += delta;
        }
        return -1;
    }

    function ensureEditorDatalist(colKey) {
        let dl = document.getElementById('sf-editor-datalist');
        if (!dl) {
            dl = document.createElement('datalist');
            dl.id = 'sf-editor-datalist';
            document.body.appendChild(dl);
        }
        const map = {
            location_code: state.facets.locations,
            brand: state.facets.brands,
            cpu: state.facets.cpus,
            gen: state.facets.gens
        };
        const source = map[colKey];
        if (!source) {
            dl.innerHTML = '';
            return null;
        }
        dl.innerHTML = Object.keys(source).slice(0, 120).map(v => `<option value="${escapeHtml(v)}"></option>`).join('');
        return dl.id;
    }

    function positionCellPopover(popover, anchorRect) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const margin = 12;

        // Measure after mounting
        const popRect = popover.getBoundingClientRect();
        let left = anchorRect.left - 8;
        let top = anchorRect.top - 34; // align input directly over cell while header sits neatly above

        if (left + popRect.width > vw - margin) {
            left = Math.max(margin, vw - popRect.width - margin);
        }
        if (left < margin) left = margin;

        if (top + popRect.height > vh - margin) {
            top = Math.max(margin, vh - popRect.height - margin);
        }
        if (top < margin) top = margin;

        popover.style.left = Math.round(left) + 'px';
        popover.style.top = Math.round(top) + 'px';
    }

    function destroyActiveCellPopover() {
        const existing = document.getElementById('sf-cell-popover');
        if (existing) existing.remove();
    }

    function startEditActiveCell(initialChar = null) {
        if (state.editingCell) return;
        if (state.activeRowIdx < 0 || state.activeRowIdx >= state.displayOrder.length) return;

        const cols = getVisibleColumns();
        const col = cols[state.activeColIdx];
        if (!col || !col.editable) {
            if (col && col.key === 'actions') {
                const item = state.displayOrder[state.activeRowIdx];
                if (item) window.location.href = buildShelfUrl(item);
            } else if (col && col.key === 'zone') {
                const item = state.displayOrder[state.activeRowIdx];
                if (item) applyQuickToken('zone', item.zone, false);
            }
            return;
        }

        const item = state.displayOrder[state.activeRowIdx];
        const td = els.tbody.querySelector(`td[data-row-idx="${state.activeRowIdx}"][data-col-idx="${state.activeColIdx}"]`);
        if (!td || !item) return;

        // Ensure anchor cell is comfortably visible before measuring
        td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const anchorRect = td.getBoundingClientRect();

        const originalValue = item[col.key] !== undefined && item[col.key] !== null ? String(item[col.key]) : '';
        state.editingCell = { itemId: item.id, col, td, originalValue, rowIdx: state.activeRowIdx, colIdx: state.activeColIdx };
        td.classList.add('sf-cell-editing-origin');

        destroyActiveCellPopover();

        const isWideField = col.key === 'notes' || col.key === 'model' || col.key === 'series' || originalValue.length > 24;
        const isNumeric = col.type === 'number' || col.type === 'currency';

        const popover = document.createElement('div');
        popover.id = 'sf-cell-popover';
        popover.className = 'sf-cell-popover' + (isWideField ? ' sf-cell-popover-wide' : (isNumeric ? ' sf-cell-popover-num' : ''));
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-label', `Edit ${col.label}`);

        const contextItemLabel = `${item.brand || ''} ${item.model || ''}`.trim();
        const shelfTag = item.location_code ? ` · ${item.location_code}` : '';

        popover.innerHTML = `
            <div class="sf-pop-header">
                <span class="sf-pop-col-badge">${escapeHtml(col.label)}</span>
                <span class="sf-pop-item-ctx" title="${escapeHtml(contextItemLabel + shelfTag)}">${escapeHtml(contextItemLabel)}${escapeHtml(shelfTag)}</span>
            </div>
            <div class="sf-pop-input-wrap" id="sf-pop-input-wrap"></div>
            <div class="sf-pop-extras" id="sf-pop-extras"></div>
            <div class="sf-pop-footer">
                <span class="sf-pop-hints"><kbd>↵</kbd> Save · <kbd>Tab</kbd> Next · <kbd>Esc</kbd> Cancel</span>
                <div class="sf-pop-btns">
                    <button type="button" class="sf-pop-btn sf-pop-btn-cancel" id="sf-pop-cancel">Cancel</button>
                    <button type="button" class="sf-pop-btn sf-pop-btn-save" id="sf-pop-save">Save ✓</button>
                </div>
            </div>
        `;

        const inputWrap = popover.querySelector('#sf-pop-input-wrap');
        const extrasWrap = popover.querySelector('#sf-pop-extras');
        let editor;

        if (col.type === 'condition') {
            editor = document.createElement('select');
            editor.className = 'sf-pop-input sf-pop-select';
            const opts = Array.from(new Set([...CONDITIONS, originalValue].filter(Boolean)));
            opts.forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt;
                if (opt === originalValue) o.selected = true;
                editor.appendChild(o);
            });
            inputWrap.appendChild(editor);

            // Render crisp 1-click Condition pills right inside popover
            extrasWrap.innerHTML = `<div class="sf-pop-pills">${opts.map(opt => `
                <button type="button" class="sf-pop-pill ${conditionBadgeClass(opt)}${opt === originalValue ? ' active' : ''}" data-pick-cond="${escapeHtml(opt)}">${escapeHtml(opt)}</button>
            `).join('')}</div>`;
        } else {
            if (col.type === 'currency') {
                const prefix = document.createElement('span');
                prefix.className = 'sf-pop-prefix';
                prefix.textContent = '$';
                inputWrap.appendChild(prefix);
            }

            editor = document.createElement('input');
            editor.type = isNumeric ? 'number' : 'text';
            if (col.type === 'currency') {
                editor.step = 'any';
                editor.inputMode = 'decimal';
            } else if (col.type === 'number') {
                editor.step = '1';
                editor.min = '0';
                editor.inputMode = 'numeric';
            }
            editor.className = 'sf-pop-input' + (isNumeric ? ' sf-pop-input-num' : '') + (col.type === 'currency' ? ' sf-pop-has-prefix' : '');
            editor.value = initialChar !== null ? initialChar : originalValue;
            editor.placeholder = `Enter ${col.label.toLowerCase()}...`;
            editor.autocomplete = 'off';
            editor.spellcheck = false;

            const dlId = ensureEditorDatalist(col.key);
            if (dlId) editor.setAttribute('list', dlId);

            inputWrap.appendChild(editor);

            // Quick quantity steppers for Qty field
            if (col.key === 'qty') {
                extrasWrap.innerHTML = `
                    <div class="sf-pop-steppers">
                        <button type="button" class="sf-pop-step" data-qty-delta="-10">−10</button>
                        <button type="button" class="sf-pop-step" data-qty-delta="-1">−1</button>
                        <button type="button" class="sf-pop-step sf-pop-step-pos" data-qty-delta="1">+1</button>
                        <button type="button" class="sf-pop-step sf-pop-step-pos" data-qty-delta="5">+5</button>
                        <button type="button" class="sf-pop-step sf-pop-step-pos" data-qty-delta="10">+10</button>
                    </div>
                `;
            }
        }

        document.body.appendChild(popover);
        positionCellPopover(popover, anchorRect);

        editor.focus();
        if (editor.tagName === 'INPUT' && initialChar === null && typeof editor.select === 'function') {
            editor.select();
        }

        let committed = false;

        const onOutsidePointerDown = (ev) => {
            if (!popover.contains(ev.target)) {
                finish(true, null, false);
            }
        };

        const onViewportResizeOrScroll = () => {
            if (!state.editingCell) return;
            const currentTd = els.tbody.querySelector(`td[data-row-idx="${state.editingCell.rowIdx}"][data-col-idx="${state.editingCell.colIdx}"]`);
            if (currentTd) {
                positionCellPopover(popover, currentTd.getBoundingClientRect());
            }
        };

        document.addEventListener('pointerdown', onOutsidePointerDown, true);
        window.addEventListener('resize', onViewportResizeOrScroll);
        if (els.gridScroll) els.gridScroll.addEventListener('scroll', onViewportResizeOrScroll, { passive: true });

        const finish = (commit, moveDir = null, reopenNext = false) => {
            if (committed) return;
            committed = true;

            document.removeEventListener('pointerdown', onOutsidePointerDown, true);
            window.removeEventListener('resize', onViewportResizeOrScroll);
            if (els.gridScroll) els.gridScroll.removeEventListener('scroll', onViewportResizeOrScroll);

            const newVal = editor.value.trim();
            const ctx = state.editingCell;
            state.editingCell = null;
            td.classList.remove('sf-cell-editing-origin');
            destroyActiveCellPopover();

            if (commit && newVal !== ctx.originalValue) {
                commitCellMutation(ctx.itemId, ctx.col, ctx.originalValue, newVal, true);
            } else {
                applyActiveCellHighlight(false);
            }

            if (els.gridScroll) els.gridScroll.focus({ preventScroll: true });

            if (moveDir === 'down') {
                moveCursor(1, 0);
            } else if (moveDir === 'up') {
                moveCursor(-1, 0);
            } else if (moveDir === 'right' || moveDir === 'left') {
                const delta = moveDir === 'right' ? 1 : -1;
                const nextEditable = findNextEditableColIdx(ctx.colIdx, delta);
                if (nextEditable >= 0) {
                    state.activeColIdx = nextEditable;
                    applyActiveCellHighlight(true);
                    if (reopenNext) {
                        requestAnimationFrame(() => startEditActiveCell());
                    }
                } else {
                    moveCursor(0, delta);
                }
            }
        };

        // Wire popover internal buttons (prevent blur races)
        popover.querySelector('#sf-pop-save')?.addEventListener('click', () => finish(true, null, false));
        popover.querySelector('#sf-pop-cancel')?.addEventListener('click', () => finish(false, null, false));

        extrasWrap.addEventListener('click', (ev) => {
            const condBtn = ev.target.closest('[data-pick-cond]');
            if (condBtn) {
                editor.value = condBtn.getAttribute('data-pick-cond');
                finish(true, null, false);
                return;
            }
            const stepBtn = ev.target.closest('[data-qty-delta]');
            if (stepBtn) {
                const delta = parseInt(stepBtn.getAttribute('data-qty-delta'), 10) || 0;
                const cur = parseInt(editor.value || '0', 10) || 0;
                editor.value = String(Math.max(0, cur + delta));
                editor.focus();
                editor.select();
            }
        });

        editor.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                e.preventDefault();
                finish(true, e.shiftKey ? 'up' : 'down', false);
            } else if (e.key === 'Tab') {
                e.preventDefault();
                finish(true, e.shiftKey ? 'left' : 'right', true);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                finish(false, null, false);
            }
        });

        if (editor.tagName === 'SELECT') {
            editor.addEventListener('change', () => finish(true, null, false));
        }
    }

    async function commitCellMutation(itemId, col, oldValue, newValue, recordUndo = true) {
        const item = state.itemsById.get(itemId);
        if (!item) return;

        // Optimistic update
        applyLocalFieldValue(item, col.key, newValue);
        renderTableBody();
        applyActiveCellHighlight(false);
        flashCell(itemId, col.key, 'saving');

        try {
            const response = await fetch('api/update_inventory_field.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': getCsrfToken(),
                    'X-Requested-With': 'XMLHttpRequest'
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    csrf_token: getCsrfToken(),
                    item_id: itemId,
                    field: col.apiField || col.key,
                    value: newValue
                })
            });

            const json = await response.json();
            if (!response.ok || !json.success) {
                throw new Error(json?.error || 'Update failed');
            }

            // If shelf changed, sync resolved working zone from server
            if (col.key === 'location_code' && json.data && json.data.working_zone_name) {
                item.zone = json.data.working_zone_name;
                item._blob = buildSearchBlob(item);
            }

            if (recordUndo) {
                state.undoStack.push({ itemId, col, oldValue, newValue });
                if (state.undoStack.length > 50) state.undoStack.shift();
                state.redoStack = [];
                updateUndoRedoButtons();
            }

            applyFilterAndRender({ preserveFocus: true, keepWindow: true });
            flashCell(itemId, col.key, 'saved');
        } catch (err) {
            console.error('[SmartFinder] Save failed:', err);
            // Revert optimistic change
            applyLocalFieldValue(item, col.key, oldValue);
            applyFilterAndRender({ preserveFocus: true, keepWindow: true });
            flashCell(itemId, col.key, 'error');
            notify('error', `Could not save ${col.label}: ${err.message}`);
        }
    }

    function applyLocalFieldValue(item, key, rawVal) {
        if (key === 'qty') {
            item.qty = Math.max(0, parseInt(rawVal, 10) || 0);
            item.total = Math.round(item.qty * item.price * 100) / 100;
        } else if (key === 'price') {
            const parsed = parseFloat(String(rawVal).replace(/[^0-9.\-]/g, ''));
            item.price = isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100;
            item.total = Math.round(item.qty * item.price * 100) / 100;
        } else {
            item[key] = String(rawVal);
        }
        item._blob = buildSearchBlob(item);
    }

    function flashCell(itemId, colKey, status) {
        if (!els.tbody) return;
        const td = els.tbody.querySelector(`td[data-id="${itemId}"][data-col-key="${colKey}"]`);
        if (!td) return;
        td.classList.remove('sf-cell-saving', 'sf-cell-saved', 'sf-cell-error');
        void td.offsetWidth;
        const cls = 'sf-cell-' + status;
        td.classList.add(cls);
        if (status !== 'saving') {
            setTimeout(() => td.classList.remove(cls), 950);
        }
    }

    async function performUndo() {
        if (state.undoStack.length === 0) return;
        const entry = state.undoStack.pop();
        state.redoStack.push(entry);
        updateUndoRedoButtons();
        await commitCellMutation(entry.itemId, entry.col, entry.newValue, entry.oldValue, false);
        notify('info', `Undid ${entry.col.label} → "${entry.oldValue || 'empty'}"`);
    }

    async function performRedo() {
        if (state.redoStack.length === 0) return;
        const entry = state.redoStack.pop();
        state.undoStack.push(entry);
        updateUndoRedoButtons();
        await commitCellMutation(entry.itemId, entry.col, entry.oldValue, entry.newValue, false);
        notify('info', `Redid ${entry.col.label} → "${entry.newValue || 'empty'}"`);
    }

    /* =========================================================================
       GRID KEYBOARD NAVIGATION & POWER SHORTCUTS
       ========================================================================= */

    function moveCursor(dRow, dCol, extendSelection = false) {
        const maxRows = state.displayOrder.length;
        const cols = getVisibleColumns();
        if (maxRows === 0 || cols.length === 0) return;

        if (state.activeRowIdx < 0) {
            state.activeRowIdx = 0;
            state.activeColIdx = 0;
        } else {
            let nextRow = state.activeRowIdx + dRow;
            let nextCol = state.activeColIdx + dCol;

            if (nextCol >= cols.length) {
                nextCol = 0;
                nextRow = Math.min(maxRows - 1, nextRow + 1);
            } else if (nextCol < 0) {
                nextCol = cols.length - 1;
                nextRow = Math.max(0, nextRow - 1);
            }

            state.activeRowIdx = Math.max(0, Math.min(maxRows - 1, nextRow));
            state.activeColIdx = Math.max(0, Math.min(cols.length - 1, nextCol));
        }

        if (extendSelection && dRow !== 0) {
            const it = state.displayOrder[state.activeRowIdx];
            if (it) {
                state.selectedIds.add(it.id);
                renderTableBody();
                updateSelectionBar();
            }
        }

        applyActiveCellHighlight(true);
    }

    function applyQuickToken(fieldKey, rawVal, negate = false) {
        if (!fieldKey || rawVal === undefined || rawVal === null) return;
        const str = String(rawVal).trim();
        if (!str) return;
        const formattedVal = /\s/.test(str) ? `"${str}"` : str;
        const token = `${negate ? '-' : ''}${fieldKey}:${formattedVal}`;
        const cur = state.query.trim();
        if (cur.toLowerCase().includes(token.toLowerCase())) return;
        state.query = cur ? `${cur} ${token}` : token;
        if (els.omnibox) els.omnibox.value = state.query;
        updateOmniboxClearBtn();
        saveSessionState();
        applyFilterAndRender();
    }

    function toggleSortColumn(colKey, multi = false) {
        const col = COLUMNS.find(c => c.key === colKey);
        if (!col || !col.sortable) return;

        const existingIdx = state.sorts.findIndex(s => s.key === colKey);
        if (multi) {
            if (existingIdx >= 0) {
                if (state.sorts[existingIdx].dir === 'asc') {
                    state.sorts[existingIdx].dir = 'desc';
                } else {
                    state.sorts.splice(existingIdx, 1);
                }
            } else {
                state.sorts.push({ key: colKey, dir: 'asc' });
            }
        } else {
            if (existingIdx >= 0 && state.sorts.length === 1) {
                if (state.sorts[0].dir === 'asc') {
                    state.sorts[0].dir = 'desc';
                } else {
                    state.sorts = [];
                }
            } else {
                state.sorts = [{ key: colKey, dir: 'asc' }];
            }
        }
        applyFilterAndRender({ preserveFocus: true });
    }

    function handleGridKeydown(e) {
        if (state.editingCell) return;

        const maxRows = state.displayOrder.length;
        const cols = getVisibleColumns();

        // Undo / Redo
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (e.shiftKey) performRedo();
            else performUndo();
            return;
        }

        // Copy TSV (Ctrl+C)
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
            e.preventDefault();
            copySelectionOrCellAsTSV();
            return;
        }

        // Select All Matching (Ctrl+A)
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            if (state.selectedIds.size === state.filtered.length) {
                state.selectedIds.clear();
            } else {
                state.filtered.forEach(it => state.selectedIds.add(it.id));
            }
            renderTableBody();
            updateSelectionBar();
            return;
        }

        // Arrow Navigation
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
                state.activeRowIdx = Math.max(0, maxRows - 1);
                applyActiveCellHighlight(true);
            } else {
                moveCursor(1, 0, e.shiftKey);
            }
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (state.activeRowIdx <= 0 && !e.shiftKey && !e.ctrlKey) {
                focusOmnibox();
                return;
            }
            if (e.ctrlKey || e.metaKey) {
                state.activeRowIdx = 0;
                applyActiveCellHighlight(true);
            } else {
                moveCursor(-1, 0, e.shiftKey);
            }
            return;
        }
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
                state.activeColIdx = Math.max(0, cols.length - 1);
                applyActiveCellHighlight(true);
            } else {
                moveCursor(0, 1);
            }
            return;
        }
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
                state.activeColIdx = 0;
                applyActiveCellHighlight(true);
            } else {
                moveCursor(0, -1);
            }
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            moveCursor(0, e.shiftKey ? -1 : 1);
            return;
        }
        if (e.key === 'Home') {
            e.preventDefault();
            state.activeColIdx = 0;
            if (e.ctrlKey || e.metaKey) state.activeRowIdx = 0;
            applyActiveCellHighlight(true);
            return;
        }
        if (e.key === 'End') {
            e.preventDefault();
            state.activeColIdx = Math.max(0, cols.length - 1);
            if (e.ctrlKey || e.metaKey) state.activeRowIdx = Math.max(0, maxRows - 1);
            applyActiveCellHighlight(true);
            return;
        }
        if (e.key === 'PageDown') {
            e.preventDefault();
            moveCursor(15, 0);
            return;
        }
        if (e.key === 'PageUp') {
            e.preventDefault();
            moveCursor(-15, 0);
            return;
        }

        // Enter / F2 / e -> Edit active cell
        if (e.key === 'Enter' || e.key === 'F2' || (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'e')) {
            e.preventDefault();
            startEditActiveCell();
            return;
        }

        // Space -> Toggle row selection
        if (e.key === ' ') {
            e.preventDefault();
            if (state.activeRowIdx >= 0 && state.activeRowIdx < maxRows) {
                const it = state.displayOrder[state.activeRowIdx];
                if (state.selectedIds.has(it.id)) state.selectedIds.delete(it.id);
                else state.selectedIds.add(it.id);
                state.lastSelectedRowIdx = state.activeRowIdx;
                renderTableBody();
                applyActiveCellHighlight(false);
                updateSelectionBar();
            }
            return;
        }

        // i -> Open Rapid Inbound Intake (pre-targeted to active row's shelf)
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'i') {
            e.preventDefault();
            openCombinedInventory('intake');
            return;
        }

        // n -> Clone active row into Rapid Inbound Intake
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'n') {
            const it = getActiveItem();
            if (it && typeof openInventoryModal === 'function') {
                e.preventDefault();
                openInventoryModal('intake', { locationCode: it.location_code, sector: it.sector, prefill: it });
            }
            return;
        }

        // a -> Open Shelf Audit & Sync for active row's shelf
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'a') {
            e.preventDefault();
            openCombinedInventory('deplete');
            return;
        }

        // g / Shift+G -> Open Shelf or Zone
        if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'g' || e.key === 'G')) {
            if (state.activeRowIdx >= 0 && state.activeRowIdx < maxRows) {
                e.preventDefault();
                const it = state.displayOrder[state.activeRowIdx];
                if (e.shiftKey) {
                    window.location.href = buildZoneUrl(it.zone, it.sector);
                } else {
                    window.location.href = buildShelfUrl(it);
                }
            }
            return;
        }

        // f -> Filter IN active cell's exact value; - -> Filter OUT active cell's value
        if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'f' || e.key === '-')) {
            if (state.activeRowIdx >= 0 && state.activeRowIdx < maxRows) {
                const col = cols[state.activeColIdx];
                const it = state.displayOrder[state.activeRowIdx];
                if (col && col.filterKey && it) {
                    e.preventDefault();
                    applyQuickToken(col.filterKey, it[col.key], e.key === '-');
                }
            }
            return;
        }

        // s -> Cycle sort on active column
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 's') {
            const col = cols[state.activeColIdx];
            if (col && col.sortable) {
                e.preventDefault();
                toggleSortColumn(col.key, false);
            }
            return;
        }

        // x -> Clear all filters
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'x') {
            e.preventDefault();
            resetAll();
            return;
        }

        // Escape -> clear selection or exit Zen
        if (e.key === 'Escape') {
            if (state.selectedIds.size > 0) {
                state.selectedIds.clear();
                renderTableBody();
                applyActiveCellHighlight(false);
                updateSelectionBar();
            } else if (state.zenMode) {
                toggleZenMode(false);
            }
        }
    }

    /* =========================================================================
       OMNIBOX AUTOCOMPLETE & SLASH COMMANDS
       ========================================================================= */

    function executeSlashCommand(raw) {
        const parts = raw.trim().split(/\s+/);
        const cmd = (parts[0] || '').toLowerCase();

        if (cmd === '/intake' || cmd === '/add' || cmd === '/inventory') {
            clearOmniboxOnly();
            openCombinedInventory('intake');
            return true;
        }
        if (cmd === '/audit' || cmd === '/sync' || cmd === '/reconcile') {
            const targetShelf = parts.slice(1).join(' ').trim();
            clearOmniboxOnly();
            if (typeof openInventoryModal === 'function') {
                if (targetShelf) {
                    openInventoryModal('deplete', { locationCode: targetShelf, auditSector: 'ALL' });
                } else {
                    openCombinedInventory('deplete');
                }
            }
            return true;
        }
        if (cmd === '/clear' || cmd === '/reset') {
            resetAll();
            notify('info', 'Filters and sort cleared.');
            return true;
        }
        if (cmd === '/export') {
            exportCSV(false);
            clearOmniboxOnly();
            return true;
        }
        if (cmd === '/zen' || cmd === '/expand') {
            toggleZenMode();
            clearOmniboxOnly();
            return true;
        }
        if (cmd === '/help' || cmd === '/?') {
            openHelpModal();
            clearOmniboxOnly();
            return true;
        }
        if (cmd === '/group') {
            const target = (parts[1] || 'none').toLowerCase();
            const map = {
                none: 'none', flat: 'none', off: 'none',
                zone: 'zone', z: 'zone',
                shelf: 'location_code', loc: 'location_code', location: 'location_code',
                brand: 'brand', b: 'brand',
                cpu: 'cpu', c: 'cpu',
                cond: 'condition', condition: 'condition', grade: 'condition',
                sector: 'sector', sec: 'sector'
            };
            const resolved = map[target] || 'none';
            setGroupBy(resolved);
            clearOmniboxOnly();
            notify('info', resolved === 'none' ? 'Switched to Flat Sheet.' : `Grouped by ${resolved}.`);
            return true;
        }
        if (cmd === '/sort') {
            const colArg = (parts[1] || '').toLowerCase();
            const dirArg = (parts[2] || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
            const colKey = FIELD_ALIASES[colArg] || (colArg === 'updated' ? 'updated_short' : colArg);
            const colDef = COLUMNS.find(c => c.key === colKey && c.sortable);
            if (colDef) {
                state.sorts = [{ key: colDef.key, dir: dirArg }];
                clearOmniboxOnly();
                applyFilterAndRender();
                notify('info', `Sorted by ${colDef.label} (${dirArg.toUpperCase()}).`);
                return true;
            }
            notify('error', `Unknown sort column "${colArg}". Try qty, price, total, loc, brand, zone, updated.`);
            return true;
        }
        return false;
    }

    function clearOmniboxOnly() {
        state.query = '';
        if (els.omnibox) els.omnibox.value = '';
        updateOmniboxClearBtn();
        hideAutocomplete();
        saveSessionState();
        applyFilterAndRender();
    }

    function getCaretWord(inputEl) {
        const pos = inputEl.selectionStart || 0;
        const val = inputEl.value;
        let start = pos;
        while (start > 0 && !/\s/.test(val[start - 1])) start--;
        let end = pos;
        while (end < val.length && !/\s/.test(val[end])) end++;
        return { word: val.slice(start, end), start, end };
    }

    function updateAutocomplete(forceShowPrefixes = false) {
        if (!els.omnibox || !els.autocomplete) return;
        const { word, start, end } = getCaretWord(els.omnibox);
        state.acTokenRange = { start, end };

        let suggestions = [];

        if (word.startsWith('/')) {
            const needle = word.toLowerCase();
            suggestions = SLASH_COMMANDS
                .filter(c => c.cmd.toLowerCase().includes(needle) || c.desc.toLowerCase().includes(needle))
                .slice(0, 8)
                .map(c => ({ insert: c.cmd, label: c.cmd, meta: c.desc, isCommand: true }));
        } else {
            const fieldMatch = word.match(/^(-|!)?([a-zA-Z$]+):(.*)$/);
            if (fieldMatch) {
                const neg = fieldMatch[1] || '';
                const rawField = fieldMatch[2].toLowerCase();
                const partial = (fieldMatch[3] || '').replace(/^["']/, '').toLowerCase();
                const fieldKey = FIELD_ALIASES[rawField];

                const facetSourceMap = {
                    zone: state.facets.zones,
                    location_code: state.facets.locations,
                    sector: state.facets.sectors,
                    brand: state.facets.brands,
                    cpu: state.facets.cpus,
                    gen: state.facets.gens,
                    condition: state.facets.conditions
                };

                if (fieldKey && facetSourceMap[fieldKey]) {
                    const entries = Object.entries(facetSourceMap[fieldKey]);
                    suggestions = entries
                        .filter(([k]) => k.toLowerCase().includes(partial))
                        .slice(0, 10)
                        .map(([k, count]) => {
                            const formatted = /\s/.test(k) ? `"${k}"` : k;
                            return {
                                insert: `${neg}${rawField}:${formatted}`,
                                label: `${neg}${rawField}:${formatted}`,
                                meta: `${count} rows`
                            };
                        });
                } else if (fieldKey === 'qty') {
                    suggestions = ['>0', '>=10', '>=20', '=0', '1..10'].map(v => ({
                        insert: `${neg}qty:${v}`, label: `${neg}qty:${v}`, meta: 'Quantity filter'
                    }));
                } else if (fieldKey === 'price') {
                    suggestions = ['>0', '=0', '<50', '20..100', '>=100'].map(v => ({
                        insert: `${neg}price:${v}`, label: `${neg}price:${v}`, meta: 'Price filter'
                    }));
                }
            } else if (forceShowPrefixes) {
                const needle = word.toLowerCase();
                suggestions = FIELD_PREFIX_HINTS
                    .filter(h => !needle || h.prefix.includes(needle))
                    .map(h => ({ insert: h.prefix, label: h.prefix, meta: h.desc, keepOpen: true }));
            }
        }

        if (suggestions.length === 0) {
            hideAutocomplete();
            return;
        }

        state.acItems = suggestions;
        state.acIndex = 0;
        state.acOpen = true;
        renderAutocomplete();
    }

    function renderAutocomplete() {
        if (!els.autocomplete) return;
        els.autocomplete.innerHTML = state.acItems.map((item, idx) => `
            <div class="sf-ac-item${idx === state.acIndex ? ' active' : ''}" role="option" data-ac-idx="${idx}" aria-selected="${idx === state.acIndex}">
                <span class="sf-ac-label">${escapeHtml(item.label)}</span>
                <span class="sf-ac-meta">${escapeHtml(item.meta)}</span>
            </div>
        `).join('');
        els.autocomplete.hidden = false;
        if (els.omnibox) els.omnibox.setAttribute('aria-expanded', 'true');
    }

    function hideAutocomplete() {
        state.acOpen = false;
        state.acItems = [];
        if (els.autocomplete) els.autocomplete.hidden = true;
        if (els.omnibox) els.omnibox.setAttribute('aria-expanded', 'false');
    }

    function acceptAutocompleteItem(idx) {
        const item = state.acItems[idx];
        if (!item || !els.omnibox || !state.acTokenRange) return;

        if (item.isCommand) {
            els.omnibox.value = item.insert;
            hideAutocomplete();
            executeSlashCommand(item.insert);
            return;
        }

        const val = els.omnibox.value;
        const { start, end } = state.acTokenRange;
        const suffix = item.keepOpen ? '' : ' ';
        const nextVal = val.slice(0, start) + item.insert + suffix + val.slice(end).trimStart();
        const nextPos = start + item.insert.length + suffix.length;

        els.omnibox.value = nextVal;
        els.omnibox.setSelectionRange(nextPos, nextPos);
        state.query = nextVal;
        updateOmniboxClearBtn();
        saveSessionState();

        if (item.keepOpen) {
            updateAutocomplete(false);
        } else {
            hideAutocomplete();
            applyFilterAndRender();
        }
    }

    /* =========================================================================
       CLIPBOARD (TSV) & CSV EXPORT (UTF-8 BOM)
       ========================================================================= */

    function copySelectionOrCellAsTSV() {
        const cols = getVisibleColumns().filter(c => c.key !== 'actions');
        let text = '';
        let msg = '';

        if (state.selectedIds.size > 0) {
            const rows = state.filtered.filter(it => state.selectedIds.has(it.id));
            const header = cols.map(c => c.label).join('\t');
            const lines = rows.map(it => cols.map(c => String(it[c.key] ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'));
            text = [header, ...lines].join('\n');
            msg = `Copied ${rows.length} rows as TSV (ready to paste into Excel/Sheets)`;
        } else if (state.activeRowIdx >= 0 && state.activeRowIdx < state.displayOrder.length) {
            const it = state.displayOrder[state.activeRowIdx];
            const col = getVisibleColumns()[state.activeColIdx];
            if (col && col.key !== 'actions') {
                text = String(it[col.key] ?? '');
                msg = `Copied ${col.label}: "${text}"`;
            }
        }

        if (!text) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => notify('success', msg)).catch(() => fallbackCopy(text, msg));
        } else {
            fallbackCopy(text, msg);
        }
    }

    function fallbackCopy(text, msg) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            notify('success', msg);
        } catch (_) {}
        document.body.removeChild(ta);
    }

    function exportCSV(onlySelected = false) {
        const rows = (onlySelected || state.selectedIds.size > 0)
            ? state.filtered.filter(it => state.selectedIds.has(it.id))
            : state.filtered;

        if (!rows.length) {
            notify('error', 'No rows available to export.');
            return;
        }

        const headers = ['Zone', 'Shelf', 'Sector', 'Brand', 'Model', 'Series', 'CPU', 'Gen', 'RAM', 'Storage', 'Battery', 'Condition', 'Qty', 'Price', 'Total', 'Notes', 'Updated'];
        const sanitize = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

        let csv = headers.map(sanitize).join(',') + '\n';
        rows.forEach(it => {
            csv += [
                it.zone, it.location_code, it.sector, it.brand, it.model,
                it.series, it.cpu, it.gen, it.ram, it.storage, it.battery,
                it.condition, it.qty, it.price.toFixed(2), it.total.toFixed(2),
                it.notes, it.updated_short
            ].map(sanitize).join(',') + '\n';
        });

        // Mandatory UTF-8 BOM for Microsoft Excel compatibility
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `IQAMetal_SmartFinder_${stamp}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        notify('success', `Exported ${rows.length.toLocaleString()} items to CSV.`);
    }

    /* =========================================================================
       COMBINED INVENTORY HUB BRIDGE (RAPID INTAKE, AUDIT SYNC, QUICK SELL)
       ========================================================================= */

    function getActiveItem() {
        if (state.activeRowIdx >= 0 && state.activeRowIdx < state.displayOrder.length) {
            return state.displayOrder[state.activeRowIdx] || null;
        }
        return null;
    }

    function openCombinedInventory(tab = 'intake') {
        if (typeof window.openInventoryModal !== 'function') return;
        const active = getActiveItem();
        const opts = {};
        if (active) {
            opts.locationCode = active.location_code || '';
            opts.sector = active.sector || 'Laptops';
            opts.auditSector = 'ALL';
        } else if (state.sectorFilter && state.sectorFilter !== 'ALL') {
            opts.sector = state.sectorFilter;
        }
        window.openInventoryModal(tab, opts);
    }

    async function quickDepleteOneUnit(itemId, btnEl) {
        const item = state.itemsById.get(itemId);
        if (!item) return;

        if (item.qty <= 1) {
            const ok = confirm(`Sell / remove the last unit of "${item.brand} ${item.model}" on Shelf ${item.location_code}?\n\nThis records 1 sold unit and removes the empty line from the shelf.`);
            if (!ok) return;
        }

        if (btnEl) btnEl.disabled = true;

        const fd = new FormData();
        fd.append('action', 'deplete_inventory_item');
        fd.append('csrf_token', getCsrfToken());
        fd.append('item_id', String(itemId));
        fd.append('delta', '-1');

        try {
            const res = await fetch(window.location.href, {
                method: 'POST',
                body: fd,
                credentials: 'same-origin',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || !json || json.success === false) {
                throw new Error(json?.message || 'Failed to sell/deplete item');
            }

            if (json.deleted) {
                state.items = state.items.filter(it => it.id !== itemId);
                state.itemsById.delete(itemId);
                state.selectedIds.delete(itemId);
                notify('info', `Recorded 1x ${item.brand} ${item.model} as SOLD (shelf line cleared).`);
            } else {
                item.qty = Number(json.new_quantity);
                item.total = Math.round(item.qty * item.price * 100) / 100;
                item._blob = buildSearchBlob(item);
                notify('success', `Sold 1x ${item.brand} ${item.model} (${item.qty} left on ${item.location_code}).`);
            }

            applyFilterAndRender({ preserveFocus: true, keepWindow: true, rebuildHeader: false });
            if (!json.deleted) flashCell(itemId, 'qty', 'saved');
        } catch (err) {
            console.error('[SmartFinder] Quick Deplete Error:', err);
            notify('error', err.message || 'Could not deplete item.');
        } finally {
            if (btnEl) btnEl.disabled = false;
        }
    }

    async function purgeSelectedRowsAsSold() {
        const ids = Array.from(state.selectedIds);
        if (ids.length === 0) return;

        let totalUnits = 0;
        ids.forEach(id => {
            const it = state.itemsById.get(id);
            if (it) totalUnits += it.qty;
        });

        const ok = confirm(`Mark ${ids.length} selected line(s) (${totalUnits.toLocaleString()} total units) as SOLD & remove from their shelves?\n\nAll selected items will be recorded in the sold log and deleted from active shelf stock.`);
        if (!ok) return;

        if (els.selPurge) {
            els.selPurge.disabled = true;
            els.selPurge.textContent = '⏳ Recording Sold...';
        }

        const fd = new FormData();
        fd.append('action', 'purge_inventory_items');
        fd.append('csrf_token', getCsrfToken());
        fd.append('item_ids', JSON.stringify(ids));

        try {
            const res = await fetch(window.location.href, {
                method: 'POST',
                body: fd,
                credentials: 'same-origin',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || !json || json.success === false) {
                throw new Error(json?.message || 'Batch purge failed');
            }

            state.selectedIds.clear();
            notify('success', `Recorded ${ids.length} line(s) (${totalUnits.toLocaleString()} units) as SOLD.`);
            await fetchInventory(false);
        } catch (err) {
            console.error('[SmartFinder] Batch Purge Error:', err);
            notify('error', err.message || 'Could not purge selected items.');
        } finally {
            if (els.selPurge) {
                els.selPurge.disabled = false;
                els.selPurge.textContent = '💸 Mark Sold & Purge';
            }
        }
    }

    /* =========================================================================
       UI PREFERENCES, POPOVERS & CONTROLS
       ========================================================================= */

    function setGroupBy(val) {
        state.groupBy = val;
        state.collapsedGroups.clear();
        if (els.groupSelect) els.groupSelect.value = val;
        try { localStorage.setItem(STORAGE_KEYS.groupBy, val); } catch (_) {}
        applyFilterAndRender();
    }

    function toggleDensity() {
        state.density = state.density === 'compact' ? 'comfortable' : 'compact';
        if (els.gridScroll) {
            els.gridScroll.classList.toggle('sf-density-compact', state.density === 'compact');
            els.gridScroll.classList.toggle('sf-density-comfortable', state.density === 'comfortable');
        }
        if (els.densityLabel) {
            els.densityLabel.textContent = state.density === 'compact' ? 'Compact' : 'Comfy';
        }
        try { localStorage.setItem(STORAGE_KEYS.density, state.density); } catch (_) {}
    }

    function toggleColFilters(force) {
        state.colFiltersVisible = typeof force === 'boolean' ? force : !state.colFiltersVisible;
        if (els.filterRow) els.filterRow.hidden = !state.colFiltersVisible;
        if (els.btnColFilters) {
            els.btnColFilters.classList.toggle('active', state.colFiltersVisible);
            els.btnColFilters.setAttribute('aria-pressed', String(state.colFiltersVisible));
        }
        if (state.colFiltersVisible && els.filterRow) {
            const firstIn = els.filterRow.querySelector('input');
            if (firstIn) firstIn.focus();
        }
    }

    function toggleZenMode(force) {
        state.zenMode = typeof force === 'boolean' ? force : !state.zenMode;
        if (els.panel) els.panel.classList.toggle('sf-zen-mode', state.zenMode);
        document.body.classList.toggle('sf-zen-active', state.zenMode);
        if (els.btnZen) {
            els.btnZen.classList.toggle('active', state.zenMode);
            els.btnZen.setAttribute('aria-pressed', String(state.zenMode));
        }
        if (els.zenLabel) els.zenLabel.textContent = state.zenMode ? 'Exit Zen' : 'Expand';
    }

    function openHelpModal() {
        if (els.helpModal) els.helpModal.hidden = false;
    }

    function closeHelpModal() {
        if (els.helpModal) els.helpModal.hidden = true;
    }

    function renderColumnsPopover() {
        if (!els.columnsList) return;
        els.columnsList.innerHTML = COLUMNS.filter(c => !c.alwaysVisible).map(c => `
            <label class="sf-col-opt">
                <input type="checkbox" data-toggle-col="${c.key}" ${state.visibleCols.has(c.key) ? 'checked' : ''}>
                <span>${escapeHtml(c.label)}</span>
            </label>
        `).join('');
    }

    function saveVisibleCols() {
        try { localStorage.setItem(STORAGE_KEYS.columns, JSON.stringify(Array.from(state.visibleCols))); } catch (_) {}
    }

    function saveSessionState() {
        try { sessionStorage.setItem(STORAGE_KEYS.query, state.query); } catch (_) {}
    }

    function updateOmniboxClearBtn() {
        if (els.omniboxClear) {
            els.omniboxClear.hidden = !state.query || state.query.trim() === '';
        }
    }

    function focusOmnibox() {
        if (!els.omnibox) return;
        els.omnibox.focus();
        els.omnibox.select();
    }

    function resetAll() {
        state.query = '';
        state.sectorFilter = 'ALL';
        state.quickFilters.clear();
        state.colFilters = {};
        state.sorts = [];
        if (els.omnibox) els.omnibox.value = '';
        updateOmniboxClearBtn();
        hideAutocomplete();

        if (els.sectorPills) {
            els.sectorPills.querySelectorAll('.sf-pill').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.sector === 'ALL');
            });
        }
        if (els.quickPills) {
            els.quickPills.querySelectorAll('.sf-pill').forEach(btn => btn.classList.remove('active'));
        }
        saveSessionState();
        applyFilterAndRender();
    }

    /* =========================================================================
       EVENT WIRING & INITIALIZATION
       ========================================================================= */

    function hydratePreferences() {
        try {
            const savedCols = JSON.parse(localStorage.getItem(STORAGE_KEYS.columns) || 'null');
            if (Array.isArray(savedCols) && savedCols.length > 0) {
                state.visibleCols = new Set(savedCols);
                COLUMNS.filter(c => c.alwaysVisible).forEach(c => state.visibleCols.add(c.key));
            }
            const savedDensity = localStorage.getItem(STORAGE_KEYS.density);
            if (savedDensity === 'comfortable' || savedDensity === 'compact') {
                state.density = savedDensity;
            }
            const savedGroup = localStorage.getItem(STORAGE_KEYS.groupBy);
            if (savedGroup) state.groupBy = savedGroup;

            const savedQuery = sessionStorage.getItem(STORAGE_KEYS.query);
            if (savedQuery) state.query = savedQuery;
        } catch (_) {}
    }

    function initSmartFinder() {
        const panel = document.getElementById('smart-finder-panel');
        if (!panel || state.initialized) return;
        state.initialized = true;

        els = {
            panel,
            headerPill: document.getElementById('sf-header-pill'),
            btnInventory: document.getElementById('sf-btn-inventory'),
            btnAudit: document.getElementById('sf-btn-audit'),
            groupSelect: document.getElementById('sf-group-select'),
            btnColFilters: document.getElementById('sf-btn-col-filters'),
            btnDensity: document.getElementById('sf-btn-density'),
            densityLabel: document.getElementById('sf-density-label'),
            btnColumns: document.getElementById('sf-btn-columns'),
            columnsPopover: document.getElementById('sf-columns-popover'),
            columnsList: document.getElementById('sf-columns-list'),
            btnColumnsReset: document.getElementById('sf-btn-columns-reset'),
            btnExport: document.getElementById('sf-btn-export'),
            btnZen: document.getElementById('sf-btn-zen'),
            zenLabel: document.getElementById('sf-zen-label'),
            btnHelp: document.getElementById('sf-btn-help'),
            omnibox: document.getElementById('sf-omnibox'),
            omniboxClear: document.getElementById('sf-omnibox-clear'),
            autocomplete: document.getElementById('sf-autocomplete'),
            activeTokens: document.getElementById('sf-active-tokens'),
            sectorPills: document.getElementById('sf-sector-pills'),
            quickPills: document.getElementById('sf-quick-pills'),
            btnResetAll: document.getElementById('sf-btn-reset-all'),
            selectionBar: document.getElementById('sf-selection-bar'),
            selectionSummary: document.getElementById('sf-selection-summary'),
            selCopy: document.getElementById('sf-sel-copy'),
            selExport: document.getElementById('sf-sel-export'),
            selPurge: document.getElementById('sf-sel-purge'),
            selClear: document.getElementById('sf-sel-clear'),
            gridScroll: document.getElementById('sf-grid-scroll'),
            headerRow: document.getElementById('sf-header-row'),
            filterRow: document.getElementById('sf-filter-row'),
            tbody: document.getElementById('sf-tbody'),
            windowBar: document.getElementById('sf-window-bar'),
            windowInfo: document.getElementById('sf-window-info'),
            btnLoadMore: document.getElementById('sf-btn-load-more'),
            btnShowAll: document.getElementById('sf-btn-show-all'),
            statusContext: document.getElementById('sf-status-context'),
            metricRows: document.getElementById('sf-metric-rows'),
            metricUnits: document.getElementById('sf-metric-units'),
            metricValue: document.getElementById('sf-metric-value'),
            btnUndo: document.getElementById('sf-btn-undo'),
            btnRedo: document.getElementById('sf-btn-redo'),
            btnRefresh: document.getElementById('sf-btn-refresh'),
            syncDot: document.getElementById('sf-sync-dot'),
            helpModal: document.getElementById('sf-help-modal'),
            helpClose: document.getElementById('sf-help-close')
        };

        hydratePreferences();

        if (els.gridScroll) {
            els.gridScroll.classList.toggle('sf-density-compact', state.density === 'compact');
            els.gridScroll.classList.toggle('sf-density-comfortable', state.density === 'comfortable');
        }
        if (els.densityLabel) els.densityLabel.textContent = state.density === 'compact' ? 'Compact' : 'Comfy';
        if (els.groupSelect) els.groupSelect.value = state.groupBy;
        if (els.omnibox && state.query) {
            els.omnibox.value = state.query;
            updateOmniboxClearBtn();
        }
        renderColumnsPopover();

        // --- Omnibox Events ---
        if (els.omnibox) {
            let debounceTimer = null;
            els.omnibox.addEventListener('input', () => {
                state.query = els.omnibox.value;
                updateOmniboxClearBtn();
                updateAutocomplete(false);
                saveSessionState();
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    if (!state.query.trim().startsWith('/')) {
                        applyFilterAndRender();
                    }
                }, 40);
            });

            els.omnibox.addEventListener('keydown', (e) => {
                if (e.ctrlKey && e.key === ' ') {
                    e.preventDefault();
                    updateAutocomplete(true);
                    return;
                }

                if (state.acOpen) {
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        state.acIndex = (state.acIndex + 1) % state.acItems.length;
                        renderAutocomplete();
                        return;
                    }
                    if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        state.acIndex = (state.acIndex - 1 + state.acItems.length) % state.acItems.length;
                        renderAutocomplete();
                        return;
                    }
                    if (e.key === 'Tab' || e.key === 'Enter') {
                        e.preventDefault();
                        acceptAutocompleteItem(state.acIndex);
                        return;
                    }
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        hideAutocomplete();
                        return;
                    }
                }

                if (e.key === 'Enter') {
                    const raw = els.omnibox.value.trim();
                    if (raw.startsWith('/')) {
                        e.preventDefault();
                        executeSlashCommand(raw);
                        return;
                    }
                    // Enter from omnibox drops directly into row 1 of the spreadsheet!
                    if (state.filtered.length > 0 && els.gridScroll) {
                        e.preventDefault();
                        state.activeRowIdx = 0;
                        state.activeColIdx = Math.min(state.activeColIdx, getVisibleColumns().length - 1);
                        els.gridScroll.focus();
                        applyActiveCellHighlight(true);
                    }
                } else if (e.key === 'ArrowDown') {
                    if (state.filtered.length > 0 && els.gridScroll) {
                        e.preventDefault();
                        state.activeRowIdx = 0;
                        els.gridScroll.focus();
                        applyActiveCellHighlight(true);
                    }
                } else if (e.key === 'Escape') {
                    if (els.omnibox.value) {
                        e.preventDefault();
                        clearOmniboxOnly();
                    } else {
                        els.omnibox.blur();
                        if (state.zenMode) toggleZenMode(false);
                    }
                }
            });

            els.omnibox.addEventListener('blur', () => {
                setTimeout(() => hideAutocomplete(), 150);
            });
        }

        if (els.omniboxClear) {
            els.omniboxClear.addEventListener('click', () => {
                clearOmniboxOnly();
                focusOmnibox();
            });
        }

        // Autocomplete click selection
        if (els.autocomplete) {
            els.autocomplete.addEventListener('mousedown', (e) => {
                const opt = e.target.closest('.sf-ac-item');
                if (opt) {
                    e.preventDefault();
                    acceptAutocompleteItem(parseInt(opt.dataset.acIdx, 10));
                }
            });
        }

        // Active token chip removal
        if (els.activeTokens) {
            els.activeTokens.addEventListener('click', (e) => {
                const rm = e.target.closest('.sf-chip-rm');
                if (!rm) return;
                const rawToken = rm.getAttribute('data-raw') || '';
                state.query = state.query
                    .replace(rawToken, '')
                    .replace(/\bOR\s+OR\b/g, 'OR')
                    .replace(/^\s*OR\b\s*|\s*\bOR\s*$/g, '')
                    .replace(/\s{2,}/g, ' ')
                    .trim();
                if (els.omnibox) els.omnibox.value = state.query;
                updateOmniboxClearBtn();
                saveSessionState();
                applyFilterAndRender({ rebuildHeader: false });
            });
        }

        // Sector & Quick Facet Pills
        if (els.sectorPills) {
            els.sectorPills.addEventListener('click', (e) => {
                const btn = e.target.closest('.sf-pill[data-sector]');
                if (!btn) return;
                state.sectorFilter = btn.dataset.sector;
                els.sectorPills.querySelectorAll('.sf-pill').forEach(b => b.classList.toggle('active', b === btn));
                applyFilterAndRender();
            });
        }

        if (els.quickPills) {
            els.quickPills.addEventListener('click', (e) => {
                const btn = e.target.closest('.sf-pill[data-quick]');
                if (!btn) return;
                const key = btn.dataset.quick;
                if (state.quickFilters.has(key)) {
                    state.quickFilters.delete(key);
                    btn.classList.remove('active');
                } else {
                    // Mutually exclusive in_stock vs zero_qty
                    if (key === 'in_stock') {
                        state.quickFilters.delete('zero_qty');
                        els.quickPills.querySelector('[data-quick="zero_qty"]')?.classList.remove('active');
                    } else if (key === 'zero_qty') {
                        state.quickFilters.delete('in_stock');
                        els.quickPills.querySelector('[data-quick="in_stock"]')?.classList.remove('active');
                    }
                    state.quickFilters.add(key);
                    btn.classList.add('active');
                }
                applyFilterAndRender();
            });
        }

        if (els.btnInventory) els.btnInventory.addEventListener('click', () => openCombinedInventory('intake'));
        if (els.btnAudit) els.btnAudit.addEventListener('click', () => openCombinedInventory('deplete'));
        if (els.btnResetAll) els.btnResetAll.addEventListener('click', resetAll);
        if (els.groupSelect) els.groupSelect.addEventListener('change', (e) => setGroupBy(e.target.value));
        if (els.btnColFilters) els.btnColFilters.addEventListener('click', () => toggleColFilters());
        if (els.btnDensity) els.btnDensity.addEventListener('click', toggleDensity);
        if (els.btnExport) els.btnExport.addEventListener('click', () => exportCSV(false));
        if (els.btnZen) els.btnZen.addEventListener('click', () => toggleZenMode());
        if (els.btnHelp) els.btnHelp.addEventListener('click', openHelpModal);
        if (els.helpClose) els.helpClose.addEventListener('click', closeHelpModal);
        if (els.helpModal) {
            els.helpModal.addEventListener('click', (e) => {
                if (e.target === els.helpModal) closeHelpModal();
            });
        }

        // Columns Popover
        if (els.btnColumns && els.columnsPopover) {
            els.btnColumns.addEventListener('click', (e) => {
                e.stopPropagation();
                const willOpen = els.columnsPopover.hidden;
                els.columnsPopover.hidden = !willOpen;
                els.btnColumns.setAttribute('aria-expanded', String(willOpen));
            });

            els.columnsList.addEventListener('change', (e) => {
                const cb = e.target.closest('input[data-toggle-col]');
                if (!cb) return;
                const key = cb.dataset.toggleCol;
                if (cb.checked) state.visibleCols.add(key);
                else state.visibleCols.delete(key);
                saveVisibleCols();
                applyFilterAndRender({ preserveFocus: true, keepWindow: true });
            });

            if (els.btnColumnsReset) {
                els.btnColumnsReset.addEventListener('click', () => {
                    state.visibleCols = new Set(COLUMNS.filter(c => c.defaultVisible || c.alwaysVisible).map(c => c.key));
                    saveVisibleCols();
                    renderColumnsPopover();
                    applyFilterAndRender({ preserveFocus: true, keepWindow: true });
                });
            }

            document.addEventListener('click', (e) => {
                if (!els.columnsPopover.hidden && !els.columnsPopover.contains(e.target) && e.target !== els.btnColumns) {
                    els.columnsPopover.hidden = true;
                    els.btnColumns.setAttribute('aria-expanded', 'false');
                }
            });
        }

        // Selection bar buttons
        if (els.selCopy) els.selCopy.addEventListener('click', copySelectionOrCellAsTSV);
        if (els.selExport) els.selExport.addEventListener('click', () => exportCSV(true));
        if (els.selPurge) els.selPurge.addEventListener('click', purgeSelectedRowsAsSold);
        if (els.selClear) {
            els.selClear.addEventListener('click', () => {
                state.selectedIds.clear();
                renderTableBody();
                updateSelectionBar();
            });
        }

        // Header sort click & inline column filter inputs
        if (els.headerRow) {
            els.headerRow.addEventListener('click', (e) => {
                const th = e.target.closest('th.sf-sortable');
                if (!th) return;
                toggleSortColumn(th.dataset.colKey, e.shiftKey);
            });
        }

        if (els.filterRow) {
            els.filterRow.addEventListener('input', (e) => {
                const inp = e.target.closest('.sf-col-filter-input');
                if (!inp) return;
                state.colFilters[inp.dataset.colKey] = inp.value;
                applyFilterAndRender({ preserveFocus: true, rebuildHeader: false });
            });
        }

        // Grid interactions (click cell, dblclick edit, checkbox, zone chip, group toggle)
        if (els.tbody) {
            els.tbody.addEventListener('click', (e) => {
                // Group collapse toggle
                const grpBtn = e.target.closest('.sf-group-toggle');
                if (grpBtn) {
                    const gName = grpBtn.getAttribute('data-group-toggle');
                    if (state.collapsedGroups.has(gName)) state.collapsedGroups.delete(gName);
                    else state.collapsedGroups.add(gName);
                    renderTableBody();
                    return;
                }

                // Zone pill quick filter or Shift+Click open zone
                const zChip = e.target.closest('.sf-zone-chip');
                if (zChip) {
                    e.stopPropagation();
                    const zName = zChip.getAttribute('data-filter-zone');
                    if (e.shiftKey) {
                        window.location.href = buildZoneUrl(zName, state.sectorFilter === 'ALL' ? 'Master' : state.sectorFilter);
                    } else {
                        applyQuickToken('zone', zName, false);
                    }
                    return;
                }

                // Row selection checkbox (supports Shift+Click range select)
                const cb = e.target.closest('.sf-row-check');
                if (cb) {
                    const id = parseInt(cb.dataset.id, 10);
                    const rowIdx = parseInt(cb.dataset.rowIdx, 10);
                    if (e.shiftKey && state.lastSelectedRowIdx >= 0) {
                        const lo = Math.min(state.lastSelectedRowIdx, rowIdx);
                        const hi = Math.max(state.lastSelectedRowIdx, rowIdx);
                        for (let r = lo; r <= hi; r++) {
                            const it = state.displayOrder[r];
                            if (it) {
                                if (cb.checked) state.selectedIds.add(it.id);
                                else state.selectedIds.delete(it.id);
                            }
                        }
                    } else {
                        if (cb.checked) state.selectedIds.add(id);
                        else state.selectedIds.delete(id);
                    }
                    state.lastSelectedRowIdx = rowIdx;
                    renderTableBody();
                    applyActiveCellHighlight(false);
                    updateSelectionBar();
                    return;
                }

                // Clickable Shelf badge -> opens Shelf Audit & Sync for that exact shelf!
                const shelfBtn = e.target.closest('.sf-shelf-btn');
                if (shelfBtn) {
                    e.stopPropagation();
                    const shelfCode = shelfBtn.getAttribute('data-audit-shelf');
                    if (shelfCode && typeof openInventoryModal === 'function') {
                        openInventoryModal('deplete', { locationCode: shelfCode, auditSector: 'ALL' });
                    }
                    return;
                }

                // Row quick-action: Clone into Rapid Inbound Intake
                const cloneIntakeBtn = e.target.closest('[data-clone-intake]');
                if (cloneIntakeBtn) {
                    e.stopPropagation();
                    const id = parseInt(cloneIntakeBtn.getAttribute('data-clone-intake'), 10);
                    const it = state.itemsById.get(id);
                    if (it && typeof openInventoryModal === 'function') {
                        openInventoryModal('intake', { locationCode: it.location_code, sector: it.sector, prefill: it });
                    }
                    return;
                }

                // Row quick-action: Quick -1 Sell / Deplete
                const depleteBtn = e.target.closest('[data-quick-deplete]');
                if (depleteBtn) {
                    e.stopPropagation();
                    const id = parseInt(depleteBtn.getAttribute('data-quick-deplete'), 10);
                    quickDepleteOneUnit(id, depleteBtn);
                    return;
                }

                // Ignore clicks on open link or active inline editor
                if (e.target.closest('.sf-open-link') || e.target.closest('.sf-inline-editor')) return;

                const td = e.target.closest('td[data-row-idx][data-col-idx]');
                if (td) {
                    state.activeRowIdx = parseInt(td.dataset.rowIdx, 10);
                    state.activeColIdx = parseInt(td.dataset.colIdx, 10);
                    if (els.gridScroll) els.gridScroll.focus({ preventScroll: true });
                    applyActiveCellHighlight(false);
                }
            });

            els.tbody.addEventListener('dblclick', (e) => {
                const td = e.target.closest('td.sf-editable[data-row-idx][data-col-idx]');
                if (!td) return;
                state.activeRowIdx = parseInt(td.dataset.rowIdx, 10);
                state.activeColIdx = parseInt(td.dataset.colIdx, 10);
                applyActiveCellHighlight(false);
                startEditActiveCell();
            });
        }

        // Grid keyboard navigation
        if (els.gridScroll) {
            els.gridScroll.addEventListener('keydown', handleGridKeydown);

            // Auto-expand rendered window smoothly when scrolling near bottom
            els.gridScroll.addEventListener('scroll', () => {
                if (state.renderedLimit >= state.displayOrder.length) return;
                const remaining = els.gridScroll.scrollHeight - els.gridScroll.scrollTop - els.gridScroll.clientHeight;
                if (remaining < 240) {
                    state.renderedLimit = Math.min(state.displayOrder.length, state.renderedLimit + state.renderChunk);
                    renderTableBody();
                    applyActiveCellHighlight(false);
                }
            });
        }

        if (els.btnLoadMore) {
            els.btnLoadMore.addEventListener('click', () => {
                state.renderedLimit = Math.min(state.displayOrder.length, state.renderedLimit + state.renderChunk);
                renderTableBody();
                applyActiveCellHighlight(false);
            });
        }
        if (els.btnShowAll) {
            els.btnShowAll.addEventListener('click', () => {
                state.renderedLimit = state.displayOrder.length;
                renderTableBody();
                applyActiveCellHighlight(false);
            });
        }

        // Undo / Redo / Refresh buttons
        if (els.btnUndo) els.btnUndo.addEventListener('click', performUndo);
        if (els.btnRedo) els.btnRedo.addEventListener('click', performRedo);
        if (els.btnRefresh) els.btnRefresh.addEventListener('click', () => fetchInventory(false));

        // Global Keyboard Shortcuts (Active on /app/orders/index.php?view=warehouse)
        document.addEventListener('keydown', (e) => {
            const tag = document.activeElement ? document.activeElement.tagName : '';
            const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

            // Close Help Modal on Esc
            if (e.key === 'Escape' && els.helpModal && !els.helpModal.hidden) {
                e.preventDefault();
                closeHelpModal();
                return;
            }

            // Alt+I -> Open Unified Warehouse Inventory & Smart Intake
            if (e.altKey && e.key.toLowerCase() === 'i') {
                e.preventDefault();
                openCombinedInventory('intake');
                return;
            }

            // Alt+Z -> Toggle Zen mode
            if (e.altKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                toggleZenMode();
                return;
            }

            // Alt+F -> Toggle Column Filters
            if (e.altKey && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                toggleColFilters();
                return;
            }

            // ? -> Open Shortcuts Modal (when not typing in an input)
            if (e.key === '?' && !inInput) {
                e.preventDefault();
                if (els.helpModal && !els.helpModal.hidden) closeHelpModal();
                else openHelpModal();
                return;
            }

            // / or Ctrl+K -> Focus Smart Finder Omnibox
            if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !inInput)) {
                if (!document.getElementById('wh-search')) {
                    e.preventDefault();
                    focusOmnibox();
                }
            }
        });

        // Initial Data Load + Live SSE
        fetchInventory(false);
        initRealtimeSSE();
    }

    // Expose public API for retry/reset triggers, Inventory Hub integration & debugging
    window.SmartFinder = {
        init: initSmartFinder,
        refresh: () => fetchInventory(false),
        resetAll,
        focusOmnibox,
        exportCSV,
        getActiveItem,
        openInventory: openCombinedInventory
    };

    window.initWarehouseSmartFinder = initSmartFinder;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSmartFinder);
    } else {
        initSmartFinder();
    }
})(window, document);
