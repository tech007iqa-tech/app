'use strict';

(() => {
    const CACHE_KEY = 'last_ebay_scrape_cache_edge_v1';

    const elCaptureStatus = document.getElementById('capture-status');
    const elPillSold = document.getElementById('pill-sold');
    const elPillActive = document.getElementById('pill-active');
    const elStepBadge = document.getElementById('capture-step-badge');
    const elStatus = document.getElementById('status-banner');
    const btnLiveToggle = document.getElementById('btn-live-toggle');
    const btnRescrape = document.getElementById('btn-rescrape');
    const btnSettingsToggle = document.getElementById('btn-settings-toggle');
    const settingsDrawer = document.getElementById('settings-drawer');
    const elEndpointUrl = document.getElementById('f-endpoint-url');
    const btnSaveUrl = document.getElementById('btn-save-url');
    const btnResetUrl = document.getElementById('btn-reset-url');

    // Order List & Report settings controls
    const elTrackOrderList = document.getElementById('s-track-order-list');
    const elAutoLock = document.getElementById('s-auto-lock');
    const elRowAutoLock = document.getElementById('row-auto-lock');
    const elSettingsReportTitle = document.getElementById('s-report-title');

    const elQuery = document.getElementById('f-query');
    const elAvgSold = document.getElementById('f-avg-sold');
    const elTotalSold = document.getElementById('f-total-sold');
    const elAvgActive = document.getElementById('f-avg-active');
    const elTotalActive = document.getElementById('f-total-active');
    const elStr = document.getElementById('f-str');
    const elStrHint = document.getElementById('str-hint');

    const elType = document.getElementById('f-type');
    const elMake = document.getElementById('f-make');
    const elScreenPicker = document.getElementById('screen-picker');
    const screenButtons = Array.from(document.querySelectorAll('.seg-btn[data-screen]'));
    const elBarebones = document.getElementById('f-barebones');

    // Panel tabs & Quick Price Grid elements
    const tabButtons = Array.from(document.querySelectorAll('.panel-tab[data-tab]'));
    const tabPanelQuote = document.getElementById('tab-panel-quote');
    const tabPanelOrder = document.getElementById('tab-panel-order');
    const tabPanelData = document.getElementById('tab-panel-data');
    const elOrderCountBadge = document.getElementById('order-count-badge');

    const elQuickControls = document.getElementById('quick-grid-controls');
    const elQty = document.getElementById('q-qty');
    const elUntested = document.getElementById('q-untested');
    const elNoRam = document.getElementById('q-no-ram');
    const elNoSsd = document.getElementById('q-no-ssd');
    const elGpu = document.getElementById('q-gpu');
    const elTouch = document.getElementById('q-touch');
    const el2in1 = document.getElementById('q-2in1');
    const elRgb = document.getElementById('q-rgb');

    const elQpTitle = document.getElementById('qp-model-title');
    const elQpSub = document.getElementById('qp-model-sub');
    const elQpUnitPrice = document.getElementById('qp-unit-price');
    const elQpRetailNote = document.getElementById('qp-retail-note');
    const elQpLineTotal = document.getElementById('qp-line-total');
    const elQpQtyNote = document.getElementById('qp-qty-note');
    const elQpStrBox = document.getElementById('qp-str-box');
    const elQpStrVal = document.getElementById('qp-str-val');
    const elQpStrNote = document.getElementById('qp-str-note');
    const elQpTraceTbody = document.getElementById('qp-trace-tbody');
    const elQpSourceTag = document.getElementById('qp-source-tag');

    const btnLockSearch = document.getElementById('btn-lock-search');
    const elLockHintBar = document.getElementById('lock-hint-bar');
    const elLockHintText = document.getElementById('lock-hint-text');
    const btnViewOrderList = document.getElementById('btn-view-order-list');

    const btnCopyJson = document.getElementById('btn-copy-json');
    const btnCopyTsv = document.getElementById('btn-copy-tsv');
    const btnSendXampp = document.getElementById('btn-send-xampp');
    const elJsonPreview = document.getElementById('json-preview');

    // Order List & Full Report DOM elements
    const elOrderPausedNote = document.getElementById('order-tracking-paused-note');
    const elOrderReportTitle = document.getElementById('order-report-title');
    const elOrderSourceTag = document.getElementById('order-source-tag');
    const elOrdTotalModels = document.getElementById('ord-total-models');
    const elOrdTotalUnits = document.getElementById('ord-total-units');
    const elOrdGrandTotal = document.getElementById('ord-grand-total');
    const elOrdTierLabel = document.getElementById('ord-tier-label');
    const elOrdUpsellNote = document.getElementById('ord-upsell-note');
    const elOrderListContainer = document.getElementById('order-list-container');

    const btnCopyFullReport = document.getElementById('btn-copy-full-report');
    const btnEmailReport = document.getElementById('btn-email-report');
    const btnCopyOrderTsv = document.getElementById('btn-copy-order-tsv');
    const btnDownloadOrderCsv = document.getElementById('btn-download-order-csv');
    const btnSendAllXampp = document.getElementById('btn-send-all-xampp');
    const btnCopyOrderJson = document.getElementById('btn-copy-order-json');
    const btnClearOrderList = document.getElementById('btn-clear-order-list');

    let strManuallyEdited = false;
    let selectedScreen = '';
    let liveWatchEnabled = true;
    let trackOrderListEnabled = true;
    let autoLockEnabled = true;
    let reportTitle = '';
    let lastAppliedQueryKey = '';
    let tabScrapeTimer = null;
    let quickQuoteTimer = null;
    let quickQuoteSeq = 0;
    let orderQuoteTimer = null;
    let orderQuoteSeq = 0;
    let lastStrThreshold = 15.0;
    let currentEndpointUrl = window.PricingExtStorage ? window.PricingExtStorage.DEFAULT_ENDPOINT : '';

    // Order list state
    let orderList = [];
    let orderCalcById = new Map();
    let lastOrderSummary = null;
    let lastOrderIsLive = false;
    let editingOrderId = null;
    let clearConfirmArmed = false;
    let clearConfirmTimer = null;

    function isEbayResearchUrl(url) {
        return /^https:\/\/(?:www\.)?ebay\.com\/sh\/research/i.test(url || '');
    }

    function switchTab(tabName) {
        const activeTab = ['quote', 'order', 'data'].includes(tabName) ? tabName : 'quote';
        if (tabPanelQuote) tabPanelQuote.classList.toggle('hidden', activeTab !== 'quote');
        if (tabPanelOrder) tabPanelOrder.classList.toggle('hidden', activeTab !== 'order');
        if (tabPanelData) tabPanelData.classList.toggle('hidden', activeTab !== 'data');
        tabButtons.forEach((btn) => {
            const active = btn.dataset.tab === activeTab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
    }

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

    function formatShortTime(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }

    function buildSpecsSummaryFromObj(cfg) {
        const parts = [];
        if (cfg.is_barebones_baseline) {
            parts.push('Barebones Baseline');
        } else {
            parts.push(cfg.untested ? 'Untested' : 'Tested');
            if (cfg.no_ram) parts.push('No RAM');
            if (cfg.no_ssd) parts.push('No SSD');
        }
        if (cfg.dedicated_gpu) parts.push('dGPU');
        if (cfg.feature_touchscreen) parts.push('Touch');
        if (cfg.feature_2in1_x360) parts.push('2-in-1');
        if (cfg.feature_rgb) parts.push('Premium');
        return parts.join(', ');
    }

    function buildSpecsSummary() {
        return buildSpecsSummaryFromObj({
            is_barebones_baseline: Boolean(elBarebones && elBarebones.checked),
            untested: Boolean(elUntested && elUntested.checked),
            no_ram: Boolean(elNoRam && elNoRam.checked),
            no_ssd: Boolean(elNoSsd && elNoSsd.checked),
            dedicated_gpu: Boolean(elGpu && elGpu.checked),
            feature_touchscreen: Boolean(elTouch && elTouch.checked),
            feature_2in1_x360: Boolean(el2in1 && el2in1.checked),
            feature_rgb: Boolean(elRgb && elRgb.checked),
        });
    }

    function normalizeStepLabel(step) {
        if (step && step.rule_key === 'feature_rgb') {
            return 'Premium';
        }
        return step ? String(step.label || '') : '';
    }

    function buildQuickQuoteItem() {
        const avgSold = parseFloat(elAvgSold.value);
        const strVal = parseFloat(elStr.value);
        const qty = Math.max(1, parseInt(elQty ? elQty.value : '1', 10) || 1);
        return {
            row_id: 'ext_quick',
            model_name: elQuery.value.trim(),
            retail_baseline: Number.isFinite(avgSold) ? Math.max(0, avgSold) : 0,
            sell_through_rate: Number.isFinite(strVal) ? Math.max(0, strVal) : null,
            device_type: elType.value || 'Laptop',
            screen_tier: selectedScreen || 'Medium',
            is_barebones_baseline: Boolean(elBarebones && elBarebones.checked),
            untested: Boolean(elUntested && elUntested.checked),
            no_ram: Boolean(elNoRam && elNoRam.checked),
            no_ssd: Boolean(elNoSsd && elNoSsd.checked),
            dedicated_gpu: Boolean(elGpu && elGpu.checked),
            feature_touchscreen: Boolean(elTouch && elTouch.checked),
            feature_2in1_x360: Boolean(el2in1 && el2in1.checked),
            feature_rgb: Boolean(elRgb && elRgb.checked),
            qty,
        };
    }

    function calculateFallbackOrder(items) {
        const list = Array.isArray(items) ? items : [];
        let totalUnits = 0;
        for (const it of list) {
            totalUnits += Math.max(0, parseInt(it.qty, 10) || 0);
        }

        let volumeMult = 1.0;
        let tierKey = 'tier_1';
        let tierLabel = '< 100 Units (Standard)';
        if (totalUnits >= 1000) {
            volumeMult = 0.85;
            tierKey = 'tier_3';
            tierLabel = '1,000+ Units (Tier 3)';
        } else if (totalUnits >= 100) {
            volumeMult = 0.92;
            tierKey = 'tier_2';
            tierLabel = '100–999 Units (Tier 2)';
        }

        const calculatedItems = [];
        const preVolSnapshots = [];
        let grandTotal = 0;

        for (const item of list) {
            const retail = Math.max(0, Number(item.retail_baseline || 0));
            const qty = Math.max(0, parseInt(item.qty, 10) || 0);
            let price = retail;
            const breakdown = [
                { step: 'Baseline', rule_key: 'retail_baseline', label: 'Retail Avg Sold Baseline', effect: formatMoney(price), running_price: price },
            ];

            price *= 0.80;
            breakdown.push({ step: 'Base', rule_key: 'base_wholesale_multiplier', label: 'Base Wholesale Multiplier', effect: '×0.80', running_price: price });

            if (!item.is_barebones_baseline) {
                if (item.untested) {
                    price *= 0.75;
                    breakdown.push({ step: 'Condition', rule_key: 'condition_untested', label: 'Untested Multiplier (Good Screen)', effect: '×0.75', running_price: price });
                }
                if (item.no_ram) {
                    price -= 15;
                    breakdown.push({ step: 'Hardware', rule_key: 'hardware_no_ram', label: 'Missing RAM Deduction', effect: '-$15.00', running_price: price });
                }
                if (item.no_ssd) {
                    price -= 15;
                    breakdown.push({ step: 'Hardware', rule_key: 'hardware_no_ssd', label: 'Missing SSD Deduction', effect: '-$15.00', running_price: price });
                }
            } else {
                breakdown.push({ step: 'Barebones', rule_key: 'is_barebones_baseline', label: 'Already Barebones (skipped Untested/RAM/SSD)', effect: 'Bypassed', running_price: price });
            }

            if (item.screen_tier === 'Small') {
                price -= 10;
                breakdown.push({ step: 'Screen', rule_key: 'screen_small', label: 'Small Screen (11"–13")', effect: '-$10.00', running_price: price });
            } else if (item.screen_tier === 'Large') {
                price += 15;
                breakdown.push({ step: 'Screen', rule_key: 'screen_large', label: 'Large Screen (16"+)', effect: '+$15.00', running_price: price });
            }

            if (item.dedicated_gpu) {
                price += 35;
                breakdown.push({ step: 'Hardware', rule_key: 'hardware_dedicated_gpu', label: 'Dedicated GPU', effect: '+$35.00', running_price: price });
            }
            if (item.feature_touchscreen) {
                price += 10;
                breakdown.push({ step: 'Feature', rule_key: 'feature_touchscreen', label: 'Touchscreen', effect: '+$10.00', running_price: price });
            }
            if (item.feature_2in1_x360) {
                price += 10;
                breakdown.push({ step: 'Feature', rule_key: 'feature_2in1_x360', label: '2-in-1 / x360', effect: '+$10.00', running_price: price });
            }
            if (item.feature_rgb) {
                price += 10;
                breakdown.push({ step: 'Feature', rule_key: 'feature_rgb', label: 'Premium', effect: '+$10.00', running_price: price });
            }

            if (item.sell_through_rate !== null && item.sell_through_rate !== undefined && !Number.isNaN(Number(item.sell_through_rate)) && Number(item.sell_through_rate) < 15.0) {
                price *= 0.92;
                breakdown.push({ step: 'Velocity', rule_key: 'str_slow_mover_multiplier', label: `Slow-Mover STR (${Number(item.sell_through_rate).toFixed(1)}% < 15.0%)`, effect: '×0.92', running_price: price });
            }

            const preVolPrice = price;
            if (volumeMult !== 1.0) {
                price *= volumeMult;
                breakdown.push({ step: 'Volume', rule_key: tierKey === 'tier_3' ? 'volume_tier_1000_multiplier' : 'volume_tier_100_multiplier', label: tierLabel, effect: `×${volumeMult.toFixed(2)}`, running_price: price });
            }

            const floorVal = item.device_type === 'Toughbook' ? 50.0 : 20.0;
            let floorApplied = false;
            if (retail > 0 && price < floorVal) {
                price = floorVal;
                floorApplied = true;
                breakdown.push({ step: 'Floor', rule_key: item.device_type === 'Toughbook' ? 'floor_toughbook' : 'floor_standard', label: item.device_type === 'Toughbook' ? 'Toughbook Minimum Floor' : 'Standard Minimum Floor', effect: `Min ${formatMoney(floorVal)}`, running_price: price });
            }

            const unitPrice = retail > 0 ? Math.round(Math.max(0, price) * 100) / 100 : 0;
            const lineTotal = Math.round(unitPrice * qty * 100) / 100;
            grandTotal += lineTotal;

            preVolSnapshots.push({ preVolPrice, floorVal, qty, retail });
            calculatedItems.push({
                row_id: item.row_id,
                model_name: item.model_name || '',
                retail_baseline: retail,
                qty,
                sell_through_rate: item.sell_through_rate,
                unit_price: unitPrice,
                line_total: lineTotal,
                floor_applied: floorApplied,
                breakdown: retail > 0 ? breakdown : [],
            });
        }

        grandTotal = Math.round(grandTotal * 100) / 100;

        let unitsToNext = 0;
        let nextTierLabel = null;
        let estSavings = 0;
        if (tierKey === 'tier_1' && totalUnits > 0) {
            unitsToNext = Math.max(0, 100 - totalUnits);
            nextTierLabel = '100+ Tier';
            let proj = 0;
            for (const s of preVolSnapshots) {
                if (s.retail <= 0) continue;
                const u = Math.round(Math.max(s.floorVal, s.preVolPrice * 0.92) * 100) / 100;
                proj += Math.round(u * s.qty * 100) / 100;
            }
            estSavings = Math.max(0, Math.round((grandTotal - proj) * 100) / 100);
        } else if (tierKey === 'tier_2') {
            unitsToNext = Math.max(0, 1000 - totalUnits);
            nextTierLabel = '1,000+ Tier';
            let proj = 0;
            for (const s of preVolSnapshots) {
                if (s.retail <= 0) continue;
                const u = Math.round(Math.max(s.floorVal, s.preVolPrice * 0.85) * 100) / 100;
                proj += Math.round(u * s.qty * 100) / 100;
            }
            estSavings = Math.max(0, Math.round((grandTotal - proj) * 100) / 100);
        }

        return {
            items: calculatedItems,
            summary: {
                total_units: totalUnits,
                active_tier_key: tierKey,
                active_tier_label: tierLabel,
                volume_multiplier: volumeMult,
                grand_total: grandTotal,
                units_to_next_tier: unitsToNext,
                next_tier_label: nextTierLabel,
                estimated_next_tier_savings: estSavings,
            },
            str_threshold: 15.0,
            isLive: false,
        };
    }

    function calculateFallbackQuote(item) {
        const res = calculateFallbackOrder([item]);
        return {
            line: res.items[0],
            summary: res.summary,
            str_threshold: res.str_threshold,
            isLive: false,
        };
    }

    function renderQuickQuoteResult(item, line, summary, strThreshold, isLive) {
        if (!elQpTitle) return;

        const screenLabel = selectedScreen ? `${selectedScreen} Screen` : 'Medium Screen (unset)';
        elQpTitle.textContent = item.model_name || 'No model scraped yet';
        elQpSub.textContent = `${item.device_type} • ${screenLabel} • ${buildSpecsSummary()}`;

        if (elQuickControls && elBarebones) {
            elQuickControls.classList.toggle('is-barebones', elBarebones.checked);
        }

        if (elQpSourceTag) {
            elQpSourceTag.textContent = isLive ? 'XAMPP Live' : 'Local Rules';
            elQpSourceTag.classList.toggle('is-live', Boolean(isLive));
        }

        const hasRetail = item.retail_baseline > 0 && line;
        elQpUnitPrice.textContent = hasRetail ? formatMoney(line.unit_price) : '$0.00';
        elQpLineTotal.textContent = hasRetail ? formatMoney(line.line_total) : '$0.00';
        elQpRetailNote.textContent = hasRetail && line.floor_applied
            ? 'Minimum price floor applied'
            : `Retail baseline: ${formatMoney(item.retail_baseline)}`;
        elQpQtyNote.textContent = `${item.qty} units • ${(summary && summary.active_tier_label) || '< 100 Units (Standard)'}`;

        if (elQpStrBox && elQpStrVal && elQpStrNote) {
            elQpStrBox.classList.remove('q-kpi-str-warn', 'q-kpi-str-good');
            const thresh = Number.isFinite(Number(strThreshold)) ? Number(strThreshold) : 15.0;
            if (item.sell_through_rate !== null && item.sell_through_rate !== undefined && !Number.isNaN(item.sell_through_rate)) {
                const s = Number(item.sell_through_rate);
                elQpStrVal.textContent = `${s.toFixed(1)}%`;
                if (s < thresh) {
                    elQpStrBox.classList.add('q-kpi-str-warn');
                    elQpStrNote.textContent = `Slow mover (< ${thresh}% threshold)`;
                } else {
                    elQpStrBox.classList.add('q-kpi-str-good');
                    elQpStrNote.textContent = `Healthy velocity (≥ ${thresh}% threshold)`;
                }
            } else {
                elQpStrVal.textContent = '—';
                elQpStrNote.textContent = 'Not entered';
            }
        }

        if (elQpTraceTbody) {
            if (!hasRetail || !Array.isArray(line.breakdown) || line.breakdown.length === 0) {
                elQpTraceTbody.innerHTML = '<tr><td colspan="3" style="color:#64748b;">Scrape or enter Avg Sold ($) to view math.</td></tr>';
            } else {
                elQpTraceTbody.innerHTML = line.breakdown.map((step) => `
                    <tr class="${step.step === 'Floor' ? 'qp-row-floor' : ''}">
                        <td><span class="qp-step-tag">${escapeHtml(step.step)}</span>${escapeHtml(normalizeStepLabel(step))}</td>
                        <td class="col-right mono">${escapeHtml(step.effect)}</td>
                        <td class="col-right mono">${formatMoney(step.running_price)}</td>
                    </tr>
                `).join('');
            }
        }
    }

    function scheduleQuickQuote() {
        const item = buildQuickQuoteItem();
        const fallback = calculateFallbackQuote(item);
        renderQuickQuoteResult(item, fallback.line, fallback.summary, lastStrThreshold, false);

        if (item.retail_baseline <= 0) return;

        clearTimeout(quickQuoteTimer);
        quickQuoteTimer = setTimeout(async () => {
            const seq = ++quickQuoteSeq;
            try {
                const resp = await chrome.runtime.sendMessage({
                    type: 'CALCULATE_QUICK_QUOTE',
                    endpointUrl: currentEndpointUrl,
                    item,
                });
                if (seq !== quickQuoteSeq) return;
                if (resp && resp.ok && resp.quote && Array.isArray(resp.quote.items) && resp.quote.items[0]) {
                    if (Number.isFinite(Number(resp.str_threshold))) {
                        lastStrThreshold = Number(resp.str_threshold);
                    }
                    renderQuickQuoteResult(item, resp.quote.items[0], resp.quote.summary, lastStrThreshold, true);
                }
            } catch (err) {
                // Keep instant local fallback already displayed
            }
        }, 90);
    }

    function renderLiveToggle() {
        if (!btnLiveToggle) return;
        btnLiveToggle.classList.toggle('is-on', liveWatchEnabled);
        btnLiveToggle.setAttribute('aria-checked', liveWatchEnabled ? 'true' : 'false');
        const label = btnLiveToggle.querySelector('.live-label');
        if (label) {
            label.textContent = liveWatchEnabled ? 'ON' : 'OFF';
        }
        document.body.classList.toggle('is-paused', !liveWatchEnabled);
    }

    function syncOrderTrackingSettingsUI() {
        if (elTrackOrderList) elTrackOrderList.checked = trackOrderListEnabled;
        if (elAutoLock) {
            elAutoLock.checked = autoLockEnabled;
            elAutoLock.disabled = !trackOrderListEnabled;
        }
        if (elRowAutoLock) {
            elRowAutoLock.classList.toggle('is-disabled', !trackOrderListEnabled);
        }
        if (elOrderPausedNote) {
            elOrderPausedNote.classList.toggle('hidden', trackOrderListEnabled);
        }
        if (elSettingsReportTitle && elSettingsReportTitle.value !== reportTitle) {
            elSettingsReportTitle.value = reportTitle;
        }
        if (elOrderReportTitle && elOrderReportTitle.value !== reportTitle) {
            elOrderReportTitle.value = reportTitle;
        }
    }

    function getCaptureFlags() {
        const avgSold = parseFloat(elAvgSold.value);
        const totalSold = parseInt(elTotalSold.value, 10);
        const avgActive = parseFloat(elAvgActive.value);
        const totalActive = parseInt(elTotalActive.value, 10);

        const hasSold = (Number.isFinite(avgSold) && avgSold > 0) || (Number.isFinite(totalSold) && totalSold > 0);
        const hasActive = (Number.isFinite(avgActive) && avgActive > 0) || (Number.isFinite(totalActive) && totalActive > 0);
        return { hasSold, hasActive };
    }

    function updateCapturePills(hasSold, hasActive) {
        if (elPillSold) {
            elPillSold.textContent = hasSold ? '✓ Sold Tab' : '○ Sold Tab';
            elPillSold.className = `tab-pill ${hasSold ? 'tab-pill-done' : 'tab-pill-missing'}`;
        }
        if (elPillActive) {
            elPillActive.textContent = hasActive ? '✓ Active Tab' : '○ Active Tab';
            elPillActive.className = `tab-pill ${hasActive ? 'tab-pill-done' : 'tab-pill-missing'}`;
        }
        if (elStepBadge) {
            const count = (hasSold ? 1 : 0) + (hasActive ? 1 : 0);
            elStepBadge.textContent = count === 2 ? '✓ 2 / 2' : `${count} / 2`;
        }
    }

    function setStatus(text, level = 'info') {
        elStatus.textContent = text;
        if (elCaptureStatus) {
            elCaptureStatus.className = `capture-status status-${level}`;
        }
    }

    function syncCaptureBannerFromInputs() {
        const { hasSold, hasActive } = getCaptureFlags();
        updateCapturePills(hasSold, hasActive);

        if (hasSold && hasActive) {
            setStatus('Both Sold + Active captured — Ready to lock in or copy!', 'complete');
        } else if (hasSold && !hasActive) {
            setStatus('1 of 2: Sold captured. Switch to Active tab (or lock/copy Sold-only).', 'partial');
        } else if (!hasSold && hasActive) {
            setStatus('1 of 2: Active captured. Switch to Sold tab for Avg Sold & STR.', 'partial');
        } else {
            setStatus('No metrics detected — run a search or enter values manually.', 'warn');
        }
    }

    function guessMetadataFromQuery(query) {
        const q = String(query || '').toLowerCase();

        let deviceType = 'Laptop';
        if (q.includes('toughbook') || /\b(?:cf|fz)-\w+/.test(q)) {
            deviceType = 'Toughbook';
        } else if (q.includes('chromebook')) {
            deviceType = 'Chromebook';
        }

        let make = 'Other';
        if (q.includes('apple') || q.includes('macbook')) {
            make = 'Apple';
        } else if (q.includes('dell') || q.includes('latitude') || q.includes('precision') || q.includes('xps')) {
            make = 'Dell';
        } else if (/\bhp\b/.test(q) || q.includes('probook') || q.includes('elitebook') || q.includes('zbook')) {
            make = 'HP';
        } else if (q.includes('lenovo') || q.includes('thinkpad') || q.includes('ideapad')) {
            make = 'Lenovo';
        }

        let screenTier = 'Medium';
        if (/\b(11\.6|11"|12\.5|12"|13\.3|13"|x280|x390|x13|5300|5310|5320|7390|7300)\b/.test(q)) {
            screenTier = 'Small';
        } else if (/\b(16\.0|16"|17\.3|17")\b/.test(q)) {
            screenTier = 'Large';
        }

        const barebones = /\b(barebones|no ram|no ssd|no hdd|untested|for parts|as is)\b/.test(q);

        return { deviceType, make, screenTier, barebones };
    }

    function recalcStrIfNeeded() {
        if (strManuallyEdited) return;
        const sold = parseInt(elTotalSold.value, 10);
        const active = parseInt(elTotalActive.value, 10);
        if (!Number.isNaN(sold) && !Number.isNaN(active) && sold > 0 && active > 0) {
            const pct = Math.round((sold / (sold + active)) * 1000) / 10;
            elStr.value = pct.toFixed(1);
            elStrHint.textContent = `Computed: ${sold} / (${sold} + ${active})`;
        }
    }

    function setScreenSelection(value, persistToCache = false) {
        const valid = ['Small', 'Medium', 'Large'].includes(value) ? value : '';
        selectedScreen = valid;

        screenButtons.forEach((btn) => {
            const isMatch = valid !== '' && btn.dataset.screen === valid;
            btn.classList.toggle('is-selected', isMatch);
            btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
        });

        if (elScreenPicker) {
            elScreenPicker.classList.toggle('needs-input', valid === '');
            elScreenPicker.classList.toggle('is-set', valid !== '');
            elScreenPicker.classList.remove('nudge-shake');
        }

        if (persistToCache && chrome.storage && chrome.storage.local) {
            const q = elQuery.value.trim().toLowerCase();
            if (q) {
                chrome.storage.local.get(CACHE_KEY).then((stored) => {
                    const prev = stored[CACHE_KEY];
                    if (prev && prev.query_key === q) {
                        chrome.storage.local.set({
                            [CACHE_KEY]: { ...prev, screen_tier: valid },
                        });
                    }
                }).catch(() => {});
            }
        }
    }

    function nudgeScreenPicker() {
        if (!elScreenPicker) return;
        elScreenPicker.classList.remove('nudge-shake');
        void elScreenPicker.offsetWidth;
        elScreenPicker.classList.add('nudge-shake');
        if (screenButtons[1]) {
            screenButtons[1].focus();
        }
    }

    function buildPayload() {
        const avgSold = parseFloat(elAvgSold.value);
        const totalSold = parseInt(elTotalSold.value, 10);
        const avgActive = parseFloat(elAvgActive.value);
        const totalActive = parseInt(elTotalActive.value, 10);
        const strVal = parseFloat(elStr.value);
        const qty = Math.max(1, parseInt(elQty ? elQty.value : '1', 10) || 1);

        return {
            source: 'ebay-research-ext-v1',
            search_query: elQuery.value.trim(),
            avg_sold_price: Number.isFinite(avgSold) ? Math.round(avgSold * 100) / 100 : 0,
            total_sold: Number.isFinite(totalSold) ? Math.max(0, totalSold) : 0,
            avg_active_price: Number.isFinite(avgActive) ? Math.round(avgActive * 100) / 100 : 0,
            total_active: Number.isFinite(totalActive) ? Math.max(0, totalActive) : 0,
            sell_through_rate: Number.isFinite(strVal) ? Math.round(strVal * 10) / 10 : null,
            device_type: elType.value,
            make: elMake.value,
            screen_tier: selectedScreen || 'Medium',
            is_barebones_baseline: elBarebones.checked ? 1 : 0,
            qty,
            untested: Boolean(elUntested && elUntested.checked),
            no_ram: Boolean(elNoRam && elNoRam.checked),
            no_ssd: Boolean(elNoSsd && elNoSsd.checked),
            dedicated_gpu: Boolean(elGpu && elGpu.checked),
            feature_touchscreen: Boolean(elTouch && elTouch.checked),
            feature_2in1_x360: Boolean(el2in1 && el2in1.checked),
            feature_rgb: Boolean(elRgb && elRgb.checked),
        };
    }

    function buildTsvRow(payload) {
        const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
        return [
            clean(payload.search_query),
            payload.avg_sold_price.toFixed(2),
            String(payload.total_sold),
            payload.avg_active_price.toFixed(2),
            String(payload.total_active),
            payload.sell_through_rate !== null && payload.sell_through_rate !== undefined
                ? payload.sell_through_rate.toFixed(1)
                : '',
            payload.device_type,
            payload.make,
            payload.screen_tier,
            String(payload.is_barebones_baseline),
        ].join('\t');
    }

    function updateLockHintBar() {
        if (!btnLockSearch || !elLockHintBar || !elLockHintText) return;

        if (editingOrderId) {
            const idx = orderList.findIndex((o) => o.id === editingOrderId);
            if (idx !== -1) {
                btnLockSearch.textContent = `✓ Update Locked #${idx + 1}`;
                elLockHintText.textContent = `Editing locked search #${idx + 1}`;
                elLockHintBar.classList.remove('hidden');
                return;
            }
            editingOrderId = null;
        }

        btnLockSearch.textContent = '🔒 Lock In Search';
        const qKey = elQuery.value.trim().toLowerCase();
        const matchIdx = qKey ? orderList.findIndex((o) => o.query_key === qKey) : -1;
        if (matchIdx !== -1) {
            elLockHintText.textContent = `✓ Locked in Order List (#${matchIdx + 1} of ${orderList.length})`;
            elLockHintBar.classList.remove('hidden');
        } else if (orderList.length > 0) {
            elLockHintText.textContent = `${orderList.length} search${orderList.length === 1 ? '' : 'es'} locked in Order List`;
            elLockHintBar.classList.remove('hidden');
        } else {
            elLockHintBar.classList.add('hidden');
        }
    }

    function refreshPreview() {
        const payload = buildPayload();
        elJsonPreview.textContent = JSON.stringify(payload, null, 2);
        updateLockHintBar();
        scheduleQuickQuote();
    }

    // =========================================================
    // Order List Locking, Recalculation & Rendering
    // =========================================================

    function specsSignature(entry) {
        return [
            entry.device_type,
            entry.make,
            entry.screen_tier,
            entry.is_barebones_baseline ? 1 : 0,
            entry.untested ? 1 : 0,
            entry.no_ram ? 1 : 0,
            entry.no_ssd ? 1 : 0,
            entry.dedicated_gpu ? 1 : 0,
            entry.feature_touchscreen ? 1 : 0,
            entry.feature_2in1_x360 ? 1 : 0,
            entry.feature_rgb ? 1 : 0,
        ].join('|');
    }

    function makeOrderSnapshotFromForm() {
        const p = buildPayload();
        return {
            id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            query_key: p.search_query.toLowerCase(),
            search_query: p.search_query,
            avg_sold_price: p.avg_sold_price,
            total_sold: p.total_sold,
            avg_active_price: p.avg_active_price,
            total_active: p.total_active,
            sell_through_rate: p.sell_through_rate,
            device_type: p.device_type,
            make: p.make,
            screen_tier: p.screen_tier,
            is_barebones_baseline: p.is_barebones_baseline,
            qty: p.qty,
            untested: p.untested,
            no_ram: p.no_ram,
            no_ssd: p.no_ssd,
            dedicated_gpu: p.dedicated_gpu,
            feature_touchscreen: p.feature_touchscreen,
            feature_2in1_x360: p.feature_2in1_x360,
            feature_rgb: p.feature_rgb,
            captured_at: new Date().toISOString(),
        };
    }

    function orderEntryToQuoteItem(entry) {
        return {
            row_id: entry.id,
            model_name: entry.search_query,
            retail_baseline: Number(entry.avg_sold_price || 0),
            sell_through_rate: entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== ''
                ? Number(entry.sell_through_rate)
                : null,
            device_type: entry.device_type || 'Laptop',
            screen_tier: entry.screen_tier || 'Medium',
            is_barebones_baseline: Boolean(entry.is_barebones_baseline),
            untested: entry.untested !== undefined ? Boolean(entry.untested) : true,
            no_ram: entry.no_ram !== undefined ? Boolean(entry.no_ram) : true,
            no_ssd: entry.no_ssd !== undefined ? Boolean(entry.no_ssd) : true,
            dedicated_gpu: Boolean(entry.dedicated_gpu),
            feature_touchscreen: Boolean(entry.feature_touchscreen),
            feature_2in1_x360: Boolean(entry.feature_2in1_x360),
            feature_rgb: Boolean(entry.feature_rgb),
            qty: Math.max(1, parseInt(entry.qty, 10) || 1),
        };
    }

    function orderEntryToResearchPayload(entry) {
        return {
            source: 'ebay-research-ext-v1',
            search_query: entry.search_query,
            avg_sold_price: Number(entry.avg_sold_price || 0),
            total_sold: Number(entry.total_sold || 0),
            avg_active_price: Number(entry.avg_active_price || 0),
            total_active: Number(entry.total_active || 0),
            sell_through_rate: entry.sell_through_rate !== null && entry.sell_through_rate !== undefined
                ? Number(entry.sell_through_rate)
                : null,
            device_type: entry.device_type || 'Laptop',
            make: entry.make || 'Other',
            screen_tier: entry.screen_tier || 'Medium',
            is_barebones_baseline: entry.is_barebones_baseline ? 1 : 0,
            qty: Math.max(1, parseInt(entry.qty, 10) || 1),
            untested: Boolean(entry.untested),
            no_ram: Boolean(entry.no_ram),
            no_ssd: Boolean(entry.no_ssd),
            dedicated_gpu: Boolean(entry.dedicated_gpu),
            feature_touchscreen: Boolean(entry.feature_touchscreen),
            feature_2in1_x360: Boolean(entry.feature_2in1_x360),
            feature_rgb: Boolean(entry.feature_rgb),
        };
    }

    async function persistOrderList() {
        if (window.PricingExtStorage) {
            await window.PricingExtStorage.saveOrderList(orderList);
        }
    }

    function updateOrderCountBadge() {
        if (!elOrderCountBadge) return;
        elOrderCountBadge.textContent = String(orderList.length);
        elOrderCountBadge.classList.toggle('has-items', orderList.length > 0);
    }

    function setReportButtonsEnabled(enabled) {
        [
            btnCopyFullReport,
            btnEmailReport,
            btnCopyOrderTsv,
            btnDownloadOrderCsv,
            btnSendAllXampp,
            btnCopyOrderJson,
            btnClearOrderList,
        ].forEach((btn) => {
            if (btn) btn.disabled = !enabled;
        });
    }

    function renderOrderList() {
        updateOrderCountBadge();
        updateLockHintBar();
        setReportButtonsEnabled(orderList.length > 0);

        if (elOrdTotalModels) elOrdTotalModels.textContent = String(orderList.length);
        if (elOrdTotalUnits) elOrdTotalUnits.textContent = String(lastOrderSummary ? lastOrderSummary.total_units : 0);
        if (elOrdGrandTotal) elOrdGrandTotal.textContent = formatMoney(lastOrderSummary ? lastOrderSummary.grand_total : 0);

        if (elOrderSourceTag) {
            elOrderSourceTag.textContent = lastOrderIsLive ? 'XAMPP Live' : 'Local Rules';
            elOrderSourceTag.classList.toggle('is-live', lastOrderIsLive);
        }

        if (elOrdTierLabel) {
            const label = (lastOrderSummary && lastOrderSummary.active_tier_label) || '< 100 Units (Standard)';
            elOrdTierLabel.textContent = label;
            const discounted = Boolean(lastOrderSummary && lastOrderSummary.volume_multiplier && lastOrderSummary.volume_multiplier < 0.999);
            elOrdTierLabel.classList.toggle('is-discounted', discounted);
        }

        if (elOrdUpsellNote) {
            if (lastOrderSummary && lastOrderSummary.units_to_next_tier > 0 && lastOrderSummary.next_tier_label) {
                const saveTxt = lastOrderSummary.estimated_next_tier_savings > 0
                    ? ` (save ~${formatMoney(lastOrderSummary.estimated_next_tier_savings)})`
                    : '';
                elOrdUpsellNote.textContent = `+${lastOrderSummary.units_to_next_tier} units → ${lastOrderSummary.next_tier_label}${saveTxt}`;
            } else {
                elOrdUpsellNote.textContent = '';
            }
        }

        if (!elOrderListContainer) return;

        // Preserve focus if user is actively typing inside an inline Qty input
        const activeEl = document.activeElement;
        const activeQtyId = (activeEl && activeEl.matches && activeEl.matches('input[data-order-qty]') && elOrderListContainer.contains(activeEl))
            ? activeEl.dataset.orderQty
            : null;
        const activeSelStart = activeQtyId ? activeEl.selectionStart : null;
        const activeSelEnd = activeQtyId ? activeEl.selectionEnd : null;

        if (orderList.length === 0) {
            elOrderListContainer.innerHTML = `
                <div class="order-empty-state">
                    No searches locked in yet.<br>
                    Price an item on <strong>Quick Price</strong> and click <strong>🔒 Lock In Search</strong> (or run a new eBay search with Auto-Lock ON).
                </div>
            `;
            return;
        }

        // Fast in-place price update when typing Qty so cursor/focus never jumps
        if (activeQtyId) {
            const existingCards = Array.from(elOrderListContainer.querySelectorAll('.order-item-card'));
            const sameOrder = existingCards.length === orderList.length
                && existingCards.every((card, i) => card.dataset.orderId === orderList[i].id);
            if (sameOrder) {
                orderList.forEach((entry, i) => {
                    const card = existingCards[i];
                    const calc = orderCalcById.get(entry.id);
                    const unitEl = card.querySelector('.order-item-unit');
                    const totalEl = card.querySelector('.order-item-total');
                    const floorBadge = calc && calc.floor_applied ? ' • FLOOR' : '';
                    if (unitEl) unitEl.textContent = `${formatMoney(calc ? calc.unit_price : 0)}/ea${floorBadge}`;
                    if (totalEl) totalEl.textContent = formatMoney(calc ? calc.line_total : 0);
                });
                return;
            }
        }

        elOrderListContainer.innerHTML = orderList.map((entry, idx) => {
            const calc = orderCalcById.get(entry.id);
            const unitPrice = calc ? calc.unit_price : 0;
            const lineTotal = calc ? calc.line_total : 0;
            const floorBadge = calc && calc.floor_applied ? ' • FLOOR' : '';
            const strText = entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== ''
                ? `${Number(entry.sell_through_rate).toFixed(1)}%`
                : '—';
            const specs = `${entry.device_type} • ${entry.screen_tier} • ${buildSpecsSummaryFromObj(entry)}`;
            const isEditing = editingOrderId === entry.id;

            return `
                <article class="order-item-card ${isEditing ? 'is-editing' : ''}" data-order-id="${escapeHtml(entry.id)}">
                    <div class="order-item-head">
                        <div class="order-item-title-wrap">
                            <span class="order-item-idx">#${idx + 1}</span>
                            <span class="order-item-query">${escapeHtml(entry.search_query)}</span>
                        </div>
                        <span class="order-item-time">${escapeHtml(formatShortTime(entry.captured_at))}</span>
                    </div>
                    <div class="order-item-research mono">
                        <span>Avg Sold: <strong>${formatMoney(entry.avg_sold_price)}</strong></span>
                        <span>Sold ${entry.total_sold || 0} / Active ${entry.total_active || 0}</span>
                        <span>STR ${strText}</span>
                    </div>
                    <div class="order-item-specs">${escapeHtml(specs)}</div>
                    <div class="order-item-footer">
                        <label class="order-item-qty-wrap">
                            <span>Qty</span>
                            <input type="number" class="order-item-qty-input mono" data-order-qty="${escapeHtml(entry.id)}" value="${entry.qty}" min="1" step="1">
                        </label>
                        <div class="order-item-prices mono">
                            <span class="order-item-unit">${formatMoney(unitPrice)}/ea${floorBadge}</span>
                            <span class="order-item-total">${formatMoney(lineTotal)}</span>
                        </div>
                        <div class="order-item-btns">
                            <button type="button" class="btn-mini" data-order-action="edit" data-order-id="${escapeHtml(entry.id)}" title="Load back into Quick Price">Edit</button>
                            <button type="button" class="btn-mini btn-mini-danger" data-order-action="delete" data-order-id="${escapeHtml(entry.id)}" title="Remove from Order List">✕</button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    function applyOrderCalculation(quote, isLive) {
        orderCalcById = new Map();
        if (quote && Array.isArray(quote.items)) {
            for (const line of quote.items) {
                orderCalcById.set(line.row_id, line);
            }
        }
        lastOrderSummary = quote ? quote.summary : null;
        lastOrderIsLive = Boolean(isLive);
        renderOrderList();
    }

    function scheduleOrderRecalculate() {
        if (orderList.length === 0) {
            orderCalcById = new Map();
            lastOrderSummary = {
                total_units: 0,
                active_tier_key: 'tier_1',
                active_tier_label: '< 100 Units (Standard)',
                volume_multiplier: 1.0,
                grand_total: 0,
                units_to_next_tier: 0,
                next_tier_label: null,
                estimated_next_tier_savings: 0,
            };
            lastOrderIsLive = false;
            renderOrderList();
            return;
        }

        const items = orderList.map(orderEntryToQuoteItem);
        const fallback = calculateFallbackOrder(items);
        applyOrderCalculation(fallback, false);

        clearTimeout(orderQuoteTimer);
        orderQuoteTimer = setTimeout(async () => {
            const seq = ++orderQuoteSeq;
            try {
                const resp = await chrome.runtime.sendMessage({
                    type: 'CALCULATE_ORDER_QUOTE',
                    endpointUrl: currentEndpointUrl,
                    items,
                });
                if (seq !== orderQuoteSeq) return;
                if (resp && resp.ok && resp.quote) {
                    if (Number.isFinite(Number(resp.str_threshold))) {
                        lastStrThreshold = Number(resp.str_threshold);
                    }
                    applyOrderCalculation(resp.quote, true);
                }
            } catch (err) {
                // Keep instant local fallback already displayed
            }
        }, 90);
    }

    async function lockSnapshotIntoOrderList(snapshot, options = {}) {
        const fromAutoLock = Boolean(options.fromAutoLock);
        if (!snapshot || !snapshot.search_query || snapshot.avg_sold_price <= 0) {
            return { locked: false, index: -1, updated: false };
        }

        let targetIdx = -1;
        let updated = false;

        if (!fromAutoLock && editingOrderId) {
            targetIdx = orderList.findIndex((o) => o.id === editingOrderId);
            if (targetIdx !== -1) {
                orderList[targetIdx] = { ...snapshot, id: editingOrderId };
                editingOrderId = null;
                updated = true;
            }
        }

        if (targetIdx === -1) {
            const sig = specsSignature(snapshot);
            const existingIdx = orderList.findIndex(
                (o) => o.query_key === snapshot.query_key && specsSignature(o) === sig
            );
            if (existingIdx !== -1) {
                orderList[existingIdx] = { ...snapshot, id: orderList[existingIdx].id };
                targetIdx = existingIdx;
                updated = true;
            } else {
                orderList.push(snapshot);
                targetIdx = orderList.length - 1;
            }
        }

        await persistOrderList();
        scheduleOrderRecalculate();
        return { locked: true, index: targetIdx + 1, updated };
    }

    function loadOrderItemIntoQuickPrice(orderId) {
        const entry = orderList.find((o) => o.id === orderId);
        if (!entry) return;

        editingOrderId = entry.id;
        strManuallyEdited = entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== '';
        lastAppliedQueryKey = entry.query_key || entry.search_query.toLowerCase();

        elQuery.value = entry.search_query;
        elAvgSold.value = entry.avg_sold_price > 0 ? Number(entry.avg_sold_price).toFixed(2) : '';
        elTotalSold.value = entry.total_sold > 0 ? String(entry.total_sold) : '';
        elAvgActive.value = entry.avg_active_price > 0 ? Number(entry.avg_active_price).toFixed(2) : '';
        elTotalActive.value = entry.total_active > 0 ? String(entry.total_active) : '';
        elStr.value = entry.sell_through_rate !== null && entry.sell_through_rate !== undefined
            ? Number(entry.sell_through_rate).toFixed(1)
            : '';

        elType.value = entry.device_type || 'Laptop';
        elMake.value = entry.make || 'Other';
        setScreenSelection(entry.screen_tier || 'Medium', false);
        elBarebones.checked = Boolean(entry.is_barebones_baseline);
        if (elQty) elQty.value = String(entry.qty || 1);
        if (elUntested) elUntested.checked = entry.untested !== undefined ? Boolean(entry.untested) : true;
        if (elNoRam) elNoRam.checked = entry.no_ram !== undefined ? Boolean(entry.no_ram) : true;
        if (elNoSsd) elNoSsd.checked = entry.no_ssd !== undefined ? Boolean(entry.no_ssd) : true;
        if (elGpu) elGpu.checked = Boolean(entry.dedicated_gpu);
        if (elTouch) elTouch.checked = Boolean(entry.feature_touchscreen);
        if (el2in1) el2in1.checked = Boolean(entry.feature_2in1_x360);
        if (elRgb) elRgb.checked = Boolean(entry.feature_rgb);

        syncCaptureBannerFromInputs();
        refreshPreview();
        renderOrderList();
        switchTab('quote');
        setStatus(`Loaded locked item "${entry.search_query}" for editing. Click Update when done.`, 'info');
    }

    function resetQuickFeaturesForNewSearch() {
        editingOrderId = null;
        if (elQty) elQty.value = '1';
        if (elUntested) elUntested.checked = true;
        if (elNoRam) elNoRam.checked = true;
        if (elNoSsd) elNoSsd.checked = true;
        if (elGpu) elGpu.checked = false;
        if (elTouch) elTouch.checked = false;
        if (el2in1) el2in1.checked = false;
        if (elRgb) elRgb.checked = false;
    }

    // =========================================================
    // Full Report Generators (Text, Email, TSV, CSV, JSON)
    // =========================================================

    function buildFullTextReport() {
        const now = new Date();
        const title = reportTitle || 'B2B Pricing Order Report';
        const summary = lastOrderSummary || {
            total_units: orderList.reduce((acc, o) => acc + (parseInt(o.qty, 10) || 1), 0),
            active_tier_label: '< 100 Units (Standard)',
            grand_total: 0,
        };

        const lines = [
            `${title}`,
            `Generated: ${now.toLocaleString()}`,
            `Models: ${orderList.length} | Total Units: ${summary.total_units} | Tier: ${summary.active_tier_label}`,
            `Grand Total: ${formatMoney(summary.grand_total)}`,
            '============================================================',
        ];

        orderList.forEach((entry, idx) => {
            const calc = orderCalcById.get(entry.id);
            const unitPrice = calc ? calc.unit_price : 0;
            const lineTotal = calc ? calc.line_total : 0;
            const floorNote = calc && calc.floor_applied ? ' [Min Floor]' : '';
            const strStr = entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== ''
                ? `${Number(entry.sell_through_rate).toFixed(1)}%`
                : 'N/A';

            lines.push(`${idx + 1}. Search: ${entry.search_query}`);
            lines.push(`   eBay Data: Avg Sold ${formatMoney(entry.avg_sold_price)} | Sold ${entry.total_sold || 0} / Active ${entry.total_active || 0} | Avg Active ${formatMoney(entry.avg_active_price)} | STR ${strStr}`);
            lines.push(`   Specs: ${entry.device_type} | ${entry.make} | ${entry.screen_tier} Screen | ${buildSpecsSummaryFromObj(entry)}`);
            lines.push(`   Quote: Qty ${entry.qty} × ${formatMoney(unitPrice)} = ${formatMoney(lineTotal)}${floorNote}`);
            lines.push('');
        });

        lines.push('============================================================');
        lines.push(`TOTAL: ${summary.total_units} units | ${summary.active_tier_label} | GRAND TOTAL: ${formatMoney(summary.grand_total)}`);
        return lines.join('\n');
    }

    function buildFullTsvReport() {
        const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
        const summary = lastOrderSummary || { total_units: 0, active_tier_label: '', grand_total: 0 };
        const headers = [
            '#',
            'eBay Search Query',
            'Make',
            'Type',
            'Screen',
            'Specs',
            'Avg Sold $',
            'Total Sold',
            'Avg Active $',
            'Total Active',
            'STR %',
            'Qty',
            'Suggested Unit $',
            'Line Total $',
            'Captured At',
        ];

        const lines = [headers.join('\t')];
        orderList.forEach((entry, idx) => {
            const calc = orderCalcById.get(entry.id);
            lines.push([
                String(idx + 1),
                clean(entry.search_query),
                clean(entry.make),
                clean(entry.device_type),
                clean(entry.screen_tier),
                clean(buildSpecsSummaryFromObj(entry)),
                Number(entry.avg_sold_price || 0).toFixed(2),
                String(entry.total_sold || 0),
                Number(entry.avg_active_price || 0).toFixed(2),
                String(entry.total_active || 0),
                entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== ''
                    ? Number(entry.sell_through_rate).toFixed(1)
                    : '',
                String(entry.qty || 1),
                Number(calc ? calc.unit_price : 0).toFixed(2),
                Number(calc ? calc.line_total : 0).toFixed(2),
                clean(entry.captured_at ? new Date(entry.captured_at).toLocaleString() : ''),
            ].join('\t'));
        });

        lines.push([
            'TOTAL',
            clean(reportTitle || 'Order Report'),
            '',
            '',
            '',
            clean(summary.active_tier_label || ''),
            '',
            '',
            '',
            '',
            '',
            String(summary.total_units || 0),
            '',
            Number(summary.grand_total || 0).toFixed(2),
            '',
        ].join('\t'));

        return lines.join('\n');
    }

    function escapeCsvField(val) {
        const str = String(val ?? '');
        if (/[",\r\n]/.test(str)) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function downloadFullCsvReport() {
        const summary = lastOrderSummary || { total_units: 0, active_tier_label: '', grand_total: 0 };
        const headers = [
            '#',
            'eBay Search Query',
            'Make',
            'Type',
            'Screen',
            'Specs',
            'Avg Sold $',
            'Total Sold',
            'Avg Active $',
            'Total Active',
            'STR %',
            'Qty',
            'Suggested Unit $',
            'Line Total $',
            'Captured At',
        ];

        const rows = [headers.map(escapeCsvField).join(',')];
        orderList.forEach((entry, idx) => {
            const calc = orderCalcById.get(entry.id);
            rows.push([
                String(idx + 1),
                entry.search_query,
                entry.make,
                entry.device_type,
                entry.screen_tier,
                buildSpecsSummaryFromObj(entry),
                Number(entry.avg_sold_price || 0).toFixed(2),
                String(entry.total_sold || 0),
                Number(entry.avg_active_price || 0).toFixed(2),
                String(entry.total_active || 0),
                entry.sell_through_rate !== null && entry.sell_through_rate !== undefined && entry.sell_through_rate !== ''
                    ? Number(entry.sell_through_rate).toFixed(1)
                    : '',
                String(entry.qty || 1),
                Number(calc ? calc.unit_price : 0).toFixed(2),
                Number(calc ? calc.line_total : 0).toFixed(2),
                entry.captured_at ? new Date(entry.captured_at).toLocaleString() : '',
            ].map(escapeCsvField).join(','));
        });

        rows.push([
            'TOTAL',
            reportTitle || 'Order Report',
            '',
            '',
            '',
            summary.active_tier_label || '',
            '',
            '',
            '',
            '',
            '',
            String(summary.total_units || 0),
            '',
            Number(summary.grand_total || 0).toFixed(2),
            '',
        ].map(escapeCsvField).join(','));

        // Prepend UTF-8 BOM for clean Microsoft Excel compatibility
        const csvContent = '\uFEFF' + rows.join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const dateStamp = new Date().toISOString().slice(0, 10);
        const slug = (reportTitle || 'b2b-pricing-report')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'b2b-pricing-report';

        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-${dateStamp}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // =========================================================
    // Scraping & Auto-Lock on New Search
    // =========================================================

    async function applyScrapedData(data, mergedNote = '') {
        strManuallyEdited = false;

        const nextQueryKey = String(data.search_query || '').trim().toLowerCase();
        const isSameQuery = nextQueryKey !== '' && nextQueryKey === lastAppliedQueryKey;
        const isBrandNewSearch = nextQueryKey !== '' && lastAppliedQueryKey !== '' && nextQueryKey !== lastAppliedQueryKey;

        let autoLockMessage = '';

        // Auto-lock the outgoing search before replacing form with the new search
        if (isBrandNewSearch) {
            if (trackOrderListEnabled && autoLockEnabled) {
                const outgoing = makeOrderSnapshotFromForm();
                if (outgoing.search_query && outgoing.avg_sold_price > 0) {
                    const res = await lockSnapshotIntoOrderList(outgoing, { fromAutoLock: true });
                    if (res.locked) {
                        autoLockMessage = `Auto-locked "${outgoing.search_query}" (#${res.index}) • `;
                    }
                }
            }
            resetQuickFeaturesForNewSearch();
        }

        if (data.search_query) {
            elQuery.value = data.search_query;
            if (!isSameQuery) {
                const guessed = guessMetadataFromQuery(data.search_query);
                elType.value = guessed.deviceType;
                elMake.value = guessed.make;
                elBarebones.checked = guessed.barebones;
            }
        }

        if (isSameQuery && selectedScreen) {
            setScreenSelection(selectedScreen, false);
        } else {
            setScreenSelection(data.screen_tier || '', false);
        }

        lastAppliedQueryKey = nextQueryKey;

        elAvgSold.value = (data.avg_sold_price !== null && data.avg_sold_price !== undefined)
            ? Number(data.avg_sold_price).toFixed(2)
            : '';
        elTotalSold.value = (data.total_sold !== null && data.total_sold !== undefined)
            ? String(data.total_sold)
            : '';
        elAvgActive.value = (data.avg_active_price !== null && data.avg_active_price !== undefined)
            ? Number(data.avg_active_price).toFixed(2)
            : '';
        elTotalActive.value = (data.total_active !== null && data.total_active !== undefined)
            ? String(data.total_active)
            : '';

        if (data.sell_through_rate !== null && data.sell_through_rate !== undefined) {
            elStr.value = Number(data.sell_through_rate).toFixed(1);
            elStrHint.textContent = 'Extracted from eBay Research';
        } else {
            elStr.value = '';
            elStrHint.textContent = 'Auto-calculated from Sold & Active';
            recalcStrIfNeeded();
        }

        const { hasSold, hasActive } = getCaptureFlags();
        updateCapturePills(hasSold, hasActive);

        if (hasSold && hasActive) {
            setStatus(`${autoLockMessage}Both Sold + Active captured — Ready to lock in or copy!`, 'complete');
        } else if (hasSold && !hasActive) {
            setStatus(`${autoLockMessage}1 of 2: Sold captured. Switch to Active tab (or lock/copy Sold-only).`, 'partial');
        } else if (!hasSold && hasActive) {
            setStatus(`${autoLockMessage}1 of 2: Active captured. Switch to Sold tab for Avg Sold & STR.`, 'partial');
        } else {
            setStatus(`${autoLockMessage}No metrics detected on page — enter values manually or run a search.`, 'warn');
        }

        refreshPreview();
    }

    async function mergeWithQueryCache(scraped) {
        const q = (scraped.search_query || '').trim().toLowerCase();
        if (!q || !chrome.storage || !chrome.storage.local) {
            return { merged: scraped, note: '' };
        }

        try {
            const stored = await chrome.storage.local.get(CACHE_KEY);
            const prev = stored[CACHE_KEY];
            let merged = { ...scraped };
            let note = '';

            if (prev && prev.query_key === q) {
                if (merged.avg_sold_price === null && prev.avg_sold_price !== null) {
                    merged.avg_sold_price = prev.avg_sold_price;
                    note = ' + merged Sold';
                }
                if (merged.total_sold === null && prev.total_sold !== null) {
                    merged.total_sold = prev.total_sold;
                    note = ' + merged Sold';
                }
                if (merged.avg_active_price === null && prev.avg_active_price !== null) {
                    merged.avg_active_price = prev.avg_active_price;
                    note = note || ' + merged Active';
                }
                if (merged.total_active === null && prev.total_active !== null) {
                    merged.total_active = prev.total_active;
                    note = note || ' + merged Active';
                }
                if (merged.sell_through_rate === null && prev.sell_through_rate !== null) {
                    merged.sell_through_rate = prev.sell_through_rate;
                }
                if (prev.screen_tier) {
                    merged.screen_tier = prev.screen_tier;
                }
            }

            await chrome.storage.local.set({
                [CACHE_KEY]: {
                    query_key: q,
                    avg_sold_price: merged.avg_sold_price,
                    total_sold: merged.total_sold,
                    avg_active_price: merged.avg_active_price,
                    total_active: merged.total_active,
                    sell_through_rate: merged.sell_through_rate,
                    screen_tier: merged.screen_tier || '',
                },
            });

            return { merged, note };
        } catch (err) {
            return { merged: scraped, note: '' };
        }
    }

    async function scrapeActiveTab(options = {}) {
        const silent = Boolean(options.silent);
        if (!silent) {
            setStatus('Reading eBay Seller Hub page...', 'info');
        }
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab || !tab.id) {
                if (!silent) {
                    setStatus('No active browser tab found. You can enter values manually.', 'warn');
                    refreshPreview();
                }
                return;
            }

            if (!isEbayResearchUrl(tab.url)) {
                if (!silent) {
                    setStatus('Not on eBay Seller Hub Product Research — manual entry mode.', 'warn');
                    refreshPreview();
                }
                return;
            }

            let response = null;
            try {
                response = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_EBAY_RESEARCH' });
            } catch (err) {
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['scripts/content-ebay-research.js'],
                });
                response = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_EBAY_RESEARCH' });
            }

            if (response && response.ok) {
                const { merged, note } = await mergeWithQueryCache(response);
                await applyScrapedData(merged, note);
            } else if (!silent) {
                setStatus('Could not extract metrics — enter values manually below.', 'warn');
                refreshPreview();
            }
        } catch (err) {
            if (!silent) {
                setStatus(`Scrape unavailable (${err.message}). Manual entry enabled.`, 'warn');
                refreshPreview();
            }
        }
    }

    function scheduleAutoScrape(delayMs = 350) {
        if (!liveWatchEnabled) return;
        clearTimeout(tabScrapeTimer);
        tabScrapeTimer = setTimeout(() => {
            scrapeActiveTab({ silent: true });
        }, delayMs);
    }

    async function copyText(text, buttonEl, successLabel) {
        const originalLabel = buttonEl ? buttonEl.textContent : '';
        try {
            await navigator.clipboard.writeText(text);
        } catch (err) {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }

        if (buttonEl && successLabel) {
            buttonEl.textContent = successLabel;
            buttonEl.classList.add('btn-copied');
            setTimeout(() => {
                buttonEl.textContent = originalLabel;
                buttonEl.classList.remove('btn-copied');
            }, 1600);
        }
    }

    function validateBeforeAction(payload, actionLabel = 'copying') {
        if (!payload.search_query) {
            switchTab('data');
            setStatus(`Enter a Search Query / Model before ${actionLabel}.`, 'warn');
            elQuery.focus();
            return false;
        }
        if (payload.avg_sold_price <= 0) {
            switchTab('data');
            setStatus(`Enter an Avg Sold Price > 0 before ${actionLabel}.`, 'warn');
            elAvgSold.focus();
            return false;
        }
        if (!selectedScreen) {
            switchTab('quote');
            nudgeScreenPicker();
            return false;
        }
        return true;
    }

    // =========================================================
    // Event Listeners
    // =========================================================

    if (btnLockSearch) {
        btnLockSearch.addEventListener('click', async () => {
            const payload = buildPayload();
            if (!validateBeforeAction(payload, 'locking in')) return;

            if (!trackOrderListEnabled) {
                trackOrderListEnabled = true;
                syncOrderTrackingSettingsUI();
                if (window.PricingExtStorage) {
                    await window.PricingExtStorage.saveSettings({ trackOrderList: true });
                }
            }

            const snapshot = makeOrderSnapshotFromForm();
            const res = await lockSnapshotIntoOrderList(snapshot, { fromAutoLock: false });
            if (res.locked) {
                const origText = btnLockSearch.textContent;
                btnLockSearch.textContent = res.updated ? `✓ Updated #${res.index}!` : `✓ Locked (#${res.index})!`;
                btnLockSearch.classList.add('btn-copied');
                setStatus(
                    res.updated
                        ? `Updated "${snapshot.search_query}" in Order List (#${res.index}).`
                        : `Locked "${snapshot.search_query}" into Order List (#${res.index}) — ready for next search!`,
                    'ok'
                );
                setTimeout(() => {
                    btnLockSearch.classList.remove('btn-copied');
                    updateLockHintBar();
                }, 1500);
            }
        });
    }

    if (btnViewOrderList) {
        btnViewOrderList.addEventListener('click', () => switchTab('order'));
    }

    btnCopyJson.addEventListener('click', async () => {
        const payload = buildPayload();
        if (!validateBeforeAction(payload, 'copying')) return;
        await copyText(JSON.stringify(payload), btnCopyJson, '✓ Copied JSON!');
        setStatus('JSON copied (with Qty & all toggles) — Ctrl+V into Pricing Grid Paste Bar.', 'ok');
    });

    btnCopyTsv.addEventListener('click', async () => {
        const payload = buildPayload();
        if (!validateBeforeAction(payload, 'copying')) return;
        await copyText(buildTsvRow(payload), btnCopyTsv, '✓ Copied TSV!');
        setStatus('TSV row copied — Ctrl+V into Excel, Google Sheets, or Pricing Grid.', 'ok');
    });

    btnSendXampp.addEventListener('click', async () => {
        const payload = buildPayload();
        if (!validateBeforeAction(payload, 'sending')) return;

        const origText = btnSendXampp.textContent;
        btnSendXampp.disabled = true;
        btnSendXampp.textContent = 'Sending...';
        setStatus('Sending to local XAMPP server...', 'info');

        try {
            const resp = await chrome.runtime.sendMessage({
                type: 'SEND_TO_LOCAL_APP',
                endpointUrl: currentEndpointUrl,
                payload,
            });

            if (resp && resp.ok) {
                btnSendXampp.textContent = '✓ Saved!';
                btnSendXampp.classList.add('btn-copied');
                setStatus('Saved directly to XAMPP SQLite (refresh Research or type in Grid).', 'ok');
                setTimeout(() => {
                    btnSendXampp.textContent = origText;
                    btnSendXampp.classList.remove('btn-copied');
                    btnSendXampp.disabled = false;
                }, 1800);
            } else {
                btnSendXampp.textContent = origText;
                btnSendXampp.disabled = false;
                setStatus((resp && resp.error) || 'Failed to send to XAMPP.', 'warn');
            }
        } catch (err) {
            btnSendXampp.textContent = origText;
            btnSendXampp.disabled = false;
            setStatus(`Send failed: ${err.message}`, 'warn');
        }
    });

    // Order List item delegation (inline Qty, Edit, Delete)
    if (elOrderListContainer) {
        elOrderListContainer.addEventListener('input', async (e) => {
            const input = e.target.closest('input[data-order-qty]');
            if (!input) return;
            const id = input.dataset.orderQty;
            const entry = orderList.find((o) => o.id === id);
            if (!entry) return;
            const qty = Math.max(1, parseInt(input.value, 10) || 1);
            entry.qty = qty;
            await persistOrderList();
            scheduleOrderRecalculate();
        });

        elOrderListContainer.addEventListener('click', async (e) => {
            const btn = e.target.closest('button[data-order-action]');
            if (!btn) return;
            const id = btn.dataset.orderId;
            const action = btn.dataset.orderAction;

            if (action === 'edit') {
                loadOrderItemIntoQuickPrice(id);
            } else if (action === 'delete') {
                const idx = orderList.findIndex((o) => o.id === id);
                if (idx !== -1) {
                    const removed = orderList.splice(idx, 1)[0];
                    if (editingOrderId === id) editingOrderId = null;
                    await persistOrderList();
                    scheduleOrderRecalculate();
                    setStatus(`Removed "${removed.search_query}" from Order List.`, 'info');
                }
            }
        });
    }

    // Full Report Export & Send Actions
    if (btnCopyFullReport) {
        btnCopyFullReport.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            const text = buildFullTextReport();
            await copyText(text, btnCopyFullReport, '✓ Report Copied!');
            setStatus(`Full report copied (${orderList.length} locked search${orderList.length === 1 ? '' : 'es'}) — ready to paste into Email/WhatsApp.`, 'ok');
        });
    }

    if (btnEmailReport) {
        btnEmailReport.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            const text = buildFullTextReport();
            const summary = lastOrderSummary || { total_units: 0, grand_total: 0 };
            const subj = `${reportTitle || 'B2B Pricing Report'} (${orderList.length} Models, ${summary.total_units} Units — ${formatMoney(summary.grand_total)})`;

            // Also copy full text to clipboard in case email client truncates long mailto bodies
            await copyText(text, btnEmailReport, '✓ Email Ready!');

            const maxMailtoBody = 1750;
            const body = text.length > maxMailtoBody
                ? `${text.slice(0, maxMailtoBody)}\n\n[Full report also copied to clipboard — press Ctrl+V if truncated]`
                : text;
            const mailtoUrl = `mailto:?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
            window.open(mailtoUrl, '_blank');
            setStatus('Opened email draft with full report (also copied to clipboard).', 'ok');
        });
    }

    if (btnCopyOrderTsv) {
        btnCopyOrderTsv.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            await copyText(buildFullTsvReport(), btnCopyOrderTsv, '✓ Copied!');
            setStatus(`Full Order Report copied as Excel TSV (${orderList.length} rows).`, 'ok');
        });
    }

    if (btnDownloadOrderCsv) {
        btnDownloadOrderCsv.addEventListener('click', () => {
            if (orderList.length === 0) return;
            downloadFullCsvReport();
            setStatus(`Downloaded full Order Report CSV (${orderList.length} locked searches).`, 'ok');
        });
    }

    if (btnCopyOrderJson) {
        btnCopyOrderJson.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            const records = orderList.map(orderEntryToResearchPayload);
            await copyText(JSON.stringify(records), btnCopyOrderJson, '✓ Copied All JSON!');
            setStatus(`Copied all ${records.length} locked searches as JSON — paste into Pricing Grid Paste Bar!`, 'ok');
        });
    }

    if (btnSendAllXampp) {
        btnSendAllXampp.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            const origText = btnSendAllXampp.textContent;
            btnSendAllXampp.disabled = true;
            btnSendAllXampp.textContent = 'Sending...';
            setStatus(`Sending ${orderList.length} locked search(es) to XAMPP...`, 'info');

            try {
                const records = orderList.map(orderEntryToResearchPayload);
                const resp = await chrome.runtime.sendMessage({
                    type: 'SEND_BATCH_TO_LOCAL_APP',
                    endpointUrl: currentEndpointUrl,
                    records,
                });

                if (resp && resp.ok) {
                    const count = (resp.data && resp.data.count) || records.length;
                    btnSendAllXampp.textContent = `✓ Sent ${count}!`;
                    btnSendAllXampp.classList.add('btn-copied');
                    setStatus(`Saved all ${count} locked search(es) to XAMPP SQLite Research DB.`, 'ok');
                    setTimeout(() => {
                        btnSendAllXampp.textContent = origText;
                        btnSendAllXampp.classList.remove('btn-copied');
                        btnSendAllXampp.disabled = orderList.length === 0;
                    }, 1800);
                } else {
                    btnSendAllXampp.textContent = origText;
                    btnSendAllXampp.disabled = orderList.length === 0;
                    setStatus((resp && resp.error) || 'Failed to send batch to XAMPP.', 'warn');
                }
            } catch (err) {
                btnSendAllXampp.textContent = origText;
                btnSendAllXampp.disabled = orderList.length === 0;
                setStatus(`Batch send failed: ${err.message}`, 'warn');
            }
        });
    }

    if (btnClearOrderList) {
        btnClearOrderList.addEventListener('click', async () => {
            if (orderList.length === 0) return;
            if (!clearConfirmArmed) {
                clearConfirmArmed = true;
                btnClearOrderList.textContent = 'Click again to clear all';
                clearTimeout(clearConfirmTimer);
                clearConfirmTimer = setTimeout(() => {
                    clearConfirmArmed = false;
                    btnClearOrderList.textContent = 'Clear List';
                }, 3200);
                return;
            }
            clearTimeout(clearConfirmTimer);
            clearConfirmArmed = false;
            btnClearOrderList.textContent = 'Clear List';
            orderList = [];
            editingOrderId = null;
            await persistOrderList();
            scheduleOrderRecalculate();
            setStatus('Order List cleared.', 'info');
        });
    }

    // Settings Drawer Controls
    btnSettingsToggle.addEventListener('click', () => {
        const isHidden = settingsDrawer.classList.toggle('hidden');
        btnSettingsToggle.classList.toggle('is-open', !isHidden);
    });

    if (elTrackOrderList) {
        elTrackOrderList.addEventListener('change', async () => {
            trackOrderListEnabled = elTrackOrderList.checked;
            syncOrderTrackingSettingsUI();
            if (window.PricingExtStorage) {
                await window.PricingExtStorage.saveSettings({ trackOrderList: trackOrderListEnabled });
            }
            setStatus(
                trackOrderListEnabled
                    ? 'Order List tracking enabled.'
                    : 'Order List tracking paused (existing locked items kept).',
                'info'
            );
        });
    }

    if (elAutoLock) {
        elAutoLock.addEventListener('change', async () => {
            autoLockEnabled = elAutoLock.checked;
            syncOrderTrackingSettingsUI();
            if (window.PricingExtStorage) {
                await window.PricingExtStorage.saveSettings({ autoLockOnNewSearch: autoLockEnabled });
            }
            setStatus(
                autoLockEnabled
                    ? 'Auto-Lock ON: previous search locks automatically when a new search runs.'
                    : 'Auto-Lock OFF: use 🔒 Lock In Search manually when ready.',
                'info'
            );
        });
    }

    async function handleReportTitleChange(val) {
        reportTitle = String(val || '').trim();
        if (elSettingsReportTitle && elSettingsReportTitle.value !== val) {
            elSettingsReportTitle.value = val;
        }
        if (elOrderReportTitle && elOrderReportTitle.value !== val) {
            elOrderReportTitle.value = val;
        }
        if (window.PricingExtStorage) {
            await window.PricingExtStorage.saveSettings({ reportTitle });
        }
    }

    if (elSettingsReportTitle) {
        elSettingsReportTitle.addEventListener('input', () => handleReportTitleChange(elSettingsReportTitle.value));
    }
    if (elOrderReportTitle) {
        elOrderReportTitle.addEventListener('input', () => handleReportTitleChange(elOrderReportTitle.value));
    }

    btnSaveUrl.addEventListener('click', async () => {
        const next = await window.PricingExtStorage.saveSettings({
            endpointUrl: elEndpointUrl.value,
        });
        currentEndpointUrl = next.endpointUrl;
        elEndpointUrl.value = currentEndpointUrl;
        settingsDrawer.classList.add('hidden');
        btnSettingsToggle.classList.remove('is-open');
        setStatus('Local XAMPP endpoint URL saved.', 'ok');
    });

    btnResetUrl.addEventListener('click', async () => {
        const next = await window.PricingExtStorage.resetSettings();
        currentEndpointUrl = next.endpointUrl;
        elEndpointUrl.value = currentEndpointUrl;
        setStatus('Reset XAMPP URL back to default.', 'info');
    });

    if (btnLiveToggle) {
        btnLiveToggle.addEventListener('click', async () => {
            liveWatchEnabled = !liveWatchEnabled;
            renderLiveToggle();
            if (window.PricingExtStorage) {
                await window.PricingExtStorage.saveSettings({ liveWatch: liveWatchEnabled });
            }
            if (liveWatchEnabled) {
                await scrapeActiveTab({ silent: false });
            } else {
                setStatus('Auto-capture paused. Click ON to resume or ↻ to refresh.', 'info');
            }
        });
    }

    btnRescrape.addEventListener('click', () => scrapeActiveTab({ silent: false }));

    if (chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((message, sender) => {
            if (!liveWatchEnabled || !message || message.type !== 'EBAY_RESEARCH_METRICS_UPDATED' || !message.data) {
                return;
            }
            chrome.tabs.query({ active: true, currentWindow: true }).then(async ([activeTab]) => {
                if (!activeTab || (sender.tab && sender.tab.id !== activeTab.id)) {
                    return;
                }
                const { merged, note } = await mergeWithQueryCache(message.data);
                await applyScrapedData(merged, note);
            }).catch(() => {});
        });
    }

    if (chrome.tabs && chrome.tabs.onActivated) {
        chrome.tabs.onActivated.addListener(() => scheduleAutoScrape(250));
    }

    if (chrome.tabs && chrome.tabs.onUpdated) {
        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            if (!liveWatchEnabled || !tab || !tab.active) return;
            if (changeInfo.status === 'complete' || changeInfo.url) {
                if (isEbayResearchUrl(tab.url)) {
                    scheduleAutoScrape(450);
                }
            }
        });
    }

    elStr.addEventListener('input', () => {
        strManuallyEdited = elStr.value.trim() !== '';
        refreshPreview();
    });

    [elAvgSold, elTotalSold, elAvgActive, elTotalActive].forEach((el) => {
        el.addEventListener('input', () => {
            recalcStrIfNeeded();
            syncCaptureBannerFromInputs();
            refreshPreview();
        });
    });

    tabButtons.forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    screenButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            setScreenSelection(btn.dataset.screen, true);
            refreshPreview();
        });
    });

    [elQty, elUntested, elNoRam, elNoSsd, elGpu, elTouch, el2in1, elRgb].forEach((el) => {
        if (!el) return;
        el.addEventListener('input', refreshPreview);
        el.addEventListener('change', refreshPreview);
    });

    [elQuery, elType, elMake, elBarebones].forEach((el) => {
        el.addEventListener('input', refreshPreview);
        el.addEventListener('change', refreshPreview);
    });

    // Boot
    (async () => {
        if (window.PricingExtStorage) {
            const settings = await window.PricingExtStorage.getSettings();
            currentEndpointUrl = settings.endpointUrl;
            liveWatchEnabled = settings.liveWatch !== false;
            trackOrderListEnabled = settings.trackOrderList !== false;
            autoLockEnabled = settings.autoLockOnNewSearch !== false;
            reportTitle = settings.reportTitle || '';
            elEndpointUrl.value = currentEndpointUrl;
            orderList = await window.PricingExtStorage.getOrderList();
        }
        renderLiveToggle();
        syncOrderTrackingSettingsUI();
        scheduleOrderRecalculate();

        if (liveWatchEnabled) {
            await scrapeActiveTab({ silent: false });
        } else {
            setStatus('Auto-capture paused. Click ON to resume or ↻ to refresh.', 'info');
            refreshPreview();
        }
    })();
})();
