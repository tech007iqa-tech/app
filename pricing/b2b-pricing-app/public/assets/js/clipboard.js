'use strict';

window.QuoteClipboard = (() => {
    function buildSpecsSummary(row) {
        const parts = [];
        if (row.is_barebones_baseline) {
            parts.push('Barebones Baseline');
        } else {
            parts.push(row.untested ? 'Untested' : 'Tested');
            if (row.no_ram) parts.push('No RAM');
            if (row.no_ssd) parts.push('No SSD');
        }
        if (row.dedicated_gpu) parts.push('dGPU');
        if (row.feature_touchscreen) parts.push('Touch');
        if (row.feature_2in1_x360) parts.push('2-in-1');
        if (row.feature_rgb) parts.push('Premium');
        return parts.join(', ');
    }

    function sanitizeTabField(val) {
        return String(val ?? '').replace(/[\t\r\n]+/g, ' ').trim();
    }

    function escapeCsvField(val) {
        const str = String(val ?? '');
        if (/[",\r\n]/.test(str)) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function formatMoney(num) {
        return '$' + Number(num || 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }

    async function writeClipboardText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (err) {
                // Fall back to execCommand below
            }
        }

        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();

        let copied = false;
        try {
            copied = document.execCommand('copy');
        } finally {
            ta.remove();
        }
        if (!copied) {
            throw new Error('Clipboard copy was blocked by the browser.');
        }
        return true;
    }

    function filterExportableRows(rows) {
        return rows.filter((r) => {
            const hasModel = String(r.model_name || '').trim() !== '';
            const hasRetail = Number(r.retail_baseline || 0) > 0;
            return hasModel || hasRetail;
        });
    }

    function buildTsv(rows, summary) {
        const exportRows = filterExportableRows(rows);
        const headers = [
            'Model / Query',
            'Type',
            'Screen',
            'Specs',
            'Retail Avg $',
            'STR %',
            'Qty',
            'Suggested Unit $',
            'Line Total $',
        ];

        const lines = [headers.join('\t')];
        for (const r of exportRows) {
            lines.push([
                sanitizeTabField(r.model_name || 'Unnamed Unit'),
                sanitizeTabField(r.device_type),
                sanitizeTabField(r.screen_tier),
                sanitizeTabField(buildSpecsSummary(r)),
                Number(r.retail_baseline || 0).toFixed(2),
                r.sell_through_rate === '' || r.sell_through_rate === null ? '' : Number(r.sell_through_rate).toFixed(1),
                String(r.qty || 0),
                Number(r._calc?.unit_price || 0).toFixed(2),
                Number(r._calc?.line_total || 0).toFixed(2),
            ].join('\t'));
        }

        lines.push([
            'TOTAL',
            '',
            '',
            sanitizeTabField(summary?.active_tier_label || ''),
            '',
            '',
            String(summary?.total_units || 0),
            '',
            Number(summary?.grand_total || 0).toFixed(2),
        ].join('\t'));

        return lines.join('\n');
    }

    function buildQuoteText(rows, summary) {
        const exportRows = filterExportableRows(rows);
        const dateStr = new Date().toISOString().slice(0, 10);
        const lines = [
            `B2B Pricing Quote (${dateStr})`,
            `Tier: ${summary?.active_tier_label || 'Standard'} | Total Units: ${summary?.total_units || 0}`,
            '--------------------------------------------------',
        ];

        exportRows.forEach((r, idx) => {
            const model = (r.model_name || 'Unnamed Unit').trim();
            const specs = `${r.device_type}, ${r.screen_tier} Screen, ${buildSpecsSummary(r)}`;
            const unit = formatMoney(r._calc?.unit_price || 0);
            const total = formatMoney(r._calc?.line_total || 0);
            const floorTag = r._calc?.floor_applied ? ' [Floor]' : '';
            lines.push(`${idx + 1}. ${model} (${specs})`);
            lines.push(`   Qty: ${r.qty}  x  ${unit}/ea${floorTag}  =  ${total}`);
        });

        lines.push('--------------------------------------------------');
        lines.push(`GRAND TOTAL (${summary?.total_units || 0} units): ${formatMoney(summary?.grand_total || 0)}`);

        return lines.join('\n');
    }

    function buildCsv(rows, summary) {
        const exportRows = filterExportableRows(rows);
        const headers = [
            'Model / Query',
            'Type',
            'Screen',
            'Specs',
            'Retail Avg $',
            'STR %',
            'Qty',
            'Suggested Unit $',
            'Line Total $',
        ];

        const lines = [headers.map(escapeCsvField).join(',')];
        for (const r of exportRows) {
            lines.push([
                r.model_name || 'Unnamed Unit',
                r.device_type,
                r.screen_tier,
                buildSpecsSummary(r),
                Number(r.retail_baseline || 0).toFixed(2),
                r.sell_through_rate === '' || r.sell_through_rate === null ? '' : Number(r.sell_through_rate).toFixed(1),
                String(r.qty || 0),
                Number(r._calc?.unit_price || 0).toFixed(2),
                Number(r._calc?.line_total || 0).toFixed(2),
            ].map(escapeCsvField).join(','));
        }

        lines.push([
            'TOTAL',
            '',
            '',
            summary?.active_tier_label || '',
            '',
            '',
            String(summary?.total_units || 0),
            '',
            Number(summary?.grand_total || 0).toFixed(2),
        ].map(escapeCsvField).join(','));

        // Prepend UTF-8 BOM for clean Microsoft Excel compatibility
        return '\uFEFF' + lines.join('\r\n');
    }

    async function copyForSpreadsheet(rows, summary) {
        const exportable = filterExportableRows(rows);
        if (exportable.length === 0) {
            throw new Error('Add at least one row with a model or retail price before copying.');
        }
        const tsv = buildTsv(rows, summary);
        await writeClipboardText(tsv);
        return exportable.length;
    }

    async function copyQuoteText(rows, summary) {
        const exportable = filterExportableRows(rows);
        if (exportable.length === 0) {
            throw new Error('Add at least one row with a model or retail price before copying.');
        }
        const txt = buildQuoteText(rows, summary);
        await writeClipboardText(txt);
        return exportable.length;
    }

    function downloadCsv(rows, summary) {
        const exportable = filterExportableRows(rows);
        if (exportable.length === 0) {
            throw new Error('Add at least one row with a model or retail price before exporting.');
        }
        const csv = buildCsv(rows, summary);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `b2b-pricing-quote-${stamp}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return exportable.length;
    }

    return {
        copyForSpreadsheet,
        copyQuoteText,
        downloadCsv,
        buildSpecsSummary,
    };
})();
