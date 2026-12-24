<?php
include 'core/auth.php'; // Session is already started and checked
require_once __DIR__ . '/../core/database.php';

$inbound_saved_url = '';
$inbound_saved_mode = 'ocr_only';
try {
    $conn_wh_inb = Database::warehouse();
    $stmt_s = $conn_wh_inb->prepare("SELECT key, value FROM settings WHERE key IN ('inbound_host_url', 'inbound_mode')");
    $stmt_s->execute();
    foreach ($stmt_s->fetchAll(PDO::FETCH_ASSOC) as $row_s) {
        if ($row_s['key'] === 'inbound_host_url') $inbound_saved_url = trim((string)$row_s['value']);
        if ($row_s['key'] === 'inbound_mode') $inbound_saved_mode = trim((string)$row_s['value']);
    }
} catch (Exception $e) {}
$initial_src = 'about:blank';
?>
<style>
.container.order-view {
    padding: 0 !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    max-width: 100% !important;
    width: 100% !important;
}
.footer {
    display: none !important;
}
</style>

<div id="inbound-fallback-banner" class="inbound-fallback-strip" hidden>
    <span id="inbound-fallback-text">Remote Inbound host is unreachable — running on Local fallback.</span>
    <form class="inbound-quick-ip-form" onsubmit="InboundHost.quickSaveIp(event)">
        <label for="inbound-quick-ip" style="font-size:0.78rem; font-weight:800;">New IP:</label>
        <input type="text" id="inbound-quick-ip" class="inbound-quick-ip-input" placeholder="192.168.3.66" autocomplete="off" onfocus="InboundHost.selectLastOctet(this)">
        <button type="submit" id="btn-inbound-quick-connect" class="inbound-toolbar-btn inbound-toolbar-btn-settings" style="min-height:36px;">Connect</button>
        <button type="button" class="inbound-toolbar-btn" style="min-height:36px;" onclick="InboundHost.syncNow()">↻ Retry</button>
    </form>
</div>

<div class="inbound-iframe-container" style="width: 100%; margin: 0; padding: 0; height: calc(100vh - 120px); border-radius: 16px; overflow: hidden; border: 1px solid var(--border-color); box-shadow: var(--shadow-md);">
    <iframe
        id="inbound-terminal-frame"
        src="<?= htmlspecialchars($initial_src) ?>"
        style="width: 100%; height: 100%; border: none; display: block; background: #09090b;"
        allow="camera; clipboard-read; clipboard-write"
    ></iframe>
</div>

<!-- Inbound Host Connection Settings Modal -->
<div id="inbound-host-modal" class="inbound-host-modal" hidden role="dialog" aria-modal="true" aria-labelledby="inbound-host-modal-title" onclick="if(event.target===this) InboundHost.closeModal()">
    <div class="inbound-host-dialog">
        <div class="inbound-host-dialog-head">
            <div>
                <h2 id="inbound-host-modal-title">🌐 Inbound Terminal Server</h2>
                <p>Point this page to a remote <code>sampleWHdata</code> PC on your LAN, or default to this local server automatically when offline.</p>
            </div>
            <button type="button" class="inbound-host-close" onclick="InboundHost.closeModal()" aria-label="Close">✕</button>
        </div>

        <form id="inbound-host-form" onsubmit="InboundHost.saveSettings(event)" style="display:flex; flex-direction:column; gap:14px;">
            <div class="inbound-host-field">
                <label for="inbound-mode-select">Connection Mode</label>
                <select id="inbound-mode-select" name="mode">
                    <option value="ocr_only">Hybrid — Local Mirror UI + Remote AI Laptop (Recommended)</option>
                    <option value="auto">Full Remote — Load UI &amp; AI from Remote PC (Fallback to Local)</option>
                    <option value="local">Local Only — Always use Local UI &amp; Local OCR</option>
                </select>
            </div>

            <div class="inbound-host-field">
                <label for="inbound-ip-input">Remote PC IP / Computer Name &amp; Folder</label>
                <div class="inbound-ip-split-row">
                    <span class="inbound-ip-affix">http://</span>
                    <input
                        type="text"
                        id="inbound-ip-input"
                        placeholder="192.168.3.66"
                        autocomplete="off"
                        onfocus="InboundHost.selectLastOctet(this)"
                        oninput="InboundHost.syncSplitToFullUrl()"
                    >
                    <input
                        type="text"
                        id="inbound-path-input"
                        class="inbound-ip-path-input"
                        value="/sampleWHdata"
                        placeholder="/sampleWHdata"
                        autocomplete="off"
                        oninput="InboundHost.syncSplitToFullUrl()"
                        title="Folder path on the remote PC"
                    >
                </div>
                <input type="hidden" id="inbound-host-url-input" name="host_url">
                <div id="inbound-recent-hosts" class="inbound-recent-hosts"></div>
                <span class="inbound-host-help">
                    Click the IP box to quickly replace the last octet (e.g. <code>.66</code> → <code>.74</code>) and press <strong>Enter</strong>. Tip: you can also enter the PC's Windows name (e.g. <code>WAREHOUSE-PC</code>) so DHCP IP changes won't break it.
                </span>
            </div>

            <div class="inbound-diag-card" id="inbound-diag-card">
                <div class="inbound-diag-item">
                    <span class="inbound-diag-label">Status</span>
                    <span class="inbound-diag-val" id="diag-status">Checking…</span>
                </div>
                <div class="inbound-diag-item">
                    <span class="inbound-diag-label">Active Source</span>
                    <span class="inbound-diag-val" id="diag-source">—</span>
                </div>
                <div class="inbound-diag-item">
                    <span class="inbound-diag-label">Committed Rows (Remote / Local)</span>
                    <span class="inbound-diag-val" id="diag-rows">—</span>
                </div>
                <div class="inbound-diag-item">
                    <span class="inbound-diag-label">Last Verified Sync</span>
                    <span class="inbound-diag-val" id="diag-last-sync">Never</span>
                </div>
                <div class="inbound-diag-item inbound-diag-full">
                    <span class="inbound-diag-label">This Main Server LAN URL (for other PCs)</span>
                    <span class="inbound-diag-val" id="diag-server-lan">—</span>
                </div>
                <div class="inbound-diag-item inbound-diag-full" id="diag-error-wrap" hidden>
                    <span class="inbound-diag-label">Diagnostic Note</span>
                    <span class="inbound-diag-val inbound-diag-error" id="diag-error"></span>
                </div>
            </div>

            <div class="inbound-host-actions">
                <button type="button" class="inbound-btn-action" onclick="InboundHost.resetLocal()">Use Local</button>
                <button type="button" id="btn-inbound-test" class="inbound-btn-action" onclick="InboundHost.testInputUrl()">Test Ping</button>
                <button type="submit" id="btn-inbound-save" class="inbound-btn-action inbound-btn-primary">Save &amp; Connect</button>
            </div>
        </form>
    </div>
</div>

<script>
(function () {
    const LOCAL_IFRAME_URL = '../sampleWHdata/audit.html';
    const RECENT_KEY = 'iqa_inbound_recent_hosts_v1';
    const state = {
        activeSource: 'local',
        baseIframeUrl: '',
        iframeUrl: LOCAL_IFRAME_URL,
        remoteOrigin: '',
        hostUrl: <?= json_encode($inbound_saved_url) ?>,
        mode: <?= json_encode($inbound_saved_mode) ?>,
        busy: false,
    };

    function parseHostParts(rawUrl) {
        const cleaned = String(rawUrl || '').trim();
        if (!cleaned) return { host: '', path: '/sampleWHdata' };
        try {
            const withScheme = /^https?:\/\//i.test(cleaned) ? cleaned : ('http://' + cleaned);
            const u = new URL(withScheme);
            let p = (u.pathname || '').replace(/\/(?:audit\.html|history\.html|settings\.html|process\.php)$/i, '').replace(/\/+$/, '');
            if (!p) p = '/sampleWHdata';
            return { host: u.host, path: p };
        } catch (e) {
            return { host: cleaned.replace(/^https?:\/\//i, ''), path: '/sampleWHdata' };
        }
    }

    function composeHostUrl(hostRaw, pathRaw) {
        const h = String(hostRaw || '').trim();
        if (!h) return '';
        if (/^https?:\/\//i.test(h)) {
            const parsed = parseHostParts(h);
            return `http://${parsed.host}${parsed.path}`;
        }
        let p = String(pathRaw || '/sampleWHdata').trim();
        if (p && !p.startsWith('/')) p = '/' + p;
        p = p.replace(/\/+$/, '');
        return `http://${h.replace(/\/+$/, '')}${p || '/sampleWHdata'}`;
    }

    function selectLastOctet(inputEl) {
        if (!inputEl || !inputEl.value) return;
        const val = inputEl.value;
        const lastDot = val.lastIndexOf('.');
        if (lastDot !== -1 && /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(val)) {
            const colonIdx = val.indexOf(':', lastDot);
            const endIdx = colonIdx !== -1 ? colonIdx : val.length;
            setTimeout(() => {
                try { inputEl.setSelectionRange(lastDot + 1, endIdx); } catch (e) {}
            }, 0);
        }
    }

    function syncSplitToFullUrl() {
        const ipEl = document.getElementById('inbound-ip-input');
        const pathEl = document.getElementById('inbound-path-input');
        const fullEl = document.getElementById('inbound-host-url-input');
        if (!ipEl || !fullEl) return;
        const rawIp = ipEl.value.trim();
        // If user pasted a full URL into the IP box, automatically split it cleanly
        if (/^https?:\/\//i.test(rawIp) || rawIp.includes('/')) {
            const parts = parseHostParts(rawIp);
            ipEl.value = parts.host;
            if (pathEl) pathEl.value = parts.path;
        }
        fullEl.value = composeHostUrl(ipEl.value, pathEl ? pathEl.value : '/sampleWHdata');
    }

    function saveRecentHost(url) {
        if (!url) return;
        try {
            const parts = parseHostParts(url);
            if (!parts.host) return;
            const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
            const clean = Array.isArray(list) ? list.filter((x) => x !== url) : [];
            clean.unshift(url);
            localStorage.setItem(RECENT_KEY, JSON.stringify(clean.slice(0, 4)));
        } catch (e) {}
    }

    function renderRecentHosts() {
        const wrap = document.getElementById('inbound-recent-hosts');
        if (!wrap) return;
        let list = [];
        try {
            list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
            if (!Array.isArray(list)) list = [];
        } catch (e) { list = []; }
        if (list.length === 0) {
            wrap.innerHTML = '';
            return;
        }
        wrap.innerHTML = '<span style="font-size:0.7rem; font-weight:800; color:#64748b; text-transform:uppercase;">Recent:</span>'
            + list.map((u) => {
                const p = parseHostParts(u);
                const safeUrl = u.replace(/"/g, '&quot;');
                const safeHost = p.host.replace(/</g, '&lt;');
                return `<button type="button" class="inbound-recent-chip" onclick="InboundHost.pickRecent('${safeUrl.replace(/'/g, "\\'")}')">${safeHost}</button>`;
            }).join('');
    }

    function pickRecent(url) {
        const parts = parseHostParts(url);
        const ipEl = document.getElementById('inbound-ip-input');
        const pathEl = document.getElementById('inbound-path-input');
        const modeSelect = document.getElementById('inbound-mode-select');
        if (ipEl) ipEl.value = parts.host;
        if (pathEl) pathEl.value = parts.path;
        if (modeSelect && modeSelect.value === 'local') modeSelect.value = 'ocr_only';
        syncSplitToFullUrl();
        testInputUrl();
    }

    function getCsrf() {
        const meta = document.querySelector('meta[name="csrf-token"]');
        return meta ? (meta.getAttribute('content') || '') : '';
    }

    function notify(type, msg) {
        const engine = window.Notifications || window.IQA_Notify;
        if (engine && typeof engine.show === 'function') {
            engine.show(msg, type);
        } else if (engine && typeof engine[type] === 'function') {
            engine[type](msg);
        }
    }

    function withCacheBuster(url) {
        if (!url || url === 'about:blank') return url;
        const hashIdx = url.indexOf('#');
        const base = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
        const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
        const sep = base.includes('?') ? '&' : '?';
        return `${base}${sep}_cb=${Date.now()}${hash}`;
    }

    function setIframeUrl(url, forceReload = false) {
        const frame = document.getElementById('inbound-terminal-frame');
        if (!frame) return;
        const next = url || LOCAL_IFRAME_URL;
        if (forceReload || state.baseIframeUrl !== next) {
            state.baseIframeUrl = next;
            const busted = withCacheBuster(next);
            frame.setAttribute('src', busted);
            state.iframeUrl = busted;
        }
    }

    function reloadFrame() {
        setIframeUrl(state.baseIframeUrl || LOCAL_IFRAME_URL, true);
    }

    function shortHost(url) {
        if (!url) return 'Local';
        try {
            const u = new URL(url);
            return u.host;
        } catch (e) {
            return url;
        }
    }

    function renderStatus(data, updateIframe = true, forceReloadIframe = false) {
        if (!data) return;
        state.activeSource = data.active_source || 'local';
        state.remoteOrigin = data.remote_origin || '';
        state.hostUrl = data.host_url || '';
        state.mode = data.mode || 'auto';

        const pill = document.getElementById('inbound-conn-pill');
        const label = document.getElementById('inbound-conn-label');
        const banner = document.getElementById('inbound-fallback-banner');
        const bannerText = document.getElementById('inbound-fallback-text');

        if (pill && label) {
            pill.classList.remove('is-checking', 'is-remote', 'is-local', 'is-fallback');
            if (data.active_source === 'hybrid') {
                pill.classList.add('is-remote');
                label.textContent = `Local Mirror + AI: ${shortHost(data.host_url)} · ${data.latency_ms || 0}ms`;
            } else if (data.active_source === 'remote') {
                pill.classList.add('is-remote');
                label.textContent = `Remote: ${shortHost(data.host_url)} · ${data.latency_ms || 0}ms`;
            } else if (data.fallback_used) {
                pill.classList.add('is-fallback');
                label.textContent = `Fallback: Local (${shortHost(data.host_url)} offline)`;
            } else {
                pill.classList.add('is-local');
                label.textContent = `Local Server (${data.local_rows ?? 0} rows)`;
            }
        }

        if (banner && bannerText) {
            if (data.fallback_used) {
                bannerText.textContent = `Remote AI laptop (${shortHost(data.host_url)}) offline — using Local fallback.`;
                const quickIp = document.getElementById('inbound-quick-ip');
                if (quickIp && document.activeElement !== quickIp) {
                    quickIp.value = parseHostParts(data.host_url).host;
                }
                banner.hidden = false;
            } else {
                banner.hidden = true;
            }
        }
        if ((data.active_source === 'remote' || data.active_source === 'hybrid') && data.host_url) {
            saveRecentHost(data.host_url);
        }

        renderDiagnostics(data);

        if (updateIframe) {
            setIframeUrl(data.iframe_url || LOCAL_IFRAME_URL, forceReloadIframe);
        }
    }

    function renderDiagnostics(data) {
        const elStatus = document.getElementById('diag-status');
        const elSource = document.getElementById('diag-source');
        const elRows = document.getElementById('diag-rows');
        const elSync = document.getElementById('diag-last-sync');
        const elLan = document.getElementById('diag-server-lan');
        const elErrWrap = document.getElementById('diag-error-wrap');
        const elErr = document.getElementById('diag-error');

        if (elStatus) {
            if (data.active_source === 'hybrid') {
                elStatus.textContent = `Local Mirror + Remote AI Connected (${data.latency_ms}ms)`;
            } else if (data.active_source === 'remote') {
                const keyTxt = data.remote_has_key ? 'OCR Key OK' : 'No OCR Key';
                elStatus.textContent = `Connected (${data.latency_ms}ms · ${keyTxt})`;
            } else if (data.fallback_used) {
                elStatus.textContent = 'Remote Unreachable → Local Fallback';
            } else {
                elStatus.textContent = 'Connected (Local Server)';
            }
        }
        if (elSource) {
            elSource.textContent = data.active_source === 'hybrid'
                ? `UI: Local · AI OCR: ${shortHost(data.tested_url || data.host_url)}`
                : (data.active_source === 'remote' ? (data.tested_url || data.host_url) : 'Local (../sampleWHdata)');
        }
        if (elRows) {
            elRows.textContent = (data.active_source === 'remote' || data.active_source === 'hybrid')
                ? `${data.remote_rows} remote / ${data.local_rows} local`
                : `${data.local_rows} local`;
        }
        if (elSync) {
            elSync.textContent = data.last_sync ? `${data.last_sync} UTC` : 'Not synced yet';
        }
        if (elLan) {
            elLan.textContent = data.server_lan_url || window.location.href;
        }
        if (elErrWrap && elErr) {
            if (data.error) {
                elErr.textContent = data.error;
                elErrWrap.hidden = false;
            } else {
                elErrWrap.hidden = true;
            }
        }
    }

    async function fetchStatus(updateIframe = true) {
        try {
            const res = await fetch('api/inbound_host.php?action=status&_t=' + Date.now(), {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const json = await res.json();
            if (json && json.success && json.data) {
                renderStatus(json.data, updateIframe);
                return json.data;
            }
        } catch (err) {
            setIframeUrl(LOCAL_IFRAME_URL, false);
        }
        return null;
    }

    async function testInputUrl() {
        syncSplitToFullUrl();
        const input = document.getElementById('inbound-host-url-input');
        const btn = document.getElementById('btn-inbound-test');
        const rawUrl = (input ? input.value : '').trim();
        if (!rawUrl) {
            notify('info', 'IP is blank — Local ../sampleWHdata will be used.');
            await fetchStatus(false);
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = 'Testing…'; }
        try {
            const res = await fetch('api/inbound_host.php?action=status&test_url=' + encodeURIComponent(rawUrl) + '&_t=' + Date.now(), {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const json = await res.json();
            if (json && json.success && json.data) {
                renderDiagnostics(json.data);
                if (json.data.active_source === 'remote' || json.data.active_source === 'hybrid') {
                    notify('success', `Remote AI host reachable (${json.data.latency_ms}ms)!`);
                } else {
                    notify('warning', `Unreachable: ${json.data.error || 'Host offline'}`);
                }
            } else {
                notify('error', (json && json.error) || 'Invalid URL.');
            }
        } catch (err) {
            notify('error', 'Failed to test host.');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = 'Test Ping'; }
        }
    }

    async function saveHostPayload(hostUrl, mode, closeAfter = true) {
        const res = await fetch('api/inbound_host.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRF-Token': getCsrf()
            },
            credentials: 'same-origin',
            body: JSON.stringify({
                action: 'save_host',
                host_url: hostUrl,
                mode: mode,
                csrf_token: getCsrf()
            })
        });
        const json = await res.json();
        if (json && json.success && json.data) {
            renderStatus(json.data, true, true);
            notify(json.data.fallback_used ? 'warning' : 'success', json.message || 'Inbound host updated.');
            if (closeAfter) closeModal();
        } else {
            notify('error', (json && json.error) || 'Failed to save host settings.');
        }
    }

    async function saveSettings(e) {
        if (e) e.preventDefault();
        syncSplitToFullUrl();
        const urlInput = document.getElementById('inbound-host-url-input');
        const modeSelect = document.getElementById('inbound-mode-select');
        const saveBtn = document.getElementById('btn-inbound-save');

        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Connecting…'; }
        try {
            await saveHostPayload(urlInput ? urlInput.value.trim() : '', modeSelect ? modeSelect.value : 'auto', true);
        } catch (err) {
            notify('error', 'Network error saving Inbound host.');
        } finally {
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save & Connect'; }
        }
    }

    async function quickSaveIp(e) {
        if (e) e.preventDefault();
        const quickIp = document.getElementById('inbound-quick-ip');
        const btn = document.getElementById('btn-inbound-quick-connect');
        const rawIp = quickIp ? quickIp.value.trim() : '';
        if (!rawIp) return;
        const currentParts = parseHostParts(state.hostUrl);
        const composed = composeHostUrl(rawIp, currentParts.path || '/sampleWHdata');
        const nextMode = (state.mode === 'auto') ? 'auto' : 'ocr_only';
        if (btn) { btn.disabled = true; btn.textContent = 'Connecting…'; }
        try {
            await saveHostPayload(composed, nextMode, false);
        } catch (err) {
            notify('error', 'Network error reconnecting IP.');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = 'Connect'; }
        }
    }

    async function resetLocal() {
        const ipEl = document.getElementById('inbound-ip-input');
        const urlInput = document.getElementById('inbound-host-url-input');
        const modeSelect = document.getElementById('inbound-mode-select');
        if (ipEl) ipEl.value = '';
        if (urlInput) urlInput.value = '';
        if (modeSelect) modeSelect.value = 'local';
        await saveSettings(null);
    }

    async function syncNow() {
        if (state.busy) return;
        state.busy = true;
        const btn = document.getElementById('btn-inbound-sync');
        if (btn) btn.disabled = true;

        try {
            const res = await fetch('api/inbound_host.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-Token': getCsrf()
                },
                credentials: 'same-origin',
                body: JSON.stringify({ action: 'sync', csrf_token: getCsrf() })
            });
            const json = await res.json();
            if (json && json.success && json.data) {
                renderStatus(json.data, true, true);
                notify(json.data.fallback_used ? 'warning' : 'success', json.message || 'Sync complete.');
            } else {
                notify('error', (json && json.error) || 'Sync failed.');
            }
        } catch (err) {
            notify('error', 'Sync request failed.');
        } finally {
            state.busy = false;
            if (btn) btn.disabled = false;
        }
    }

    function openModal() {
        const modal = document.getElementById('inbound-host-modal');
        const ipEl = document.getElementById('inbound-ip-input');
        const pathEl = document.getElementById('inbound-path-input');
        const modeSelect = document.getElementById('inbound-mode-select');
        const parts = parseHostParts(state.hostUrl || '');
        if (ipEl) ipEl.value = parts.host;
        if (pathEl) pathEl.value = parts.path || '/sampleWHdata';
        if (modeSelect) modeSelect.value = state.mode || 'auto';
        syncSplitToFullUrl();
        renderRecentHosts();
        if (modal) modal.hidden = false;
        if (ipEl) {
            ipEl.focus();
            selectLastOctet(ipEl);
        }
        fetchStatus(false);
    }

    function closeModal() {
        const modal = document.getElementById('inbound-host-modal');
        if (modal) modal.hidden = true;
    }

    // Cross-Origin postMessage bridge so a remote LAN sampleWHdata iframe can still
    // send validated CSV manifests directly into THIS server's import_warehouse workflow!
    window.addEventListener('message', async (event) => {
        const allowedOrigins = new Set([window.location.origin]);
        if (state.remoteOrigin) allowedOrigins.add(state.remoteOrigin);
        if (!allowedOrigins.has(event.origin)) return;

        const data = event.data;
        if (!data || typeof data !== 'object') return;

        if (data.type === 'INBOUND_OPEN_IMPORT_WAREHOUSE') {
            window.location.href = 'index.php?view=import_warehouse';
            return;
        }

        if (data.type === 'INBOUND_SEND_WAREHOUSE_CSV' && typeof data.csv === 'string') {
            try {
                const blob = new Blob([data.csv], { type: 'text/csv' });
                const file = new File([blob], data.filename || 'temp_import.csv', { type: 'text/csv' });
                const formData = new FormData();
                formData.append('inventory_csv', file);
                const resp = await fetch('index.php?view=import_warehouse', {
                    method: 'POST',
                    body: formData,
                    credentials: 'same-origin'
                });
                if (resp.ok) {
                    window.location.href = 'index.php?view=import_warehouse';
                } else {
                    notify('error', 'Server rejected CSV handoff from remote Inbound terminal.');
                }
            } catch (err) {
                notify('error', 'Failed to transfer CSV to Warehouse Import.');
            }
            return;
        }

        if (data.type === 'INBOUND_COMMITTED_NOTIFY') {
            syncNow();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    window.InboundHost = {
        openModal,
        closeModal,
        saveSettings,
        quickSaveIp,
        resetLocal,
        testInputUrl,
        syncNow,
        reloadFrame,
        refreshStatus: fetchStatus,
        selectLastOctet,
        syncSplitToFullUrl,
        pickRecent,
    };

    document.addEventListener('DOMContentLoaded', () => {
        fetchStatus(true);
    });
})();
</script>
