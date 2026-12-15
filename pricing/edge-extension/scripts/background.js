'use strict';

const DEFAULT_ENDPOINT = 'http://localhost/app/pricing/b2b-pricing-app/public/api/ingest-research.php';

function enableSidePanelToggle() {
    if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
        chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
    }
}

chrome.runtime.onInstalled.addListener(enableSidePanelToggle);
chrome.runtime.onStartup.addListener(enableSidePanelToggle);
enableSidePanelToggle();

function flashBadge(text, color) {
    if (!chrome.action || !chrome.action.setBadgeText) return;
    chrome.action.setBadgeText({ text });
    chrome.action.setBadgeBackgroundColor({ color });
    setTimeout(() => {
        chrome.action.setBadgeText({ text: '' });
    }, 2600);
}

async function postResearchToLocalApp(endpointUrl, payload) {
    const url = (endpointUrl || DEFAULT_ENDPOINT).trim();
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url)) {
        return {
            ok: false,
            error: 'Endpoint must start with http://localhost/ or http://127.0.0.1/.',
        };
    }

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, save: true }),
        });

        let data = null;
        try {
            data = await res.json();
        } catch (err) {
            flashBadge('ERR', '#b91c1c');
            return {
                ok: false,
                error: `Server returned non-JSON response (HTTP ${res.status}). Check your XAMPP URL path.`,
            };
        }

        if (!res.ok || !data || data.ok === false) {
            flashBadge('ERR', '#b91c1c');
            return {
                ok: false,
                error: (data && data.error) || `HTTP ${res.status} error from local server.`,
            };
        }

        flashBadge('OK', '#15803d');
        return {
            ok: true,
            data,
        };
    } catch (err) {
        flashBadge('ERR', '#b91c1c');
        return {
            ok: false,
            error: `Cannot reach XAMPP at ${url}. Make sure Apache is running.`,
        };
    }
}

async function postResearchBatchToLocalApp(endpointUrl, records) {
    const url = (endpointUrl || DEFAULT_ENDPOINT).trim();
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url)) {
        return {
            ok: false,
            error: 'Endpoint must start with http://localhost/ or http://127.0.0.1/.',
        };
    }

    if (!Array.isArray(records) || records.length === 0) {
        return { ok: false, error: 'No locked searches to send.' };
    }

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ raw_text: JSON.stringify(records), save: true }),
        });

        let data = null;
        try {
            data = await res.json();
        } catch (err) {
            flashBadge('ERR', '#b91c1c');
            return {
                ok: false,
                error: `Server returned non-JSON response (HTTP ${res.status}). Check your XAMPP URL path.`,
            };
        }

        if (!res.ok || !data || data.ok === false) {
            flashBadge('ERR', '#b91c1c');
            return {
                ok: false,
                error: (data && data.error) || `HTTP ${res.status} error from local server.`,
            };
        }

        flashBadge('OK', '#15803d');
        return {
            ok: true,
            data,
        };
    } catch (err) {
        flashBadge('ERR', '#b91c1c');
        return {
            ok: false,
            error: `Cannot reach XAMPP at ${url}. Make sure Apache is running.`,
        };
    }
}

function deriveQuoteEndpoint(ingestUrl) {
    const base = (ingestUrl || DEFAULT_ENDPOINT).trim();
    if (/\/ingest-research\.php(?:\?.*)?$/i.test(base)) {
        return base.replace(/\/ingest-research\.php(?:\?.*)?$/i, '/calculate-quote.php');
    }
    return 'http://localhost/app/pricing/b2b-pricing-app/public/api/calculate-quote.php';
}

async function calculateQuoteItems(endpointUrl, items) {
    const url = deriveQuoteEndpoint(endpointUrl);
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url)) {
        return { ok: false, error: 'Invalid local quote endpoint.' };
    }

    const list = Array.isArray(items) ? items : [];
    if (list.length === 0) {
        return { ok: false, error: 'No items to calculate.' };
    }

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: list }),
        });
        const data = await res.json();
        if (!res.ok || !data || data.ok === false) {
            return { ok: false, error: (data && data.error) || `HTTP ${res.status}` };
        }
        return {
            ok: true,
            quote: data.quote,
            str_threshold: data.str_threshold,
        };
    } catch (err) {
        return { ok: false, error: err.message || 'Cannot reach local XAMPP server.' };
    }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === 'SEND_TO_LOCAL_APP') {
        postResearchToLocalApp(message.endpointUrl, message.payload)
            .then((result) => sendResponse(result))
            .catch((err) => sendResponse({ ok: false, error: err.message || 'Unexpected worker error.' }));
        return true;
    }
    if (message && message.type === 'SEND_BATCH_TO_LOCAL_APP') {
        postResearchBatchToLocalApp(message.endpointUrl, message.records)
            .then((result) => sendResponse(result))
            .catch((err) => sendResponse({ ok: false, error: err.message || 'Unexpected batch worker error.' }));
        return true;
    }
    if (message && message.type === 'CALCULATE_QUICK_QUOTE') {
        calculateQuoteItems(message.endpointUrl, [message.item])
            .then((result) => sendResponse(result))
            .catch((err) => sendResponse({ ok: false, error: err.message || 'Quote error.' }));
        return true;
    }
    if (message && message.type === 'CALCULATE_ORDER_QUOTE') {
        calculateQuoteItems(message.endpointUrl, message.items)
            .then((result) => sendResponse(result))
            .catch((err) => sendResponse({ ok: false, error: err.message || 'Order quote error.' }));
        return true;
    }
    return false;
});
