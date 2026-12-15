'use strict';

(() => {
    const PENDING_GRID_KEY = 'b2b_pricing_pending_grid_items_v1';

    let models = Array.isArray(window.__INITIAL_MODELS__) ? window.__INITIAL_MODELS__ : [];
    let searchTimer = null;

    const tbody = document.getElementById('research-tbody');
    const searchInput = document.getElementById('research-search');
    const btnAdd = document.getElementById('btn-add-baseline');

    const modal = document.getElementById('baseline-modal');
    const modalBackdrop = document.getElementById('baseline-modal-backdrop');
    const modalTitle = document.getElementById('baseline-modal-title');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnCancelModal = document.getElementById('btn-cancel-modal');
    const form = document.getElementById('baseline-form');

    function renderTable() {
        if (!models || models.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="10" class="muted-cell">
                        No saved market research baselines yet. Paste research data on the <strong>Pricing Grid</strong> or click <strong>+ Add Manual Baseline</strong>.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = models.map((m) => {
            const staleBadge = m.is_stale
                ? `<span class="stale-badge" title="Last updated ${m.days_old} days ago">Stale (${m.days_old}d)</span>`
                : '';
            const bareBadge = Number(m.is_barebones_baseline) === 1
                ? '<span class="op-badge op-setting">Barebones</span>'
                : '<span class="muted-text">Complete</span>';
            const subLine = [m.model_name && m.model_name !== m.search_query ? m.model_name : '', m.cpu_gen]
                .filter(Boolean)
                .join(' • ');
            const updatedDate = String(m.updated_at || '').slice(0, 10);

            return `
                <tr data-id="${m.id}">
                    <td>
                        <div class="research-query">${escapeHtml(m.search_query)}</div>
                        ${subLine ? `<div class="research-sub">${escapeHtml(subLine)}</div>` : ''}
                    </td>
                    <td>${escapeHtml(m.make)}</td>
                    <td>${escapeHtml(m.device_type)}</td>
                    <td>${escapeHtml(m.screen_tier)}</td>
                    <td class="col-right mono" style="font-weight:700;">${formatMoney(m.avg_sold_price)}</td>
                    <td class="col-right mono">${Number(m.total_sold || 0)} / ${Number(m.total_active || 0)}</td>
                    <td class="col-right mono">${Number(m.sell_through_rate || 0).toFixed(1)}%</td>
                    <td class="col-center">${bareBadge}</td>
                    <td class="mono" style="font-size:11.5px;">
                        ${escapeHtml(updatedDate)}
                        ${staleBadge}
                    </td>
                    <td class="col-center cell-actions">
                        <button type="button" class="btn btn-xs btn-primary" data-action="send-grid" title="Add to Pricing Grid">+ Grid</button>
                        <button type="button" class="btn btn-xs btn-ghost" data-action="edit">Edit</button>
                        <button type="button" class="icon-btn icon-btn-del" data-action="delete" title="Delete baseline">×</button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function refreshList(query = '') {
        try {
            const res = await window.PricingApi.getAllModels(query);
            models = res.models || [];
            renderTable();
        } catch (err) {
            window.PricingApi.showToast(err.message, 'error');
        }
    }

    function openModal(model = null) {
        form.reset();
        if (model) {
            modalTitle.textContent = 'Edit Research Baseline';
            document.getElementById('bm-id').value = String(model.id);
            document.getElementById('bm-query').value = model.search_query || '';
            document.getElementById('bm-model').value = model.model_name || '';
            document.getElementById('bm-cpu').value = model.cpu_gen || '';
            document.getElementById('bm-type').value = model.device_type || 'Laptop';
            document.getElementById('bm-make').value = model.make || 'Other';
            document.getElementById('bm-screen').value = model.screen_tier || 'Medium';
            document.getElementById('bm-avg-sold').value = Number(model.avg_sold_price || 0).toFixed(2);
            document.getElementById('bm-total-sold').value = String(model.total_sold ?? 0);
            document.getElementById('bm-avg-active').value = Number(model.avg_active_price || 0).toFixed(2);
            document.getElementById('bm-total-active').value = String(model.total_active ?? 0);
            document.getElementById('bm-str').value = model.sell_through_rate !== undefined && model.sell_through_rate !== null
                ? Number(model.sell_through_rate).toFixed(1)
                : '';
            document.getElementById('bm-barebones').checked = Number(model.is_barebones_baseline) === 1;
        } else {
            modalTitle.textContent = 'Add Manual Baseline';
            document.getElementById('bm-id').value = '';
            document.getElementById('bm-type').value = 'Laptop';
            document.getElementById('bm-make').value = 'Dell';
            document.getElementById('bm-screen').value = 'Medium';
            document.getElementById('bm-total-sold').value = '0';
            document.getElementById('bm-avg-active').value = '0';
            document.getElementById('bm-total-active').value = '0';
            document.getElementById('bm-str').value = '';
            document.getElementById('bm-barebones').checked = false;
        }

        modal.classList.remove('hidden');
        modalBackdrop.classList.remove('hidden');
        document.getElementById('bm-query').focus();
    }

    function closeModal() {
        modal.classList.add('hidden');
        modalBackdrop.classList.add('hidden');
    }

    function sendToGrid(model) {
        try {
            const existingRaw = sessionStorage.getItem(PENDING_GRID_KEY);
            const queue = existingRaw ? JSON.parse(existingRaw) : [];
            queue.push({
                model_name: model.search_query,
                retail_baseline: Number(model.avg_sold_price || 0),
                sell_through_rate: model.sell_through_rate,
                device_type: model.device_type || 'Laptop',
                screen_tier: model.screen_tier || 'Medium',
                is_barebones_baseline: Number(model.is_barebones_baseline) === 1,
            });
            sessionStorage.setItem(PENDING_GRID_KEY, JSON.stringify(queue));
            window.location.href = 'index.php';
        } catch (err) {
            window.PricingApi.showToast('Could not queue item for Pricing Grid.', 'error');
        }
    }

    tbody.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const tr = btn.closest('tr[data-id]');
        if (!tr) return;

        const id = parseInt(tr.dataset.id, 10);
        const model = models.find((m) => m.id === id);
        if (!model) return;

        const action = btn.dataset.action;
        if (action === 'send-grid') {
            sendToGrid(model);
        } else if (action === 'edit') {
            openModal(model);
        } else if (action === 'delete') {
            if (!window.confirm(`Delete saved baseline "${model.search_query}"?`)) {
                return;
            }
            try {
                await window.PricingApi.deleteModel(id);
                window.PricingApi.showToast('Baseline deleted.', 'success');
                refreshList(searchInput.value.trim());
            } catch (err) {
                window.PricingApi.showToast(err.message, 'error');
            }
        }
    });

    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            refreshList(searchInput.value.trim());
        }, 160);
    });

    btnAdd.addEventListener('click', () => openModal(null));
    btnCloseModal.addEventListener('click', closeModal);
    btnCancelModal.addEventListener('click', closeModal);
    modalBackdrop.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeModal();
        }
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const idRaw = document.getElementById('bm-id').value.trim();
        const strRaw = document.getElementById('bm-str').value.trim();

        const payload = {
            search_query: document.getElementById('bm-query').value.trim(),
            model_name: document.getElementById('bm-model').value.trim(),
            cpu_gen: document.getElementById('bm-cpu').value.trim(),
            device_type: document.getElementById('bm-type').value,
            make: document.getElementById('bm-make').value,
            screen_tier: document.getElementById('bm-screen').value,
            avg_sold_price: parseFloat(document.getElementById('bm-avg-sold').value),
            total_sold: parseInt(document.getElementById('bm-total-sold').value, 10) || 0,
            avg_active_price: parseFloat(document.getElementById('bm-avg-active').value) || 0,
            total_active: parseInt(document.getElementById('bm-total-active').value, 10) || 0,
            sell_through_rate: strRaw === '' ? '' : parseFloat(strRaw),
            is_barebones_baseline: document.getElementById('bm-barebones').checked ? 1 : 0,
        };
        if (idRaw !== '') {
            payload.id = parseInt(idRaw, 10);
        }

        try {
            const res = await window.PricingApi.saveModel(payload);
            closeModal();
            window.PricingApi.showToast(res.message || 'Baseline saved.', 'success');
            refreshList(searchInput.value.trim());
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

    renderTable();
})();
