/**
 * Warehouse Inventory Sub-System Controller (warehouse_inventory.js)
 * Coordinates Unified Inventory Hub modal:
 * - Rapid Inbound Intake with Smart Inferred Pricing & Auto-Consolidate
 * - Dynamic Any-Shelf Audit & Sync Reconciliation (works on single-shelf views AND Smart Inventory Finder)
 * - Live Sold Tracking & SmartFinder/AppSync synchronization
 */

let __inferredPriceValue = 0.00;
let __inferPriceTimeout = null;
let __activeAuditLoc = '';
let __activeAuditSector = 'ALL';

function isInventoryModalOpen() {
    const modal = document.getElementById('warehouse-inventory-modal');
    return Boolean(modal && modal.style.display === 'flex');
}

function openInventoryModal(tab = 'intake', options = {}) {
    const modal = document.getElementById('warehouse-inventory-modal');
    if (!modal) return;

    modal.style.display = 'flex';

    // Show "Clone Active Row" button when SmartFinder has an active item
    const cloneBtn = document.getElementById('btn-intake-clone-active');
    if (cloneBtn) {
        const hasActiveRow = Boolean(window.SmartFinder && typeof window.SmartFinder.getActiveItem === 'function' && window.SmartFinder.getActiveItem());
        cloneBtn.style.display = hasActiveRow ? 'inline-flex' : 'none';
    }

    const locInput = document.getElementById('intake-loc');
    const sectorSelect = document.getElementById('intake-sector');
    const auditLocIn = document.getElementById('audit-shelf-input');
    const auditSecSel = document.getElementById('audit-sector-select');

    // Determine target location & sector from options or page metadata
    const meta = document.getElementById('warehouse-metadata');
    const pageLoc = meta ? (meta.dataset.locationCode || '') : '';
    const pageSector = meta ? (meta.dataset.sector || 'Laptops') : 'Laptops';

    const targetLoc = (options && options.locationCode !== undefined)
        ? String(options.locationCode || '').trim()
        : (locInput && locInput.value.trim() ? locInput.value.trim() : pageLoc);

    const targetSector = (options && options.sector && options.sector !== 'Master' && options.sector !== 'ALL')
        ? String(options.sector)
        : (sectorSelect ? sectorSelect.value : (pageSector === 'Master' ? 'Laptops' : pageSector));

    if (locInput && targetLoc) locInput.value = targetLoc;
    if (sectorSelect && targetSector) {
        sectorSelect.value = targetSector;
        onIntakeSectorChange(targetSector);
    } else if (sectorSelect) {
        onIntakeSectorChange(sectorSelect.value);
    }

    if (options && options.prefill) {
        applyPrefillToIntakeForm(options.prefill);
    }

    if (auditLocIn && targetLoc) {
        auditLocIn.value = targetLoc;
    }
    if (auditSecSel) {
        if (options && options.auditSector) {
            auditSecSel.value = options.auditSector;
        } else if (!pageLoc || pageLoc === 'GLOBAL') {
            auditSecSel.value = 'ALL';
        }
    }

    syncIntakeHeaderBadges();
    switchInventoryTab(tab);

    if (tab === 'intake') {
        setTimeout(() => {
            if (locInput && !locInput.value.trim()) {
                locInput.focus();
            } else {
                const brandInput = document.getElementById('intake-brand');
                if (brandInput) {
                    brandInput.focus();
                    if (options && options.prefill) {
                        const qtyIn = document.getElementById('intake-qty');
                        if (qtyIn) { qtyIn.focus(); qtyIn.select(); }
                    }
                }
            }
        }, 50);
    } else if (tab === 'deplete') {
        if (targetLoc) {
            loadDynamicShelfAudit(targetLoc, auditSecSel ? auditSecSel.value : 'ALL');
        } else {
            setTimeout(() => auditLocIn && auditLocIn.focus(), 50);
        }
    }
}

function closeInventoryModal() {
    const modal = document.getElementById('warehouse-inventory-modal');
    if (modal) {
        modal.style.display = 'none';
        const intakeStatus = document.getElementById('quick-intake-status');
        if (intakeStatus) intakeStatus.style.display = 'none';
        const depleteStatus = document.getElementById('modal-deplete-status');
        if (depleteStatus) depleteStatus.style.display = 'none';
    }
}

function syncIntakeHeaderBadges() {
    const locInput = document.getElementById('intake-loc');
    const sectorSelect = document.getElementById('intake-sector');
    const locBadge = document.getElementById('inv-modal-loc-badge');
    const secBadge = document.getElementById('inv-modal-sector-badge');
    const submitLabel = document.getElementById('intake-submit-label');
    const consLabel = document.getElementById('intake-consolidate-label');

    const locVal = locInput ? locInput.value.trim() : '';
    const secVal = sectorSelect ? sectorSelect.value : 'Laptops';

    if (locBadge) locBadge.textContent = '📍 ' + (locVal || 'GLOBAL');
    if (secBadge) secBadge.textContent = secVal || 'Laptops';
    if (submitLabel) submitLabel.textContent = locVal ? `Commit to Shelf ${locVal}` : 'Commit to Shelf';
    if (consLabel) consLabel.textContent = `⚡ Auto-Consolidate: Increment quantity if identical spec is already on Shelf ${locVal || '(target)'}`;
}

function onIntakeSectorChange(sector) {
    const groups = document.querySelectorAll('.intake-specs-group');
    groups.forEach(group => {
        const isActive = group.id === 'intake-specs-' + sector;
        group.style.display = isActive ? 'grid' : 'none';
        // Disable hidden group inputs so FormData never submits blank duplicate keys
        group.querySelectorAll('input, select, textarea').forEach(el => {
            el.disabled = !isActive;
        });
    });
    syncIntakeHeaderBadges();
    debounceInferPrice();
}

function applyPrefillToIntakeForm(item) {
    if (!item) return;
    const form = document.getElementById('wh-quick-intake-form');
    if (!form) return;

    const sector = item.sector || 'Laptops';
    const sectorSelect = document.getElementById('intake-sector');
    if (sectorSelect) {
        sectorSelect.value = sector;
        onIntakeSectorChange(sector);
    }

    const setField = (selector, val) => {
        const el = form.querySelector(selector);
        if (el && !el.disabled && val !== undefined && val !== null) {
            el.value = String(val);
        }
    };

    setField('#intake-loc', item.location_code || '');
    setField('#intake-brand', item.brand || '');
    setField('#intake-model', item.model || '');
    setField('#intake-condition', item.condition || 'B Grade');
    setField('#intake-price', Number(item.price || 0).toFixed(2));
    setField('#intake-qty', '1');
    setField('#intake-notes', item.notes || '');

    const activeGroup = document.getElementById('intake-specs-' + sector);
    if (activeGroup) {
        const setInGroup = (name, val) => {
            const el = activeGroup.querySelector(`[name="${name}"]`);
            if (el && val !== undefined && val !== null) el.value = String(val);
        };
        setInGroup('series', item.series || '');
        setInGroup('cpu', item.cpu || '');
        setInGroup('gen', item.gen || '');
        setInGroup('ram', item.ram || '');
        setInGroup('storage', item.storage || '');
        setInGroup('battery', item.battery || '');
        setInGroup('gpu', item.gpu || '');
        setInGroup('cpu_gen', item.cpu_gen || item.cpu || '');
        setInGroup('gaming_category', item.gaming_category || '');
        setInGroup('type', item.type || '');
        setInGroup('voltage', item.voltage || '');
    }

    syncIntakeHeaderBadges();
    debounceInferPrice();
}

function cloneActiveSmartFinderRowToIntake() {
    if (!window.SmartFinder || typeof window.SmartFinder.getActiveItem !== 'function') return;
    const item = window.SmartFinder.getActiveItem();
    if (!item) return;
    switchInventoryTab('intake');
    applyPrefillToIntakeForm(item);
    const qtyIn = document.getElementById('intake-qty');
    if (qtyIn) { qtyIn.focus(); qtyIn.select(); }
}

function switchInventoryTab(tabName) {
    const intakeBtn = document.getElementById('tab-btn-intake');
    const depleteBtn = document.getElementById('tab-btn-deplete');
    const intakePane = document.getElementById('inv-tab-pane-intake');
    const depletePane = document.getElementById('inv-tab-pane-deplete');

    if (!intakePane || !depletePane) return;

    if (tabName === 'intake') {
        intakePane.style.display = 'block';
        depletePane.style.display = 'none';
        if (intakeBtn) {
            intakeBtn.style.borderBottom = '3px solid #facc15';
            intakeBtn.style.fontWeight = '800';
            intakeBtn.style.color = 'var(--text-main, #0f172a)';
        }
        if (depleteBtn) {
            depleteBtn.style.borderBottom = '3px solid transparent';
            depleteBtn.style.fontWeight = '700';
            depleteBtn.style.color = 'var(--text-secondary, #64748b)';
        }
        syncIntakeHeaderBadges();
    } else {
        intakePane.style.display = 'none';
        depletePane.style.display = 'block';
        if (depleteBtn) {
            depleteBtn.style.borderBottom = '3px solid #facc15';
            depleteBtn.style.fontWeight = '800';
            depleteBtn.style.color = 'var(--text-main, #0f172a)';
        }
        if (intakeBtn) {
            intakeBtn.style.borderBottom = '3px solid transparent';
            intakeBtn.style.fontWeight = '700';
            intakeBtn.style.color = 'var(--text-secondary, #64748b)';
        }

        const auditLocIn = document.getElementById('audit-shelf-input');
        const intakeLocIn = document.getElementById('intake-loc');
        if (auditLocIn && !auditLocIn.value.trim() && intakeLocIn && intakeLocIn.value.trim()) {
            auditLocIn.value = intakeLocIn.value.trim();
        }
        const shelfVal = auditLocIn ? auditLocIn.value.trim() : '';
        if (shelfVal && shelfVal !== __activeAuditLoc) {
            loadDynamicShelfAudit(shelfVal);
        } else {
            recalculateReconcileStats();
            const filterIn = document.getElementById('modal-deplete-filter');
            if (filterIn && shelfVal) setTimeout(() => filterIn.focus(), 50);
            else if (auditLocIn) setTimeout(() => auditLocIn.focus(), 50);
        }
    }
}

// ==========================================
// SMART SOLD PRICE INFERENCE
// ==========================================

function debounceInferPrice() {
    clearTimeout(__inferPriceTimeout);
    __inferPriceTimeout = setTimeout(fetchInferredPrice, 250);
}

async function fetchInferredPrice() {
    const brandIn = document.getElementById('intake-brand');
    const modelIn = document.getElementById('intake-model');
    const cpuIn = document.getElementById('intake-cpu');
    const priceIn = document.getElementById('intake-price');
    const sectorSel = document.getElementById('intake-sector');

    const brand = brandIn ? brandIn.value.trim() : '';
    const model = modelIn ? modelIn.value.trim() : '';
    const cpu = cpuIn && !cpuIn.disabled ? cpuIn.value.trim() : '';
    const sector = sectorSel ? sectorSel.value : 'Laptops';

    if (brand.length < 2 && model.length < 2 && cpu.length < 2) {
        hideSmartPriceBanner();
        return;
    }

    try {
        const url = new URL('api/infer_price.php', window.location.href);
        url.searchParams.set('brand', brand);
        url.searchParams.set('model', model);
        url.searchParams.set('cpu', cpu);
        url.searchParams.set('sector', sector);

        const res = await fetch(url.toString(), { credentials: 'same-origin' });
        const data = await res.json().catch(() => null);

        if (data && data.success && data.inferred_price) {
            __inferredPriceValue = parseFloat(data.inferred_price);
            showSmartPriceBanner(data);

            // Auto-fill price if field is 0 or previously auto-filled
            if (priceIn && (parseFloat(priceIn.value || '0') === 0 || priceIn.dataset.autoFilled === 'true')) {
                priceIn.value = __inferredPriceValue.toFixed(2);
                priceIn.dataset.autoFilled = 'true';
            }
        } else {
            hideSmartPriceBanner();
        }
    } catch (err) {
        console.error('Smart Price Inference Error:', err);
    }
}

function showSmartPriceBanner(data) {
    const banner = document.getElementById('smart-price-banner');
    const summary = document.getElementById('smart-price-summary');
    const detail = document.getElementById('smart-price-detail');
    const valSpan = document.getElementById('smart-price-val');
    const headerBadge = document.getElementById('smart-price-badge-header');

    if (!banner) return;

    banner.style.display = 'flex';
    if (headerBadge) headerBadge.style.display = 'inline-block';

    const priceFormatted = `$${__inferredPriceValue.toFixed(2)}`;
    if (summary) summary.innerHTML = `💡 Inferred Sold Price: <strong>${priceFormatted}</strong>`;
    if (detail) detail.textContent = data.summary || 'Based on matching past sales database.';
    if (valSpan) valSpan.textContent = __inferredPriceValue.toFixed(2);
}

function hideSmartPriceBanner() {
    const banner = document.getElementById('smart-price-banner');
    const headerBadge = document.getElementById('smart-price-badge-header');
    if (banner) banner.style.display = 'none';
    if (headerBadge) headerBadge.style.display = 'none';
}

function applyInferredPrice() {
    const priceIn = document.getElementById('intake-price');
    if (priceIn && __inferredPriceValue > 0) {
        priceIn.value = __inferredPriceValue.toFixed(2);
        priceIn.dataset.autoFilled = 'false';
        priceIn.focus();
        priceIn.select();
    }
}

// ==========================================
// QUICK INBOUND INTAKE AJAX SUBMISSION
// ==========================================

async function submitQuickIntakeAjax(e) {
    e.preventDefault();
    const form = e.target;
    const submitBtn = document.getElementById('btn-quick-intake-submit');
    const statusBox = document.getElementById('quick-intake-status');
    const formData = new FormData(form);

    const locVal = String(formData.get('location_code') || '').trim();
    const sectorVal = String(formData.get('sector') || 'Laptops');
    if (!locVal) {
        const locIn = document.getElementById('intake-loc');
        if (locIn) locIn.focus();
        return;
    }

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>⏳</span> Committing...';
    }

    try {
        const response = await fetch(window.location.href, {
            method: 'POST',
            body: formData,
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        const resData = await response.json().catch(() => null);

        if (response.ok && (!resData || resData.success !== false)) {
            const actionNote = resData && resData.consolidated ? ' (auto-consolidated qty)' : '';
            if (statusBox) {
                statusBox.style.display = 'block';
                statusBox.style.background = '#dcfce7';
                statusBox.style.color = '#166534';
                statusBox.style.border = '1px solid #86efac';
                statusBox.innerHTML = `✅ Committed ${escapeHtml(formData.get('quantity'))}x <strong>${escapeHtml(formData.get('brand'))} ${escapeHtml(formData.get('model'))}</strong> to Shelf <strong>${escapeHtml(locVal)}</strong>${actionNote}!`;
            }

            // Preserve Target Shelf, Sector & Brand for rapid back-to-back intake
            const preservedBrand = formData.get('brand');
            form.reset();
            hideSmartPriceBanner();

            const locIn = document.getElementById('intake-loc');
            if (locIn) locIn.value = locVal;
            const secSel = document.getElementById('intake-sector');
            if (secSel) {
                secSel.value = sectorVal;
                onIntakeSectorChange(sectorVal);
            }
            const brandIn = document.getElementById('intake-brand');
            if (brandIn) {
                brandIn.value = preservedBrand;
                const modelIn = document.getElementById('intake-model');
                if (modelIn) modelIn.focus();
            }
            const priceIn = document.getElementById('intake-price');
            if (priceIn) priceIn.dataset.autoFilled = '';

            // Invalidate cached audit snapshot so switching to Audit tab reloads fresh rows
            if (__activeAuditLoc && __activeAuditLoc.toLowerCase() === locVal.toLowerCase()) {
                __activeAuditLoc = '';
            }

            const notifyEng = window.Notifications || window.IQA_Notify;
            if (notifyEng && typeof notifyEng.success === 'function') {
                notifyEng.success(`Committed ${formData.get('quantity')}x ${formData.get('brand')} ${formData.get('model')} → ${locVal}`);
            }

            if (window.SmartFinder && typeof window.SmartFinder.refresh === 'function') {
                window.SmartFinder.refresh();
            }
            if (window.AppSync && typeof window.AppSync.sync === 'function' && document.getElementById('inventory-list')) {
                window.AppSync.sync('inventory-list', true);
            }
            if (typeof updateTotalQuantityHeader === 'function') {
                updateTotalQuantityHeader();
            }

            setTimeout(() => {
                if (statusBox) {
                    statusBox.style.transition = 'opacity 0.4s';
                    statusBox.style.opacity = '0';
                    setTimeout(() => {
                        statusBox.style.display = 'none';
                        statusBox.style.opacity = '1';
                    }, 400);
                }
            }, 3200);
        } else {
            const err = resData && (resData.message || resData.error) ? (resData.message || resData.error) : 'Failed to commit item.';
            if (statusBox) {
                statusBox.style.display = 'block';
                statusBox.style.background = '#fee2e2';
                statusBox.style.color = '#991b1b';
                statusBox.style.border = '1px solid #fca5a5';
                statusBox.innerHTML = `❌ Error: ${escapeHtml(err)}`;
            }
        }
    } catch (err) {
        console.error('Intake Error:', err);
        if (statusBox) {
            statusBox.style.display = 'block';
            statusBox.style.background = '#fee2e2';
            statusBox.style.color = '#991b1b';
            statusBox.innerHTML = '❌ Network error or request failed.';
        }
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<span>➕</span> <span id="intake-submit-label">Commit to Shelf ${escapeHtml(locVal)}</span>`;
        }
    }
}

// ==========================================
// DYNAMIC ANY-SHELF AUDIT & RECONCILE CONTROLLER
// ==========================================

async function loadDynamicShelfAudit(locOverride, sectorOverride) {
    const auditLocIn = document.getElementById('audit-shelf-input');
    const auditSecSel = document.getElementById('audit-sector-select');
    const tbody = document.getElementById('modal-deplete-table-body');
    const soldWrap = document.getElementById('modal-recent-sold-container');
    const badge = document.getElementById('modal-inv-count-badge');
    const bannerTitle = document.getElementById('reconcile-banner-title');
    const bannerSector = document.getElementById('reconcile-banner-sector');
    const locBadge = document.getElementById('inv-modal-loc-badge');
    const secBadge = document.getElementById('inv-modal-sector-badge');

    const loc = String(locOverride !== undefined ? locOverride : (auditLocIn ? auditLocIn.value : '')).trim();
    const sector = String(sectorOverride !== undefined ? sectorOverride : (auditSecSel ? auditSecSel.value : 'ALL')).trim() || 'ALL';

    if (!loc) {
        if (auditLocIn) auditLocIn.focus();
        return;
    }

    if (auditLocIn) auditLocIn.value = loc;
    if (auditSecSel) auditSecSel.value = sector;
    __activeAuditLoc = loc;
    __activeAuditSector = sector;

    if (locBadge) locBadge.textContent = '📍 ' + loc;
    if (secBadge) secBadge.textContent = sector === 'ALL' ? 'All Sectors' : sector;
    if (bannerTitle) bannerTitle.textContent = `Reconcile Shelf ${loc}`;
    if (bannerSector) bannerSector.textContent = sector === 'ALL' ? 'All Sectors' : sector;

    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="5" style="padding:28px; text-align:center; color:var(--text-secondary, #64748b); font-weight:700;">⏳ Loading stock on Shelf ${escapeHtml(loc)}...</td></tr>`;
    }

    try {
        const url = new URL('api/warehouse_shelf_audit.php', window.location.href);
        url.searchParams.set('loc', loc);
        url.searchParams.set('sector', sector);

        const res = await fetch(url.toString(), {
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            cache: 'no-store'
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
            throw new Error(json?.error || 'Could not load shelf');
        }

        const data = json.data;
        const items = data.items || [];
        const recentSold = data.recent_sold || [];

        if (badge) badge.textContent = String(items.length);

        const masterCb = document.getElementById('modal-select-all-deplete');
        if (masterCb) masterCb.checked = false;

        if (tbody) {
            if (items.length === 0) {
                tbody.innerHTML = `
                    <tr id="modal-empty-row">
                        <td colspan="5" style="padding:30px; text-align:center; color:var(--text-secondary, #64748b);">
                            No inventory registered on Shelf <strong>${escapeHtml(loc)}</strong>${sector !== 'ALL' ? ` (${escapeHtml(sector)})` : ''}.
                        </td>
                    </tr>
                `;
            } else {
                tbody.innerHTML = items.map(it => {
                    const labelSafe = escapeHtml(`${it.brand} ${it.model}`);
                    const labelJs = `${it.brand} ${it.model}`.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const sectorPill = sector === 'ALL'
                        ? `<span style="display:inline-block; margin-left:6px; font-size:0.68rem; font-weight:800; padding:1px 6px; border-radius:5px; background:#e0f2fe; color:#0369a1;">${escapeHtml(it.sector)}</span>`
                        : '';
                    return `
                        <tr class="modal-deplete-row"
                            id="reconcile-row-${it.id}"
                            data-id="${it.id}"
                            data-orig-qty="${it.quantity}"
                            data-verified-qty="${it.quantity}"
                            data-search="${escapeHtml(it.search_blob)}"
                            style="border-bottom:1px solid var(--border-color, #e2e8f0); transition:background 0.15s; background:var(--bg-panel, #ffffff);">
                            <td style="padding:10px 12px; text-align:center;">
                                <input type="checkbox" class="modal-deplete-checkbox" value="${it.id}"
                                    onchange="onReconcileRowCheckChange(this)"
                                    style="cursor:pointer; width:18px; height:18px; accent-color:#16a34a;" title="Check = Verified Physically on Shelf">
                            </td>
                            <td style="padding:10px 12px; cursor:pointer;" onclick="toggleRowCheckDirectly(${it.id})">
                                <div style="font-weight:800; color:var(--text-main, #0f172a); font-size:0.9rem;">
                                    ${labelSafe}${sectorPill}
                                </div>
                                <div style="font-size:0.75rem; color:var(--text-secondary, #64748b); margin-top:2px;">
                                    ${escapeHtml(it.spec_summary || 'No specs listed')} · $${Number(it.price || 0).toFixed(0)}
                                </div>
                            </td>
                            <td style="padding:10px; text-align:center;">
                                <span class="reconcile-row-status-badge" style="display:inline-block; padding:3px 8px; border-radius:6px; font-weight:800; font-size:0.72rem; background:#fee2e2; color:#991b1b;">
                                    ❌ Missing
                                </span>
                            </td>
                            <td style="padding:10px; text-align:center;">
                                <div class="reconcile-qty-stepper-box">
                                    <button type="button" class="reconcile-step-btn" onclick="adjustVerifiedQty(${it.id}, -1)" title="Decrement Verified Qty">−</button>
                                    <input type="number" min="1" max="999" class="reconcile-qty-input"
                                        value="${it.quantity}"
                                        oninput="onVerifiedQtyInputChange(${it.id}, this.value)"
                                        onchange="onVerifiedQtyInputChange(${it.id}, this.value)">
                                    <button type="button" class="reconcile-step-btn" onclick="adjustVerifiedQty(${it.id}, 1)" title="Increment Verified Qty">+</button>
                                </div>
                            </td>
                            <td style="padding:10px 12px; text-align:right;">
                                <button type="button" onclick="purgeModalItem(${it.id}, '${escapeHtml(labelJs)}')"
                                    style="width:36px; height:36px; display:inline-flex; align-items:center; justify-content:center; border-radius:8px; border:none; background:#fee2e2; color:#b91c1c; font-size:0.9rem; cursor:pointer;"
                                    title="Record as Sold & Remove Immediately">
                                    🗑️
                                </button>
                            </td>
                        </tr>
                    `;
                }).join('');
            }
        }

        if (soldWrap) {
            if (recentSold.length === 0) {
                soldWrap.innerHTML = '';
            } else {
                const soldRowsHtml = recentSold.map(rs => `
                    <tr style="border-bottom:1px solid var(--border-color, #f1f5f9);">
                        <td style="padding:6px; color:#64748b;">${escapeHtml(String(rs.sold_at || '').slice(5, 16))}</td>
                        <td style="padding:6px; font-weight:700;">${escapeHtml((rs.brand || '') + ' ' + (rs.model || ''))}</td>
                        <td style="padding:6px; text-align:center; font-weight:800;">${parseInt(rs.quantity || 0, 10)}</td>
                        <td style="padding:6px; text-align:right; font-weight:800; color:#166534;">$${Number(rs.sold_price || 0).toFixed(2)}</td>
                        <td style="padding:6px; color:#64748b;">${escapeHtml(rs.reason || 'Sold')} (${escapeHtml(rs.sold_by || 'User')})</td>
                    </tr>
                `).join('');
                soldWrap.innerHTML = `
                    <details style="background:var(--bg-surface-2, #f8fafc); border:1px solid var(--border-color, #e2e8f0); border-radius:12px; padding:12px; font-size:0.8rem;">
                        <summary style="font-weight:800; cursor:pointer; color:var(--text-secondary, #64748b); display:flex; justify-content:space-between; align-items:center;">
                            <span>📜 Recently Sold &amp; Reconciled Log (${recentSold.length})</span>
                            <span style="font-size:0.7rem; background:#e2e8f0; color:#334155; padding:2px 8px; border-radius:10px;">${escapeHtml(loc)}</span>
                        </summary>
                        <div style="margin-top:10px; max-height:160px; overflow-y:auto;">
                            <table class="inv-modal-table" style="width:100%; border-collapse:collapse; margin-top:0; font-size:0.75rem;">
                                <thead>
                                    <tr style="color:var(--text-secondary, #64748b); border-bottom:1px solid #cbd5e1;">
                                        <th style="display:table-cell; padding:4px 6px;">Date</th>
                                        <th style="display:table-cell; padding:4px 6px;">Item</th>
                                        <th style="display:table-cell; padding:4px 6px; text-align:center;">Qty</th>
                                        <th style="display:table-cell; padding:4px 6px; text-align:right;">Sold Price</th>
                                        <th style="display:table-cell; padding:4px 6px;">Reason / By</th>
                                    </tr>
                                </thead>
                                <tbody>${soldRowsHtml}</tbody>
                            </table>
                        </div>
                    </details>
                `;
            }
        }

        recalculateReconcileStats();
        const filterIn = document.getElementById('modal-deplete-filter');
        if (filterIn) {
            filterIn.value = '';
            setTimeout(() => filterIn.focus(), 40);
        }
    } catch (err) {
        console.error('Dynamic Shelf Audit Load Error:', err);
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="5" style="padding:28px; text-align:center; color:#dc2626; font-weight:700;">❌ ${escapeHtml(err.message)}</td></tr>`;
        }
    }
}

function massSetReconcileChecks(isChecked) {
    const checkboxes = document.querySelectorAll('.modal-deplete-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        const row = cb.closest('.modal-deplete-row');
        if (row) updateRowVisualState(row, isChecked);
    });

    const masterCb = document.getElementById('modal-select-all-deplete');
    if (masterCb) masterCb.checked = isChecked;

    recalculateReconcileStats();
}

function toggleSelectAllModalDeplete(masterCheckbox) {
    const isChecked = masterCheckbox.checked;
    const checkboxes = document.querySelectorAll('.modal-deplete-checkbox');
    checkboxes.forEach(cb => {
        const row = cb.closest('.modal-deplete-row');
        if (row && row.style.display !== 'none') {
            cb.checked = isChecked;
            updateRowVisualState(row, isChecked);
        }
    });
    recalculateReconcileStats();
}

function onReconcileRowCheckChange(checkbox) {
    const row = checkbox.closest('.modal-deplete-row');
    if (row) {
        updateRowVisualState(row, checkbox.checked);
    }
    recalculateReconcileStats();
}

function toggleRowCheckDirectly(itemId) {
    const row = document.getElementById(`reconcile-row-${itemId}`);
    if (!row) return;
    const cb = row.querySelector('.modal-deplete-checkbox');
    if (cb) {
        cb.checked = !cb.checked;
        updateRowVisualState(row, cb.checked);
        recalculateReconcileStats();
    }
}

function adjustVerifiedQty(itemId, delta) {
    const row = document.getElementById(`reconcile-row-${itemId}`);
    if (!row) return;

    const input = row.querySelector('.reconcile-qty-input');
    const cb = row.querySelector('.modal-deplete-checkbox');

    let currentQty = parseInt(row.getAttribute('data-verified-qty') || '1', 10);
    let newQty = Math.max(1, currentQty + delta);

    row.setAttribute('data-verified-qty', newQty);
    if (input) input.value = newQty;

    if (cb && !cb.checked && delta > 0) {
        cb.checked = true;
        updateRowVisualState(row, true);
    }

    recalculateReconcileStats();
}

function onVerifiedQtyInputChange(itemId, rawValue) {
    const row = document.getElementById(`reconcile-row-${itemId}`);
    if (!row) return;

    let newQty = Math.max(1, parseInt(rawValue || '1', 10));
    row.setAttribute('data-verified-qty', newQty);

    const cb = row.querySelector('.modal-deplete-checkbox');
    if (cb && !cb.checked) {
        cb.checked = true;
        updateRowVisualState(row, true);
    }

    recalculateReconcileStats();
}

function updateRowVisualState(row, isChecked) {
    const statusBadge = row.querySelector('.reconcile-row-status-badge');
    if (isChecked) {
        row.style.background = '#f0fdf4';
        row.style.borderColor = '#86efac';
        if (statusBadge) {
            statusBadge.style.background = '#dcfce7';
            statusBadge.style.color = '#166534';
            statusBadge.textContent = '✅ Verified';
        }
    } else {
        row.style.background = 'var(--bg-panel, #ffffff)';
        row.style.borderColor = 'var(--border-color, #e2e8f0)';
        if (statusBadge) {
            statusBadge.style.background = '#fee2e2';
            statusBadge.style.color = '#991b1b';
            statusBadge.textContent = '❌ Missing';
        }
    }
}

function filterModalDepleteList(query) {
    const q = (query || '').toLowerCase().trim();
    const words = q ? q.split(/\s+/).filter(Boolean) : [];
    const rows = document.querySelectorAll('.modal-deplete-row');

    rows.forEach(row => {
        const searchText = (row.getAttribute('data-search') || '').toLowerCase();
        const match = words.every(w => searchText.includes(w));
        row.style.display = match ? '' : 'none';
    });
}

function handleReconcileSearchKeydown(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        verifyTopFilteredItem();
    }
}

function verifyTopFilteredItem() {
    const visibleRows = Array.from(document.querySelectorAll('.modal-deplete-row')).filter(r => r.style.display !== 'none');

    if (visibleRows.length === 0) {
        const statusBox = document.getElementById('modal-deplete-status');
        if (statusBox) {
            statusBox.style.display = 'block';
            statusBox.style.background = '#fef3c7';
            statusBox.style.color = '#92400e';
            statusBox.innerHTML = '⚠️ No matching item found on this shelf.';
            setTimeout(() => { statusBox.style.display = 'none'; }, 2000);
        }
        return;
    }

    const targetRow = visibleRows[0];
    const cb = targetRow.querySelector('.modal-deplete-checkbox');
    const itemId = targetRow.getAttribute('data-id');

    if (cb) {
        if (cb.checked) {
            adjustVerifiedQty(itemId, 1);
        } else {
            cb.checked = true;
            updateRowVisualState(targetRow, true);
        }
    }

    targetRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    recalculateReconcileStats();

    const filterInput = document.getElementById('modal-deplete-filter');
    if (filterInput) {
        const searchedTerm = filterInput.value;
        filterInput.value = '';
        filterModalDepleteList('');
        filterInput.focus();

        const statusBox = document.getElementById('modal-deplete-status');
        if (statusBox) {
            statusBox.style.display = 'block';
            statusBox.style.background = '#dcfce7';
            statusBox.style.color = '#166534';
            statusBox.style.border = '1px solid #86efac';
            statusBox.innerHTML = `✅ Verified & Checked: <strong>${escapeHtml(targetRow.querySelector('div')?.textContent || searchedTerm)}</strong>`;
            setTimeout(() => { statusBox.style.display = 'none'; }, 2200);
        }
    }
}

function getEffectiveAuditContext() {
    const auditLocIn = document.getElementById('audit-shelf-input');
    const auditSecSel = document.getElementById('audit-sector-select');
    const locMeta = document.getElementById('warehouse-metadata');

    const locCode = (auditLocIn && auditLocIn.value.trim())
        || __activeAuditLoc
        || (locMeta ? (locMeta.dataset.locationCode || '') : '');

    const sector = (auditSecSel && auditSecSel.value)
        || __activeAuditSector
        || (locMeta ? (locMeta.dataset.sector || 'ALL') : 'ALL');

    return { locCode, sector };
}

function recalculateReconcileStats() {
    const allRows = Array.from(document.querySelectorAll('.modal-deplete-row'));
    let verifiedCount = 0;
    let verifiedUnits = 0;
    let missingCount = 0;
    let missingUnits = 0;

    allRows.forEach(row => {
        const cb = row.querySelector('.modal-deplete-checkbox');
        const origQty = parseInt(row.getAttribute('data-orig-qty') || '1', 10);
        const verifiedQty = parseInt(row.getAttribute('data-verified-qty') || `${origQty}`, 10);

        if (cb && cb.checked) {
            verifiedCount++;
            verifiedUnits += verifiedQty;
        } else {
            missingCount++;
            missingUnits += origQty;
        }
    });

    const vCountEl = document.getElementById('reconcile-stat-verified-count');
    const vUnitsEl = document.getElementById('reconcile-stat-verified-units');
    const mCountEl = document.getElementById('reconcile-stat-missing-count');
    const mUnitsEl = document.getElementById('reconcile-stat-missing-units');
    const mainReconcileBtn = document.getElementById('btn-main-reconcile-shelf');

    if (vCountEl) vCountEl.textContent = verifiedCount;
    if (vUnitsEl) vUnitsEl.textContent = verifiedUnits;
    if (mCountEl) mCountEl.textContent = missingCount;
    if (mUnitsEl) mUnitsEl.textContent = missingUnits;

    if (mainReconcileBtn) {
        const { locCode } = getEffectiveAuditContext();
        mainReconcileBtn.innerHTML = `<span>⚡</span> Reconcile Shelf ${escapeHtml(locCode || '—')} (Keep ${verifiedUnits}, Purge ${missingUnits})`;
        mainReconcileBtn.disabled = allRows.length === 0;
    }
}

async function promptLocationSyncReconcile() {
    const allRows = Array.from(document.querySelectorAll('.modal-deplete-row'));
    const { locCode, sector } = getEffectiveAuditContext();
    if (!locCode || allRows.length === 0) {
        alert('No registered items to reconcile on this shelf.');
        return;
    }

    const verifiedMap = {};
    let verifiedItemsCount = 0;
    let verifiedUnitsCount = 0;
    let missingItemsCount = 0;
    let missingUnitsCount = 0;

    allRows.forEach(row => {
        const cb = row.querySelector('.modal-deplete-checkbox');
        const itemId = row.getAttribute('data-id');
        const origQty = parseInt(row.getAttribute('data-orig-qty') || '1', 10);
        const verifiedQty = parseInt(row.getAttribute('data-verified-qty') || `${origQty}`, 10);

        if (cb && cb.checked) {
            verifiedMap[itemId] = verifiedQty;
            verifiedItemsCount++;
            verifiedUnitsCount += verifiedQty;
        } else {
            missingItemsCount++;
            missingUnitsCount += origQty;
        }
    });

    let confirmMsg = `⚡ RECONCILE SHELF ${locCode} — CONFIRMATION\n\n`;
    confirmMsg += `✅ VERIFIED TO KEEP ON SHELF:\n   • ${verifiedItemsCount} unique item(s) (${verifiedUnitsCount} total unit[s])\n\n`;
    confirmMsg += `❌ MISSING / UNCHECKED (WILL BE DELETED & RECORDED AS SOLD):\n   • ${missingItemsCount} item(s) (${missingUnitsCount} total unit[s])\n\n`;

    if (verifiedItemsCount === 0) {
        confirmMsg += `⚠️ WARNING: You have 0 items checked. ALL items on Shelf ${locCode} will be deleted and recorded as SOLD.\n\nAre you sure you want to proceed?`;
    } else {
        confirmMsg += `Proceed with updating verified inventory and purging missing items?`;
    }

    if (!confirm(confirmMsg)) {
        return;
    }

    const mainBtn = document.getElementById('btn-main-reconcile-shelf');
    if (mainBtn) {
        mainBtn.disabled = true;
        mainBtn.innerHTML = `<span>⏳</span> Reconciling Shelf ${escapeHtml(locCode)}...`;
    }

    const csrfEl = document.querySelector('meta[name="csrf-token"]') || document.querySelector('input[name="csrf_token"]') || document.getElementById('warehouse-metadata');
    const csrfToken = csrfEl ? (csrfEl.content || csrfEl.value || csrfEl.dataset?.csrf || '') : '';

    const formData = new FormData();
    formData.append('action', 'reconcile_location_sync');
    formData.append('csrf_token', csrfToken);
    formData.append('location_code', locCode);
    formData.append('sector', sector);
    formData.append('verified_items', JSON.stringify(verifiedMap));

    try {
        const response = await fetch(window.location.href, {
            method: 'POST',
            body: formData,
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        const result = await response.json().catch(() => null);

        if (response.ok && (!result || result.success !== false)) {
            const statusBox = document.getElementById('modal-deplete-status');
            if (statusBox) {
                statusBox.style.display = 'block';
                statusBox.style.background = '#dcfce7';
                statusBox.style.color = '#166534';
                statusBox.style.border = '1px solid #86efac';
                statusBox.innerHTML = `✅ ${escapeHtml(result && result.message ? result.message : `Shelf ${locCode} reconciled successfully!`)}`;
            }

            if (window.SmartFinder && typeof window.SmartFinder.refresh === 'function') {
                window.SmartFinder.refresh();
            }
            if (window.AppSync && typeof window.AppSync.sync === 'function' && document.getElementById('inventory-list')) {
                window.AppSync.sync('inventory-list', true);
            }

            // Refresh shelf audit panel to reflect reconciled state + new sold records
            await loadDynamicShelfAudit(locCode, sector);
        } else {
            alert(result && result.message ? result.message : 'Failed to reconcile shelf.');
            if (mainBtn) {
                mainBtn.disabled = false;
                recalculateReconcileStats();
            }
        }
    } catch (err) {
        console.error('Reconcile Error:', err);
        alert('An error occurred during location reconciliation.');
        if (mainBtn) {
            mainBtn.disabled = false;
            recalculateReconcileStats();
        }
    }
}

async function purgeModalItem(itemId, itemLabel) {
    if (!confirm(`Mark "${itemLabel}" as SOLD & remove from this shelf immediately?\n\nThis will record the transaction in the sold database and delete the item from this location.`)) {
        return;
    }

    const row = document.getElementById(`reconcile-row-${itemId}`) || document.querySelector(`.modal-deplete-row[data-id="${itemId}"]`);
    const csrfEl = document.querySelector('meta[name="csrf-token"]') || document.querySelector('input[name="csrf_token"]') || document.getElementById('warehouse-metadata');
    const csrfToken = csrfEl ? (csrfEl.content || csrfEl.value || csrfEl.dataset?.csrf || '') : '';

    const formData = new FormData();
    formData.append('action', 'delete_inventory');
    formData.append('csrf_token', csrfToken);
    formData.append('item_id', itemId);
    formData.append('reason', 'Individual Shelf Depletion / Sale');

    try {
        const response = await fetch(window.location.href, {
            method: 'POST',
            body: formData,
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        if (response.ok) {
            if (row) {
                row.style.transition = 'all 0.25s ease';
                row.style.opacity = '0';
                row.style.transform = 'scale(0.96)';
                setTimeout(() => {
                    row.remove();
                    updateModalBadgeCounts();
                    recalculateReconcileStats();
                }, 250);
            }

            const mainRow = document.querySelector(`#inventory-list tr[data-id="${itemId}"]`);
            if (mainRow) mainRow.remove();

            updateTotalQuantityHeader();

            if (window.SmartFinder && typeof window.SmartFinder.refresh === 'function') {
                window.SmartFinder.refresh();
            }

            const notifyEng = window.Notifications || window.IQA_Notify;
            if (notifyEng && typeof notifyEng.info === 'function') {
                notifyEng.info(`Recorded ${itemLabel} as SOLD and removed from shelf.`);
            }
        } else {
            alert('Failed to remove item.');
        }
    } catch (err) {
        console.error('Purge Error:', err);
    }
}

function updateModalBadgeCounts() {
    const rows = document.querySelectorAll('.modal-deplete-row');
    const badge = document.getElementById('modal-inv-count-badge');
    if (badge) badge.textContent = rows.length;

    const tbody = document.getElementById('modal-deplete-table-body');
    if (rows.length === 0 && tbody) {
        tbody.innerHTML = `
            <tr id="modal-empty-row">
                <td colspan="5" style="padding:30px; text-align:center; color:var(--text-secondary, #64748b);">
                    No inventory registered on this shelf.
                </td>
            </tr>
        `;
    }
}

function updateTotalQuantityHeader() {
    let total = 0;
    document.querySelectorAll('td[data-field="quantity"] input').forEach(el => {
        total += parseInt(el.value || '0', 10);
    });
    const headerQty = document.getElementById('sidebar-total-qty');
    if (headerQty) {
        headerQty.textContent = `${total.toLocaleString()} Units`;
    }
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

document.addEventListener('DOMContentLoaded', function () {
    const secSel = document.getElementById('intake-sector');
    if (secSel) onIntakeSectorChange(secSel.value);
    recalculateReconcileStats();
});

// Keyboard shortcuts inside Inventory Modal (Esc, Ctrl+Enter commit, Alt+P apply price, Alt+1/Alt+2 tabs)
document.addEventListener('keydown', function (e) {
    if (!isInventoryModalOpen()) return;

    if (e.key === 'Escape') {
        e.preventDefault();
        closeInventoryModal();
        return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const intakePane = document.getElementById('inv-tab-pane-intake');
        const form = document.getElementById('wh-quick-intake-form');
        if (intakePane && intakePane.style.display !== 'none' && form) {
            e.preventDefault();
            form.requestSubmit();
        }
        return;
    }
    if (e.altKey && e.key.toLowerCase() === 'p') {
        if (__inferredPriceValue > 0) {
            e.preventDefault();
            applyInferredPrice();
        }
        return;
    }
    if (e.altKey && e.key === '1') {
        e.preventDefault();
        switchInventoryTab('intake');
        return;
    }
    if (e.altKey && e.key === '2') {
        e.preventDefault();
        switchInventoryTab('deplete');
    }
});
