'use strict';

(() => {
    if (window.__B2B_PRICING_EDGE_SCRAPER_LOADED__) {
        return;
    }
    window.__B2B_PRICING_EDGE_SCRAPER_LOADED__ = true;

    function parseMoney(raw) {
        if (!raw) return null;
        const m = String(raw).match(/(?:US\s*)?\$\s*([\d,]+(?:\.\d{1,2})?)/i);
        if (!m) return null;
        const val = parseFloat(m[1].replace(/,/g, ''));
        return Number.isFinite(val) ? val : null;
    }

    function parseIntCount(raw) {
        if (!raw) return null;
        const str = String(raw).trim();
        // Reject prices ($195.00) and percentages (68.5%) so we never misread a price/rate as a unit count
        if (/[$%]/.test(str)) return null;
        // Support abbreviated counts like "1.2K", "2.5k+", "1K"
        const kMatch = str.match(/\b([\d,]+(?:\.\d+)?)\s*k\+?\b/i);
        if (kMatch) {
            const val = Math.round(parseFloat(kMatch[1].replace(/,/g, '')) * 1000);
            return Number.isFinite(val) ? val : null;
        }
        // Reject non-K decimals (e.g. "3.5")
        if (/\d+\.\d+/.test(str)) return null;
        const m = str.match(/\b([\d,]+)\+?\b/);
        if (!m) return null;
        const val = parseInt(m[1].replace(/,/g, ''), 10);
        return Number.isFinite(val) ? val : null;
    }

    function parsePercent(raw) {
        if (!raw) return null;
        const m = String(raw).match(/([\d]+(?:\.\d+)?)\s*%/);
        if (!m) return null;
        const val = parseFloat(m[1]);
        return Number.isFinite(val) ? val : null;
    }

    function extractSearchQuery() {
        const selectors = [
            'input[name="keywords"]',
            'input[data-testid*="search" i]',
            'input[aria-label*="search" i]',
            'input[placeholder*="keyword" i]',
            'input[placeholder*="search" i]',
            'input[type="search"]',
        ];
        for (const sel of selectors) {
            const inputs = document.querySelectorAll(sel);
            for (const input of inputs) {
                const val = (input.value || '').trim();
                if (val.length > 0 && input.offsetParent !== null) {
                    return val;
                }
            }
        }

        try {
            const params = new URLSearchParams(window.location.search);
            const kw = params.get('keywords') || params.get('q') || '';
            if (kw.trim() !== '') {
                return kw.trim();
            }
        } catch (err) {
            // Ignore URL parse error
        }

        return '';
    }

    function detectActiveTab() {
        try {
            const params = new URLSearchParams(window.location.search);
            const tab = (params.get('tabName') || '').toUpperCase();
            if (tab === 'ACTIVE' || tab === 'SOLD') {
                return tab;
            }
        } catch (err) {
            // Ignore
        }

        const selectedTab = document.querySelector('[role="tab"][aria-selected="true"]');
        if (selectedTab) {
            const text = (selectedTab.textContent || '').toLowerCase();
            if (text.includes('active')) return 'ACTIVE';
            if (text.includes('sold')) return 'SOLD';
        }
        return 'UNKNOWN';
    }

    function extractMetricNearLabel(lines, labelPatterns, parserFn) {
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const matched = labelPatterns.some((rx) => rx.test(line));
            if (!matched) continue;

            const sameLineVal = parserFn(line);
            if (sameLineVal !== null) return sameLineVal;

            if (i > 0) {
                const prevVal = parserFn(lines[i - 1]);
                if (prevVal !== null) return prevVal;
            }
            if (i + 1 < lines.length) {
                const nextVal = parserFn(lines[i + 1]);
                if (nextVal !== null) return nextVal;
            }
            if (i > 1) {
                const prev2Val = parserFn(lines[i - 2]);
                if (prev2Val !== null) return prev2Val;
            }
            if (i + 2 < lines.length) {
                const next2Val = parserFn(lines[i + 2]);
                if (next2Val !== null) return next2Val;
            }
        }
        return null;
    }

    function scrapePageMetrics() {
        const rawText = (document.body && document.body.innerText) ? document.body.innerText : '';
        const lines = rawText
            .split(/\r?\n/)
            .map((l) => l.replace(/\s+/g, ' ').trim())
            .filter((l) => l.length > 0 && l.length < 160);

        const tabName = detectActiveTab();
        const searchQuery = extractSearchQuery();

        const avgSoldPrice = extractMetricNearLabel(
            lines,
            [/^avg\.?\s*sold\s*price$/i, /^average\s*sold\s*price$/i, /avg\.?\s*sold\s*price/i],
            parseMoney
        );

        const totalSold = extractMetricNearLabel(
            lines,
            [
                /^total\s*sold$/i,
                /^total\s*items?\s*sold$/i,
                /^items?\s*sold$/i,
                /^sold\s*items?$/i,
                /^quantity\s*sold$/i,
                /^units?\s*sold$/i,
                /^total\s*units?\s*sold$/i,
                /total\s*sold/i,
                /items?\s*sold/i,
            ],
            parseIntCount
        );

        const avgActivePrice = extractMetricNearLabel(
            lines,
            [
                /^avg\.?\s*active\s*price$/i,
                /^avg\.?\s*listing\s*price$/i,
                /^average\s*active\s*price$/i,
                /^average\s*listing\s*price$/i,
                /avg\.?\s*(?:active|listing)\s*price/i,
            ],
            parseMoney
        );

        const totalActive = extractMetricNearLabel(
            lines,
            [
                /^total\s*active$/i,
                /^total\s*active\s*listings?$/i,
                /^active\s*listings?$/i,
                /^total\s*listings?$/i,
                /total\s*active/i,
            ],
            parseIntCount
        );

        const scrapedStr = extractMetricNearLabel(
            lines,
            [/^sell[\s-]*through(?:\s*rate)?$/i, /sell[\s-]*through/i],
            parsePercent
        );

        let sellThroughRate = scrapedStr;
        if (sellThroughRate === null && totalSold !== null && totalActive !== null && (totalSold + totalActive) > 0) {
            sellThroughRate = Math.round((totalSold / (totalSold + totalActive)) * 1000) / 10;
        }

        return {
            ok: true,
            url: window.location.href,
            tab_name: tabName,
            search_query: searchQuery,
            avg_sold_price: avgSoldPrice,
            total_sold: totalSold,
            avg_active_price: avgActivePrice,
            total_active: totalActive,
            sell_through_rate: sellThroughRate,
        };
    }

    let lastSentSignature = '';
    let watchTimer = null;
    let lastHref = window.location.href;

    function buildSignature(metrics) {
        return JSON.stringify([
            metrics.tab_name,
            metrics.search_query,
            metrics.avg_sold_price,
            metrics.total_sold,
            metrics.avg_active_price,
            metrics.total_active,
            metrics.sell_through_rate,
        ]);
    }

    function pushMetricsIfChanged() {
        try {
            const metrics = scrapePageMetrics();
            const hasContent = Boolean(metrics.search_query)
                || metrics.avg_sold_price !== null
                || metrics.total_sold !== null
                || metrics.avg_active_price !== null
                || metrics.total_active !== null;
            if (!hasContent) return;

            const sig = buildSignature(metrics);
            if (sig === lastSentSignature) return;
            lastSentSignature = sig;

            if (chrome.runtime && chrome.runtime.sendMessage) {
                const maybePromise = chrome.runtime.sendMessage({
                    type: 'EBAY_RESEARCH_METRICS_UPDATED',
                    data: metrics,
                });
                if (maybePromise && typeof maybePromise.catch === 'function') {
                    maybePromise.catch(() => {});
                }
            }
        } catch (err) {
            // Side panel closed or context invalidated — ignore silently
        }
    }

    function schedulePush(delayMs = 450) {
        clearTimeout(watchTimer);
        watchTimer = setTimeout(pushMetricsIfChanged, delayMs);
    }

    if (document.body && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(() => schedulePush(450));
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    window.addEventListener('popstate', () => schedulePush(450));
    setInterval(() => {
        if (window.location.href !== lastHref) {
            lastHref = window.location.href;
            schedulePush(500);
        }
    }, 1000);

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message && message.type === 'SCRAPE_EBAY_RESEARCH') {
            try {
                const metrics = scrapePageMetrics();
                lastSentSignature = buildSignature(metrics);
                sendResponse(metrics);
            } catch (err) {
                sendResponse({ ok: false, error: err.message || 'Scrape failed.' });
            }
            return true;
        }
        return false;
    });
})();
