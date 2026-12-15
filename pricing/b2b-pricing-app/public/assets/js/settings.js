'use strict';

(() => {
    const CATEGORY_LABELS = {
        base: 'Base Wholesale',
        condition: 'Condition Modifiers',
        hardware: 'Hardware Deductions & Adders',
        screen: 'Screen Size Adjustments',
        feature: 'Bonus Feature Adders',
        velocity: 'Sell-Through Rate (STR) Velocity',
        volume: 'Order-Wide Volume Tiers',
        floor: 'Minimum Price Floors',
        formula: 'Calculation Order',
    };

    const OPERATOR_LABELS = {
        multiply: '× Mult',
        add: '$ Flat',
        setting: 'Setting',
    };

    let savedRules = Array.isArray(window.__INITIAL_RULES__) ? window.__INITIAL_RULES__ : [];
    let draftMap = new Map();
    let sandboxTimer = null;

    const tbody = document.getElementById('rules-tbody');
    const btnSave = document.getElementById('btn-save-rules');
    const btnReset = document.getElementById('btn-reset-defaults');
    const dirtyIndicator = document.getElementById('dirty-indicator');
    const sandboxForm = document.getElementById('sandbox-form');
    const btnSandboxReset = document.getElementById('btn-sandbox-reset');

    const elUnitPrice = document.getElementById('sb-unit-price');
    const elLineTotal = document.getElementById('sb-line-total');
    const elFloorNote = document.getElementById('sb-floor-note');
    const elTierLabel = document.getElementById('sb-tier-label');
    const elUpsellBanner = document.getElementById('sb-upsell-banner');
    const elTraceTbody = document.getElementById('sb-trace-tbody');

    function syncDraftFromSaved(rulesList) {
        savedRules = rulesList.map((r) => ({ ...r }));
        draftMap = new Map();
        for (const r of savedRules) {
            draftMap.set(r.rule_key, {
                rule_key: r.rule_key,
                value: Number(r.value),
                is_active: Number(r.is_active) === 1 ? 1 : 0,
            });
        }
        updateDirtyState();
    }

    function isRuleDirty(ruleKey) {
        const orig = savedRules.find((r) => r.rule_key === ruleKey);
        const draft = draftMap.get(ruleKey);
        if (!orig || !draft) return false;
        return Math.abs(Number(orig.value) - Number(draft.value)) > 0.0001
            || (Number(orig.is_active) === 1 ? 1 : 0) !== draft.is_active;
    }

    function hasAnyDirty() {
        return savedRules.some((r) => isRuleDirty(r.rule_key));
    }

    function updateDirtyState() {
        const dirty = hasAnyDirty();
        btnSave.disabled = !dirty;
        dirtyIndicator.classList.toggle('hidden', !dirty);
    }

    function formatInputStep(rule) {
        if (rule.rule_key === 'volume_tier_100_threshold' || rule.rule_key === 'volume_tier_1000_threshold') {
            return '1';
        }
        return '0.01';
    }

    function renderRulesTable() {
        tbody.innerHTML = '';
        let currentCategory = null;

        for (const rule of savedRules) {
            if (rule.category !== currentCategory) {
                currentCategory = rule.category;
                const catTr = document.createElement('tr');
                catTr.className = 'category-row';
                catTr.innerHTML = `<td colspan="5">${escapeHtml(CATEGORY_LABELS[currentCategory] || currentCategory)}</td>`;
                tbody.appendChild(catTr);
            }

            const draft = draftMap.get(rule.rule_key);
            const tr = document.createElement('tr');
            tr.className = 'rule-row';
            tr.dataset.ruleKey = rule.rule_key;
            if (!draft.is_active) tr.classList.add('row-inactive');
            if (isRuleDirty(rule.rule_key)) tr.classList.add('row-dirty');

            const isFormulaOrder = rule.rule_key === 'calc_deduct_hardware_before_multipliers';
            let valueControlHtml = '';

            if (isFormulaOrder) {
                valueControlHtml = `
                    <select class="rule-select-input" data-field="value" aria-label="${escapeHtml(rule.label)}">
                        <option value="0" ${draft.value < 1 ? 'selected' : ''}>0: Multiply first</option>
                        <option value="1" ${draft.value >= 1 ? 'selected' : ''}>1: Deduct first</option>
                    </select>
                `;
            } else {
                const displayVal = formatInputStep(rule) === '1'
                    ? String(Math.round(draft.value))
                    : Number(draft.value).toFixed(2);
                valueControlHtml = `
                    <input
                        type="number"
                        class="rule-value-input"
                        data-field="value"
                        step="${formatInputStep(rule)}"
                        value="${displayVal}"
                        aria-label="${escapeHtml(rule.label)}"
                    >
                `;
            }

            const opClass = `op-${rule.operator}`;
            const opLabel = OPERATOR_LABELS[rule.operator] || rule.operator;

            tr.innerHTML = `
                <td class="col-center">
                    <input type="checkbox" data-field="is_active" ${draft.is_active ? 'checked' : ''} title="Enable or bypass rule">
                </td>
                <td>
                    <span class="rule-label">${escapeHtml(rule.label)}</span>
                    <span class="rule-key">${escapeHtml(rule.rule_key)}</span>
                </td>
                <td><span class="op-badge ${opClass}">${escapeHtml(opLabel)}</span></td>
                <td class="col-right">${valueControlHtml}</td>
                <td class="rule-desc">${escapeHtml(rule.description)}</td>
            `;

            tbody.appendChild(tr);
        }
    }

    function buildRulesOverrideObject() {
        const obj = {};
        for (const [key, val] of draftMap.entries()) {
            obj[key] = {
                value: val.value,
                is_active: val.is_active,
            };
        }
        return obj;
    }

    function readSandboxItem() {
        const strRaw = document.getElementById('sb-str').value.trim();
        const features = [];
        if (document.getElementById('sb-touch').checked) features.push('touchscreen');
        if (document.getElementById('sb-2in1').checked) features.push('2in1_x360');
        if (document.getElementById('sb-rgb').checked) features.push('rgb');

        return {
            row_id: 'sandbox',
            model_name: 'Sandbox Test Unit',
            retail_baseline: parseFloat(document.getElementById('sb-retail').value) || 0,
            qty: Math.max(1, parseInt(document.getElementById('sb-qty').value, 10) || 1),
            device_type: document.getElementById('sb-device-type').value,
            screen_tier: document.getElementById('sb-screen-tier').value,
            sell_through_rate: strRaw === '' ? null : parseFloat(strRaw),
            is_barebones_baseline: document.getElementById('sb-barebones').checked,
            untested: document.getElementById('sb-untested').checked,
            no_ram: document.getElementById('sb-no-ram').checked,
            no_ssd: document.getElementById('sb-no-ssd').checked,
            dedicated_gpu: document.getElementById('sb-gpu').checked,
            features,
        };
    }

    function scheduleSandboxCalc() {
        clearTimeout(sandboxTimer);
        sandboxTimer = setTimeout(runSandboxCalc, 90);
    }

    async function runSandboxCalc() {
        try {
            const item = readSandboxItem();
            const res = await window.PricingApi.calculateQuote([item], buildRulesOverrideObject());
            const quote = res.quote;
            const line = quote.items[0];
            const summary = quote.summary;

            elUnitPrice.textContent = formatMoney(line.unit_price);
            elLineTotal.textContent = formatMoney(line.line_total);
            elFloorNote.textContent = line.floor_applied ? 'Minimum floor applied' : `Based on ${formatMoney(line.retail_baseline)} retail`;
            elTierLabel.textContent = summary.active_tier_label;

            if (summary.units_to_next_tier > 0 && summary.next_tier_label) {
                elUpsellBanner.textContent = `Order Total: ${summary.total_units} units — add ${summary.units_to_next_tier} more to unlock ${summary.next_tier_label} (est. saves ${formatMoney(summary.estimated_next_tier_savings)} on current units).`;
                elUpsellBanner.classList.remove('hidden');
            } else {
                elUpsellBanner.classList.add('hidden');
            }

            elTraceTbody.innerHTML = line.breakdown.map((step) => {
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
        } catch (err) {
            elTraceTbody.innerHTML = `<tr><td colspan="3" class="muted-cell">Calculation error: ${escapeHtml(err.message)}</td></tr>`;
        }
    }

    // Event delegation for rules table inputs
    tbody.addEventListener('input', handleRuleControlChange);
    tbody.addEventListener('change', handleRuleControlChange);

    function handleRuleControlChange(e) {
        const target = e.target;
        const field = target.dataset.field;
        if (!field) return;

        const tr = target.closest('tr[data-rule-key]');
        if (!tr) return;

        const key = tr.dataset.ruleKey;
        const draft = draftMap.get(key);
        if (!draft) return;

        if (field === 'is_active') {
            draft.is_active = target.checked ? 1 : 0;
            tr.classList.toggle('row-inactive', !draft.is_active);
        } else if (field === 'value') {
            const parsed = parseFloat(target.value);
            if (!Number.isNaN(parsed)) {
                draft.value = parsed;
            }
        }

        tr.classList.toggle('row-dirty', isRuleDirty(key));
        updateDirtyState();
        scheduleSandboxCalc();
    }

    btnSave.addEventListener('click', async () => {
        btnSave.disabled = true;
        try {
            const payload = Array.from(draftMap.values());
            const res = await window.PricingApi.saveRules(payload);
            syncDraftFromSaved(res.rules);
            renderRulesTable();
            runSandboxCalc();
            window.PricingApi.showToast('Pricing rules saved to SQLite.', 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
            updateDirtyState();
        }
    });

    btnReset.addEventListener('click', async () => {
        if (!window.confirm('Restore all 20 pricing rules back to their default seed values?')) {
            return;
        }
        try {
            const res = await window.PricingApi.resetRules();
            syncDraftFromSaved(res.rules);
            renderRulesTable();
            runSandboxCalc();
            window.PricingApi.showToast('Default pricing rules restored.', 'success');
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        }
    });

    sandboxForm.addEventListener('input', scheduleSandboxCalc);
    sandboxForm.addEventListener('change', scheduleSandboxCalc);

    btnSandboxReset.addEventListener('click', () => {
        document.getElementById('sb-retail').value = '200.00';
        document.getElementById('sb-qty').value = '10';
        document.getElementById('sb-str').value = '';
        document.getElementById('sb-device-type').value = 'Laptop';
        document.getElementById('sb-screen-tier').value = 'Medium';
        document.getElementById('sb-untested').checked = true;
        document.getElementById('sb-no-ram').checked = true;
        document.getElementById('sb-no-ssd').checked = true;
        document.getElementById('sb-gpu').checked = false;
        document.getElementById('sb-barebones').checked = false;
        document.getElementById('sb-touch').checked = false;
        document.getElementById('sb-2in1').checked = false;
        document.getElementById('sb-rgb').checked = false;
        runSandboxCalc();
    });

    function formatMoney(num) {
        const val = Number(num || 0);
        return '$' + val.toLocaleString('en-US', {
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

    // Boot
    syncDraftFromSaved(savedRules);
    renderRulesTable();
    runSandboxCalc();
})();
