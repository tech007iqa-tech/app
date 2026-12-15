'use strict';

window.PricingApi = (() => {
    async function request(url, options = {}) {
        const res = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {}),
            },
            ...options,
        });

        let data = null;
        try {
            data = await res.json();
        } catch (err) {
            throw new Error(`Invalid JSON response (HTTP ${res.status})`);
        }

        if (!res.ok || !data || data.ok === false) {
            if (data && data.details) {
                console.error(`[PricingApi] ${url} error details:`, data.details);
            }
            throw new Error((data && data.error) || `Request failed (HTTP ${res.status})`);
        }
        return data;
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        el.textContent = message;
        container.appendChild(el);

        setTimeout(() => {
            el.remove();
        }, 2800);
    }

    return {
        getRules: () => request('api/rules.php', { method: 'GET' }),
        saveRules: (rules) => request('api/rules.php', {
            method: 'POST',
            body: JSON.stringify({ rules }),
        }),
        resetRules: () => request('api/rules.php?action=reset', {
            method: 'POST',
            body: JSON.stringify({ action: 'reset' }),
        }),
        calculateQuote: (items, rulesOverride = null) => {
            const payload = { items };
            if (rulesOverride) {
                payload.rules_override = rulesOverride;
            }
            return request('api/calculate-quote.php', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
        },
        ingestResearch: (rawText, save = true) => request('api/ingest-research.php', {
            method: 'POST',
            body: JSON.stringify({ raw_text: rawText, save: Boolean(save) }),
        }),
        searchModels: (q = '') => request(`api/models.php?q=${encodeURIComponent(q)}`, { method: 'GET' }),
        getAllModels: (q = '') => request(`api/models.php?all=1&q=${encodeURIComponent(q)}`, { method: 'GET' }),
        saveModel: (payload) => request('api/models.php', {
            method: 'POST',
            body: JSON.stringify(payload),
        }),
        deleteModel: (id) => request('api/models.php', {
            method: 'POST',
            body: JSON.stringify({ action: 'delete', id }),
        }),
        showToast,
    };
})();
