'use strict';

window.QuoteGrid = (() => {
    const STORAGE_KEY = 'b2b_pricing_grid_rows_v1';
    const PENDING_GRID_KEY = 'b2b_pricing_pending_grid_items_v1';
    const STR_THRESHOLD = Number(window.__PRICING_GRID_CONFIG__?.strSlowMoverThreshold ?? 15);

    let nextId = 1;
    let rows = [];
    let lastSummary = null;
    let activeDrawerRowId = null;
    let calcTimer = null;
    let calcRequestSeq = 0;

    // Autocomplete state
    let acTimer = null;
    let acSeq = 0;
    let acActiveInput = null;
    let acActiveRowId = null;
    let acItems = [];
    let acSelectedIndex = -1;

    const tbody = document.getElementById('quote-grid-tbody');
    const elTotalUnits = document.getElementById('sum-total-units');
    const elTierBadge = document.getElementById('sum-tier-badge');
    const elGrandTotal = document.getElementById('sum-grand-total');
    const elUpsellBanner = document.getElementById('grid-upsell-banner');

    const pasteInput = document.getElementById('paste-research-input');
    const pasteSaveCb = document.getElementById('paste-save-db');
    const btnPasteParse = document.getElementById('btn-paste-parse');

    const btnAddRow = document.getElementById('btn-add-row');
    const btnClearGrid = document.getElementById('btn-clear-grid');
    const btnCopyTsv = document.getElementById('btn-copy-tsv');
    const btnCopyText = document.getElementById('btn-copy-text');
    const btnExportCsv = document.getElementById('btn-export-csv');

    const drawer = document.getElementById('trace-drawer');
    const drawerBackdrop = document.getElementById('trace-drawer-backdrop');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');
    const elDrawerTitle = document.getElementById('drawer-model-title');
    const elDrawerSubtitle = document.getElementById('drawer-subtitle');
    const elDrawerUnitPrice = document.getElementById('drawer-unit-price');
    const elDrawerLineTotal = document.getElementById('drawer-line-total');
    const elDrawerFloorNote = document.getElementById('drawer-floor-note');
    const elDrawerQtyNote = document.getElementById('drawer-qty-note');
    const elDrawerStrBox = document.getElementById('drawer-str-box');
    const elDrawerStrValue = document.getElementById('drawer-str-value');
    const elDrawerStrNote = document.getElementById('drawer-str-note');
    const elDrawerTraceTbody = document.getElementById('drawer-trace-tbody');

    // Floating autocomplete menu attached to body so table overflow never clips it
    const acMenu = document.createElement('div');
    acMenu.id = 'model-autocomplete-menu';
    acMenu.className = 'autocomplete-menu hidden';
    acMenu.setAttribute('role', 'listbox');
    document.body.appendChild(acMenu);

    function createRowData(prefill = {}) {
        const id = `r${nextId++}`;
        return {
            row_id: id,
            model_name: String(prefill.model_name ?? prefill.search_query ?? ''),
            retail_baseline: prefill.retail_baseline !== undefined && prefill.retail_baseline !== '' ? Number(prefill.retail_baseline) : '',
            sell_through_rate: prefill.sell_through_rate !== undefined && prefill.sell_through_rate !== '' && prefill.sell_through_rate !== null
                ? Number(prefill.sell_through_rate)
                : '',
            device_type: prefill.device_type || 'Laptop',
            screen_tier: prefill.screen_tier || 'Medium',
            is_barebones_baseline: Boolean(prefill.is_barebones_baseline ?? false),
            untested: prefill.untested !== undefined ? Boolean(prefill.untested) : true,
            no_ram: prefill.no_ram !== undefined ? Boolean(prefill.no_ram) : true,
            no_ssd: prefill.no_ssd !== undefined ? Boolean(prefill.no_ssd) : true,
            dedicated_gpu: Boolean(prefill.dedicated_gpu ?? false),
            feature_touchscreen: Boolean(prefill.feature_touchscreen ?? false),
            feature_2in1_x360: Boolean(prefill.feature_2in1_x360 ?? false),
            feature_rgb: Boolean(prefill.feature_rgb ?? false),
            qty: prefill.qty !== undefined && prefill.qty !== '' ? Math.max(1, parseInt(prefill.qty, 10) || 1) : 1,
            _calc: null,
        };
    }

    function persistRows() {
        try {
            const clean = rows.map(({ _calc, ...rest }) => rest);
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        } catch (err) {
            // Ignore storage quota errors
        }
    }

    function loadPersistedRows() {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed) || parsed.length === 0) return null;
            return parsed.map((item) => createRowData(item));
        } catch (err) {
            return null;
        }
    }

    function buildRowElement(row, index) {
        const tr = document.createElement('tr');
        tr.className = 'grid-row';
        tr.dataset.rowId = row.row_id;
        if (row.is_barebones_baseline) {
            tr.classList.add('row-barebones');
        }

        const isSlowStr = row.sell_through_rate !== '' && Number(row.sell_through_rate) < STR_THRESHOLD;

        tr.innerHTML = `
            <td class="col-center mono row-num">${index + 1}</td>
            <td class="cell-input">
                <input
                    type="number"
                    class="grid-input grid-input-num grid-input-qty mono"
                    data-field="qty"
                    step="1"
                    min="0"
                    value="${row.qty}"
                >
            </td>
            <td class="col-right mono cell-unit-price">
                <span class="unit-price-val">$0.00</span>
                <span class="floor-tag hidden" title="Minimum price floor applied">FLOOR</span>
            </td>
            <td class="cell-input">
                <input
                    type="text"
                    class="grid-input grid-input-model"
                    data-field="model_name"
                    placeholder="e.g. Dell Latitude 5310 i5"
                    value="${escapeHtml(row.model_name)}"
                >
            </td>
            <td class="cell-input">
                <input
                    type="number"
                    class="grid-input grid-input-num mono"
                    data-field="retail_baseline"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value="${row.retail_baseline === '' ? '' : Number(row.retail_baseline).toFixed(2)}"
                >
            </td>
            <td class="cell-input">
                <input
                    type="number"
                    class="grid-input grid-input-num mono ${isSlowStr ? 'input-slow-str' : ''}"
                    data-field="sell_through_rate"
                    step="0.1"
                    min="0"
                    max="100"
                    placeholder="—"
                    value="${row.sell_through_rate === '' ? '' : row.sell_through_rate}"
                >
            </td>
            <td class="cell-input">
                <select class="grid-select" data-field="device_type">
                    <option value="Laptop" ${row.device_type === 'Laptop' ? 'selected' : ''}>Laptop</option>
                    <option value="Chromebook" ${row.device_type === 'Chromebook' ? 'selected' : ''}>Chromebook</option>
                    <option value="Toughbook" ${row.device_type === 'Toughbook' ? 'selected' : ''}>Toughbook</option>
                </select>
            </td>
            <td class="cell-input">
                <select class="grid-select" data-field="screen_tier">
                    <option value="Small" ${row.screen_tier === 'Small' ? 'selected' : ''}>Small</option>
                    <option value="Medium" ${row.screen_tier === 'Medium' ? 'selected' : ''}>Medium</option>
                    <option value="Large" ${row.screen_tier === 'Large' ? 'selected' : ''}>Large</option>
                </select>
            </td>
            <td class="col-center cell-check">
                <input type="checkbox" data-field="is_barebones_baseline" ${row.is_barebones_baseline ? 'checked' : ''} title="Already barebones baseline (bypasses Untested, No RAM, No SSD)">
            </td>
            <td class="col-center cell-check cell-bypassable">
                <input type="checkbox" data-field="untested" ${row.untested ? 'checked' : ''} title="Untested unit (good screen)">
            </td>
            <td class="col-center cell-check cell-bypassable">
                <input type="checkbox" data-field="no_ram" ${row.no_ram ? 'checked' : ''} title="Missing RAM">
            </td>
            <td class="col-center cell-check cell-bypassable">
                <input type="checkbox" data-field="no_ssd" ${row.no_ssd ? 'checked' : ''} title="Missing SSD">
            </td>
            <td class="col-center cell-check">
                <input type="checkbox" data-field="dedicated_gpu" ${row.dedicated_gpu ? 'checked' : ''} title="Dedicated GPU">
            </td>
            <td class="col-center cell-features">
                <label class="feat-pill" title="Touchscreen">
                    <input type="checkbox" data-field="feature_touchscreen" ${row.feature_touchscreen ? 'checked' : ''}>
                    <span>T</span>
                </label>
                <label class="feat-pill" title="2-in-1 / x360">
                    <input type="checkbox" data-field="feature_2in1_x360" ${row.feature_2in1_x360 ? 'checked' : ''}>
                    <span>2in1</span>
                </label>
                <label class="feat-pill" title="Premium build / high-end chassis">
                    <input type="checkbox" data-field="feature_rgb" ${row.feature_rgb ? 'checked' : ''}>
                    <span>Premium</span>
                </label>
            </td>
            <td class="col-right mono cell-line-total">$0.00</td>
            <td class="col-center cell-actions">
                <button type="button" class="icon-btn icon-btn-math" data-action="trace" title="Inspect step-by-step math">?</button>
                <button type="button" class="icon-btn" data-action="duplicate" title="Duplicate row">⧉</button>
                <button type="button" class="icon-btn icon-btn-del" data-action="delete" title="Remove row">×</button>
            </td>
        `;

        return tr;
    }

    function renderAllRows() {
        tbody.innerHTML = '';
        rows.forEach((row, idx) => {
            tbody.appendChild(buildRowElement(row, idx));
        });
    }

    function renumberRows() {
        const trs = tbody.querySelectorAll('tr.grid-row');
        trs.forEach((tr, idx) => {
            const numCell = tr.querySelector('.row-num');
            if (numCell) numCell.textContent = String(idx + 1);
        });
    }

    function addRow(prefill = {}, focusModel = true) {
        const row = createRowData(prefill);
        rows.push(row);
        const tr = buildRowElement(row, rows.length - 1);
        tbody.appendChild(tr);
        persistRows();
        scheduleCalculate();

        if (focusModel) {
            const modelInput = tr.querySelector('input[data-field="model_name"]');
            if (modelInput) modelInput.focus();
        }
        return row;
    }

    function duplicateRow(rowId) {
        const idx = rows.findIndex((r) => r.row_id === rowId);
        if (idx === -1) return;
        const src = rows[idx];
        const copy = createRowData({
            ...src,
            row_id: undefined,
        });
        rows.splice(idx + 1, 0, copy);
        const newTr = buildRowElement(copy, idx + 1);
        const srcTr = tbody.querySelector(`tr[data-row-id="${rowId}"]`);
        if (srcTr && srcTr.nextSibling) {
            tbody.insertBefore(newTr, srcTr.nextSibling);
        } else {
            tbody.appendChild(newTr);
        }
        renumberRows();
        persistRows();
        scheduleCalculate();

        const modelInput = newTr.querySelector('input[data-field="model_name"]');
        if (modelInput) {
            modelInput.focus();
            modelInput.select();
        }
    }

    function deleteRow(rowId) {
        const idx = rows.findIndex((r) => r.row_id === rowId);
        if (idx === -1) return;
        rows.splice(idx, 1);
        const tr = tbody.querySelector(`tr[data-row-id="${rowId}"]`);
        if (tr) tr.remove();

        if (activeDrawerRowId === rowId) {
            closeTraceDrawer();
        }

        if (rows.length === 0) {
            addRow({}, true);
            return;
        }

        renumberRows();
        persistRows();
        scheduleCalculate();
    }

    function clearGrid() {
        const hasContent = rows.some((r) => r.model_name.trim() !== '' || Number(r.retail_baseline || 0) > 0);
        if (hasContent && !window.confirm('Clear all rows from the pricing grid?')) {
            return;
        }
        rows = [];
        activeDrawerRowId = null;
        closeTraceDrawer();
        sessionStorage.removeItem(STORAGE_KEY);
        renderAllRows();
        addRow({}, true);
    }

    function scheduleCalculate() {
        clearTimeout(calcTimer);
        calcTimer = setTimeout(runCalculate, 70);
    }

    async function runCalculate() {
        const seq = ++calcRequestSeq;

        // Only send rows that have a retail baseline > 0 OR model text; blank rows still get $0.00 cleanly
        const apiItems = rows.map((r) => ({
            row_id: r.row_id,
            model_name: r.model_name,
            retail_baseline: r.retail_baseline === '' ? 0 : Number(r.retail_baseline),
            sell_through_rate: r.sell_through_rate === '' ? null : Number(r.sell_through_rate),
            device_type: r.device_type,
            screen_tier: r.screen_tier,
            is_barebones_baseline: r.is_barebones_baseline,
            untested: r.untested,
            no_ram: r.no_ram,
            no_ssd: r.no_ssd,
            dedicated_gpu: r.dedicated_gpu,
            feature_touchscreen: r.feature_touchscreen,
            feature_2in1_x360: r.feature_2in1_x360,
            feature_rgb: r.feature_rgb,
            // Don't let an empty scratch row with $0 retail inflate order volume tier
            qty: (r.retail_baseline === '' || Number(r.retail_baseline) <= 0) && r.model_name.trim() === ''
                ? 0
                : Math.max(0, parseInt(r.qty, 10) || 0),
        }));

        try {
            const res = await window.PricingApi.calculateQuote(apiItems);
            if (seq !== calcRequestSeq) return; // Discard stale out-of-order response

            const quote = res.quote;
            lastSummary = quote.summary;

            const byRowId = new Map();
            for (const item of quote.items) {
                byRowId.set(item.row_id, item);
            }

            for (const row of rows) {
                const calc = byRowId.get(row.row_id) || null;
                row._calc = calc;
                updateRowOutputCells(row, calc);
            }

            updateSummaryBar(quote.summary);

            if (activeDrawerRowId) {
                const activeRow = rows.find((r) => r.row_id === activeDrawerRowId);
                if (activeRow && activeRow._calc) {
                    renderTraceDrawer(activeRow);
                }
            }
        } catch (err) {
            window.PricingApi.showToast(`Calculation error: ${err.message}`, 'error');
        }
    }

    function updateRowOutputCells(row, calc) {
        const tr = tbody.querySelector(`tr[data-row-id="${row.row_id}"]`);
        if (!tr) return;

        const unitEl = tr.querySelector('.unit-price-val');
        const floorEl = tr.querySelector('.floor-tag');
        const totalEl = tr.querySelector('.cell-line-total');

        const isBlankRow = (row.retail_baseline === '' || Number(row.retail_baseline) <= 0) && row.model_name.trim() === '';

        if (!calc || isBlankRow) {
            if (unitEl) unitEl.textContent = '$0.00';
            if (floorEl) floorEl.classList.add('hidden');
            if (totalEl) totalEl.textContent = '$0.00';
            tr.classList.remove('row-floor-hit');
            return;
        }

        if (unitEl) unitEl.textContent = formatMoney(calc.unit_price);
        if (floorEl) floorEl.classList.toggle('hidden', !calc.floor_applied);
        if (totalEl) totalEl.textContent = formatMoney(calc.line_total);
        tr.classList.toggle('row-floor-hit', Boolean(calc.floor_applied));
    }

    function updateSummaryBar(summary) {
        if (!summary) return;
        elTotalUnits.textContent = Number(summary.total_units || 0).toLocaleString('en-US');
        elGrandTotal.textContent = formatMoney(summary.grand_total || 0);

        elTierBadge.textContent = summary.active_tier_label || 'Standard';
        elTierBadge.className = 'tier-badge';
        if (summary.active_tier_key === 'tier_3') {
            elTierBadge.classList.add('tier-3');
        } else if (summary.active_tier_key === 'tier_2') {
            elTierBadge.classList.add('tier-2');
        } else {
            elTierBadge.classList.add('tier-1');
        }

        if (summary.total_units > 0 && summary.units_to_next_tier > 0 && summary.next_tier_label) {
            const savingsStr = summary.estimated_next_tier_savings > 0
                ? ` — unlocks ~${formatMoney(summary.estimated_next_tier_savings)} savings on current units`
                : '';
            elUpsellBanner.innerHTML = `<strong>Next Volume Tier:</strong> Order Total is <strong>${summary.total_units.toLocaleString('en-US')} units</strong> — add <strong>${summary.units_to_next_tier.toLocaleString('en-US')} more</strong> to unlock <strong>${escapeHtml(summary.next_tier_label)}</strong>${escapeHtml(savingsStr)}.`;
            elUpsellBanner.classList.remove('hidden');
        } else {
            elUpsellBanner.classList.add('hidden');
        }
    }

    function openTraceDrawer(rowId) {
        const row = rows.find((r) => r.row_id === rowId);
        if (!row) return;
        activeDrawerRowId = rowId;
        renderTraceDrawer(row);
        drawer.classList.remove('hidden');
        drawerBackdrop.classList.remove('hidden');
    }

    function renderTraceDrawer(row) {
        const calc = row._calc;
        elDrawerTitle.textContent = row.model_name.trim() || 'Unnamed Unit';
        elDrawerSubtitle.textContent = `${row.device_type} • ${row.screen_tier} Screen • ${window.QuoteClipboard.buildSpecsSummary(row)}`;

        const rawStr = (calc && calc.sell_through_rate !== null && calc.sell_through_rate !== undefined)
            ? calc.sell_through_rate
            : row.sell_through_rate;
        const hasStr = rawStr !== '' && rawStr !== null && rawStr !== undefined && !Number.isNaN(Number(rawStr));

        if (elDrawerStrBox && elDrawerStrValue && elDrawerStrNote) {
            elDrawerStrBox.classList.remove('kpi-str-warn', 'kpi-str-good');
            if (hasStr) {
                const strNum = Number(rawStr);
                elDrawerStrValue.textContent = `${strNum.toFixed(1)}%`;
                if (strNum < STR_THRESHOLD) {
                    elDrawerStrBox.classList.add('kpi-str-warn');
                    elDrawerStrNote.textContent = `Slow mover (< ${STR_THRESHOLD}% threshold)`;
                } else {
                    elDrawerStrBox.classList.add('kpi-str-good');
                    elDrawerStrNote.textContent = `Healthy velocity (≥ ${STR_THRESHOLD}% threshold)`;
                }
            } else {
                elDrawerStrValue.textContent = '—';
                elDrawerStrNote.textContent = 'Not entered (no velocity adjustment)';
            }
        }

        if (!calc) {
            elDrawerUnitPrice.textContent = '$0.00';
            elDrawerLineTotal.textContent = '$0.00';
            elDrawerFloorNote.textContent = '';
            elDrawerQtyNote.textContent = '';
            elDrawerTraceTbody.innerHTML = '<tr><td colspan="3" class="muted-cell">Enter a Retail $ to view math trace.</td></tr>';
            return;
        }

        elDrawerUnitPrice.textContent = formatMoney(calc.unit_price);
        elDrawerLineTotal.textContent = formatMoney(calc.line_total);
        elDrawerFloorNote.textContent = calc.floor_applied
            ? 'Minimum price floor applied'
            : `Retail baseline: ${formatMoney(calc.retail_baseline)}`;
        elDrawerQtyNote.textContent = `${calc.qty} units • ${lastSummary?.active_tier_label || 'Standard'}`;

        elDrawerTraceTbody.innerHTML = calc.breakdown.map((step) => {
            const isFloor = step.step === 'Floor';
            return `
                <tr class="${isFloor ? 'trace-row-floor' : ''}">
                    <td>
                        <span class="trace-step-tag">${escapeHtml(step.step)}</span>
                        <span class="trace-step-name">${escapeHtml(step.label)}</span>
                    </td>
                    <td class="col-right mono">${escapeHtml(step.effect)}</td>
                    <td class="col-right mono">${formatMoney(step.running_price)}</td>
                </tr>
            `;
        }).join('');
    }

    function closeTraceDrawer() {
        activeDrawerRowId = null;
        drawer.classList.add('hidden');
        drawerBackdrop.classList.add('hidden');
    }

    function isRowEmpty(row) {
        return String(row.model_name || '').trim() === ''
            && (row.retail_baseline === '' || Number(row.retail_baseline) <= 0);
    }

    function applyResearchRecordToRow(rowId, rec, focusQty = false) {
        const idx = rows.findIndex((r) => r.row_id === rowId);
        if (idx === -1) return;

        const row = rows[idx];
        row.model_name = String(rec.search_query ?? rec.model_name ?? '');
        row.retail_baseline = rec.avg_sold_price !== undefined ? Number(rec.avg_sold_price) : Number(rec.retail_baseline || 0);
        row.sell_through_rate = rec.sell_through_rate !== undefined && rec.sell_through_rate !== null && rec.sell_through_rate !== ''
            ? Number(rec.sell_through_rate)
            : '';
        row.device_type = rec.device_type || 'Laptop';
        row.screen_tier = rec.screen_tier || 'Medium';
        row.is_barebones_baseline = Boolean(Number(rec.is_barebones_baseline ?? 0) === 1 || rec.is_barebones_baseline === true);
        if (rec.qty !== undefined && rec.qty !== '' && rec.qty !== null) {
            row.qty = Math.max(1, parseInt(rec.qty, 10) || 1);
        }
        if (rec.untested !== undefined) row.untested = Boolean(rec.untested);
        if (rec.no_ram !== undefined) row.no_ram = Boolean(rec.no_ram);
        if (rec.no_ssd !== undefined) row.no_ssd = Boolean(rec.no_ssd);
        if (rec.dedicated_gpu !== undefined) row.dedicated_gpu = Boolean(rec.dedicated_gpu);
        if (rec.feature_touchscreen !== undefined) row.feature_touchscreen = Boolean(rec.feature_touchscreen);
        if (rec.feature_2in1_x360 !== undefined) row.feature_2in1_x360 = Boolean(rec.feature_2in1_x360);
        if (rec.feature_rgb !== undefined) row.feature_rgb = Boolean(rec.feature_rgb);

        const oldTr = tbody.querySelector(`tr[data-row-id="${rowId}"]`);
        const newTr = buildRowElement(row, idx);
        if (oldTr) {
            oldTr.replaceWith(newTr);
        }

        persistRows();
        scheduleCalculate();

        if (focusQty) {
            const qtyInput = newTr.querySelector('input[data-field="qty"]');
            if (qtyInput) {
                qtyInput.focus();
                qtyInput.select();
            }
        }
    }

    function addOrFillResearchRecords(records) {
        let lastAddedTr = null;
        for (const rec of records) {
            const prefill = {
                model_name: rec.search_query ?? rec.model_name ?? '',
                retail_baseline: rec.avg_sold_price ?? rec.retail_baseline ?? '',
                sell_through_rate: rec.sell_through_rate ?? '',
                device_type: rec.device_type || 'Laptop',
                screen_tier: rec.screen_tier || 'Medium',
                is_barebones_baseline: Number(rec.is_barebones_baseline ?? 0) === 1 || rec.is_barebones_baseline === true,
                qty: rec.qty ?? 1,
                ...(rec.untested !== undefined ? { untested: Boolean(rec.untested) } : {}),
                ...(rec.no_ram !== undefined ? { no_ram: Boolean(rec.no_ram) } : {}),
                ...(rec.no_ssd !== undefined ? { no_ssd: Boolean(rec.no_ssd) } : {}),
                ...(rec.dedicated_gpu !== undefined ? { dedicated_gpu: Boolean(rec.dedicated_gpu) } : {}),
                ...(rec.feature_touchscreen !== undefined ? { feature_touchscreen: Boolean(rec.feature_touchscreen) } : {}),
                ...(rec.feature_2in1_x360 !== undefined ? { feature_2in1_x360: Boolean(rec.feature_2in1_x360) } : {}),
                ...(rec.feature_rgb !== undefined ? { feature_rgb: Boolean(rec.feature_rgb) } : {}),
            };

            if (rows.length === 1 && isRowEmpty(rows[0])) {
                applyResearchRecordToRow(rows[0].row_id, prefill, false);
                lastAddedTr = tbody.querySelector(`tr[data-row-id="${rows[0].row_id}"]`);
            } else {
                const newRow = addRow(prefill, false);
                lastAddedTr = tbody.querySelector(`tr[data-row-id="${newRow.row_id}"]`);
            }
        }

        if (lastAddedTr) {
            const qtyInput = lastAddedTr.querySelector('input[data-field="qty"]');
            if (qtyInput) {
                qtyInput.focus();
                qtyInput.select();
            }
        }
    }

    async function handlePasteIngest() {
        if (!pasteInput) return;
        const rawText = pasteInput.value.trim();
        if (rawText === '') {
            pasteInput.focus();
            return;
        }

        const saveToDb = pasteSaveCb ? pasteSaveCb.checked : true;
        if (btnPasteParse) btnPasteParse.disabled = true;

        try {
            const res = await window.PricingApi.ingestResearch(rawText, saveToDb);
            const records = res.records || [];
            if (records.length === 0) {
                window.PricingApi.showToast('No usable research rows found in pasted text.', 'error');
                return;
            }

            addOrFillResearchRecords(records);
            pasteInput.value = '';
            const dbNote = res.saved ? ' (saved to DB)' : ' (grid only)';
            window.PricingApi.showToast(`Added ${records.length} row(s) from pasted research${dbNote}.`, 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        } finally {
            if (btnPasteParse) btnPasteParse.disabled = false;
        }
    }

    // --- Saved Model Autocomplete ---
    function hideAutocomplete() {
        acMenu.classList.add('hidden');
        acMenu.innerHTML = '';
        acItems = [];
        acSelectedIndex = -1;
        acActiveInput = null;
        acActiveRowId = null;
    }

    function positionAutocomplete(inputEl) {
        const rect = inputEl.getBoundingClientRect();
        const width = Math.max(rect.width, 340);
        acMenu.style.top = `${rect.bottom + window.scrollY + 2}px`;
        acMenu.style.left = `${rect.left + window.scrollX}px`;
        acMenu.style.width = `${width}px`;
    }

    function renderAutocompleteMenu() {
        if (!acActiveInput || acItems.length === 0) {
            hideAutocomplete();
            return;
        }

        positionAutocomplete(acActiveInput);
        acMenu.innerHTML = acItems.map((m, idx) => {
            const stale = m.is_stale ? '<span class="ac-stale">Stale</span>' : '';
            const bare = Number(m.is_barebones_baseline) === 1 ? ' • Barebones' : '';
            return `
                <div class="ac-item ${idx === acSelectedIndex ? 'ac-active' : ''}" data-ac-index="${idx}" role="option">
                    <div class="ac-main">
                        <span class="ac-query">${escapeHtml(m.search_query)}</span>
                        ${stale}
                    </div>
                    <div class="ac-meta mono">
                        <strong>${formatMoney(m.avg_sold_price)}</strong>
                        <span>STR ${Number(m.sell_through_rate || 0).toFixed(0)}%</span>
                        <span>${escapeHtml(m.device_type)} / ${escapeHtml(m.screen_tier)}${escapeHtml(bare)}</span>
                    </div>
                </div>
            `;
        }).join('');
        acMenu.classList.remove('hidden');
    }

    function selectAutocompleteItem(index) {
        const model = acItems[index];
        const targetRowId = acActiveRowId;
        hideAutocomplete();
        if (!model || !targetRowId) return;

        applyResearchRecordToRow(targetRowId, model, true);
        window.PricingApi.showToast(`Loaded "${model.search_query}" from Saved Research.`, 'info');
    }

    function scheduleAutocompleteSearch(inputEl, rowId, query) {
        clearTimeout(acTimer);
        const trimmed = query.trim();
        if (trimmed.length < 1) {
            hideAutocomplete();
            return;
        }

        acActiveInput = inputEl;
        acActiveRowId = rowId;
        acTimer = setTimeout(async () => {
            const seq = ++acSeq;
            try {
                const res = await window.PricingApi.searchModels(trimmed);
                if (seq !== acSeq || document.activeElement !== inputEl) return;
                acItems = res.models || [];
                acSelectedIndex = acItems.length > 0 ? 0 : -1;
                renderAutocompleteMenu();
            } catch (err) {
                hideAutocomplete();
            }
        }, 140);
    }

    acMenu.addEventListener('mousedown', (e) => {
        const itemEl = e.target.closest('.ac-item');
        if (!itemEl) return;
        e.preventDefault();
        const idx = parseInt(itemEl.dataset.acIndex, 10);
        if (!Number.isNaN(idx)) {
            selectAutocompleteItem(idx);
        }
    });

    // Event delegation on spreadsheet grid
    tbody.addEventListener('input', handleCellChange);
    tbody.addEventListener('change', handleCellChange);

    function handleCellChange(e) {
        const el = e.target;
        const field = el.dataset.field;
        if (!field) return;

        const tr = el.closest('tr.grid-row');
        if (!tr) return;

        const row = rows.find((r) => r.row_id === tr.dataset.rowId);
        if (!row) return;

        if (el.type === 'checkbox') {
            row[field] = el.checked;
            if (field === 'is_barebones_baseline') {
                tr.classList.toggle('row-barebones', el.checked);
            }
        } else if (field === 'retail_baseline' || field === 'sell_through_rate') {
            const raw = el.value.trim();
            row[field] = raw === '' ? '' : parseFloat(raw);
            if (field === 'sell_through_rate') {
                el.classList.toggle('input-slow-str', raw !== '' && !Number.isNaN(row[field]) && row[field] < STR_THRESHOLD);
            }
        } else if (field === 'qty') {
            const parsed = parseInt(el.value, 10);
            row.qty = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
        } else {
            row[field] = el.value;
            if (field === 'model_name' && e.type === 'input') {
                scheduleAutocompleteSearch(el, row.row_id, el.value);
            }
        }

        persistRows();
        scheduleCalculate();
    }

    tbody.addEventListener('focusout', (e) => {
        if (e.target && e.target.dataset.field === 'model_name') {
            setTimeout(() => {
                if (document.activeElement !== acActiveInput) {
                    hideAutocomplete();
                }
            }, 120);
        }
    });

    tbody.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const tr = btn.closest('tr.grid-row');
        if (!tr) return;

        const rowId = tr.dataset.rowId;
        const action = btn.dataset.action;

        if (action === 'trace') {
            openTraceDrawer(rowId);
        } else if (action === 'duplicate') {
            duplicateRow(rowId);
        } else if (action === 'delete') {
            deleteRow(rowId);
        }
    });

    // Keyboard ergonomics inside the spreadsheet + autocomplete navigation
    tbody.addEventListener('keydown', (e) => {
        const el = e.target;

        if (el.dataset.field === 'model_name' && !acMenu.classList.contains('hidden') && acItems.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                acSelectedIndex = (acSelectedIndex + 1) % acItems.length;
                renderAutocompleteMenu();
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                acSelectedIndex = (acSelectedIndex - 1 + acItems.length) % acItems.length;
                renderAutocompleteMenu();
                return;
            }
            if (e.key === 'Enter' && acSelectedIndex >= 0) {
                e.preventDefault();
                selectAutocompleteItem(acSelectedIndex);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                hideAutocomplete();
                return;
            }
        }

        if (e.key === 'Enter' && el.dataset.field === 'qty') {
            e.preventDefault();
            const tr = el.closest('tr.grid-row');
            const nextTr = tr ? tr.nextElementSibling : null;
            if (nextTr) {
                const nextModel = nextTr.querySelector('input[data-field="model_name"]');
                if (nextModel) nextModel.focus();
            } else {
                addRow({}, true);
            }
        }
    });

    if (pasteInput) {
        pasteInput.addEventListener('paste', () => {
            setTimeout(handlePasteIngest, 15);
        });
        pasteInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handlePasteIngest();
            }
        });
    }
    if (btnPasteParse) {
        btnPasteParse.addEventListener('click', handlePasteIngest);
    }

    window.addEventListener('resize', () => {
        if (acActiveInput && !acMenu.classList.contains('hidden')) {
            positionAutocomplete(acActiveInput);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && activeDrawerRowId) {
            closeTraceDrawer();
        } else if (e.altKey && (e.key === 'n' || e.key === 'N')) {
            e.preventDefault();
            addRow({}, true);
        }
    });

    btnAddRow.addEventListener('click', () => addRow({}, true));
    btnClearGrid.addEventListener('click', clearGrid);
    btnCloseDrawer.addEventListener('click', closeTraceDrawer);
    drawerBackdrop.addEventListener('click', closeTraceDrawer);

    btnCopyTsv.addEventListener('click', async () => {
        try {
            const count = await window.QuoteClipboard.copyForSpreadsheet(rows, lastSummary);
            window.PricingApi.showToast(`Copied ${count} row(s) for Excel / Google Sheets (TSV).`, 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        }
    });

    btnCopyText.addEventListener('click', async () => {
        try {
            const count = await window.QuoteClipboard.copyQuoteText(rows, lastSummary);
            window.PricingApi.showToast(`Copied ${count} row(s) as clean Quote Text.`, 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        }
    });

    btnExportCsv.addEventListener('click', () => {
        try {
            const count = window.QuoteClipboard.downloadCsv(rows, lastSummary);
            window.PricingApi.showToast(`Exported ${count} row(s) to Excel CSV.`, 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        }
    });

    function formatMoney(num) {
        return '$' + Number(num || 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function consumePendingGridQueue() {
        try {
            const raw = sessionStorage.getItem(PENDING_GRID_KEY);
            if (!raw) return;
            sessionStorage.removeItem(PENDING_GRID_KEY);
            const queued = JSON.parse(raw);
            if (Array.isArray(queued) && queued.length > 0) {
                addOrFillResearchRecords(queued);
                window.PricingApi.showToast(`Added ${queued.length} saved baseline(s) to the Pricing Grid.`, 'success');
            }
        } catch (err) {
            // Ignore malformed queue
        }
    }

    // Boot
    const restored = loadPersistedRows();
    if (restored) {
        rows = restored;
        renderAllRows();
        runCalculate();
    } else {
        addRow({}, false);
    }
    consumePendingGridQueue();

    return {
        addRow,
        addOrFillResearchRecords,
        getRows: () => rows,
        recalculate: runCalculate,
    };
})();
