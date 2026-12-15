'use strict';

window.PricingExtStorage = (() => {
    const SETTINGS_KEY = 'b2b_pricing_ext_settings_edge_v1';
    const ORDER_LIST_KEY = 'b2b_pricing_order_list_edge_v1';
    const DEFAULT_ENDPOINT = 'http://localhost/app/pricing/b2b-pricing-app/public/api/ingest-research.php';

    async function getSettings() {
        const defaults = {
            endpointUrl: DEFAULT_ENDPOINT,
            liveWatch: true,
            trackOrderList: true,
            autoLockOnNewSearch: true,
            reportTitle: '',
        };
        if (!chrome.storage || !chrome.storage.local) {
            return defaults;
        }
        try {
            const data = await chrome.storage.local.get(SETTINGS_KEY);
            const saved = data[SETTINGS_KEY];
            if (!saved || typeof saved !== 'object') {
                return defaults;
            }
            return {
                ...defaults,
                ...saved,
                endpointUrl: (saved.endpointUrl || DEFAULT_ENDPOINT).trim(),
                liveWatch: saved.liveWatch !== undefined ? Boolean(saved.liveWatch) : true,
                trackOrderList: saved.trackOrderList !== undefined ? Boolean(saved.trackOrderList) : true,
                autoLockOnNewSearch: saved.autoLockOnNewSearch !== undefined ? Boolean(saved.autoLockOnNewSearch) : true,
                reportTitle: typeof saved.reportTitle === 'string' ? saved.reportTitle : '',
            };
        } catch (err) {
            return defaults;
        }
    }

    async function saveSettings(partial) {
        const current = await getSettings();
        const next = {
            ...current,
            ...partial,
            endpointUrl: (partial.endpointUrl !== undefined ? String(partial.endpointUrl).trim() : current.endpointUrl) || DEFAULT_ENDPOINT,
            liveWatch: partial.liveWatch !== undefined ? Boolean(partial.liveWatch) : current.liveWatch,
            trackOrderList: partial.trackOrderList !== undefined ? Boolean(partial.trackOrderList) : current.trackOrderList,
            autoLockOnNewSearch: partial.autoLockOnNewSearch !== undefined ? Boolean(partial.autoLockOnNewSearch) : current.autoLockOnNewSearch,
            reportTitle: partial.reportTitle !== undefined ? String(partial.reportTitle).trim() : current.reportTitle,
        };
        if (chrome.storage && chrome.storage.local) {
            await chrome.storage.local.set({ [SETTINGS_KEY]: next });
        }
        return next;
    }

    async function resetSettings() {
        return saveSettings({ endpointUrl: DEFAULT_ENDPOINT });
    }

    async function getOrderList() {
        if (!chrome.storage || !chrome.storage.local) {
            return [];
        }
        try {
            const data = await chrome.storage.local.get(ORDER_LIST_KEY);
            const list = data[ORDER_LIST_KEY];
            return Array.isArray(list) ? list : [];
        } catch (err) {
            return [];
        }
    }

    async function saveOrderList(items) {
        const clean = Array.isArray(items) ? items : [];
        if (chrome.storage && chrome.storage.local) {
            await chrome.storage.local.set({ [ORDER_LIST_KEY]: clean });
        }
        return clean;
    }

    return {
        DEFAULT_ENDPOINT,
        getSettings,
        saveSettings,
        resetSettings,
        getOrderList,
        saveOrderList,
    };
})();
