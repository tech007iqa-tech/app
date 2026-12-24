/**
 * IQA Global Notification System
 * A lightweight, glassmorphic toast notification engine.
 */

class IqaNotificationEngine {
    constructor() {
        this.container = null;
        this.init();
    }

    init() {
        const existing = document.getElementById('toast-container');
        if (existing) {
            this.container = existing;
            return;
        }

        if (!document.body) return;

        this.container = document.createElement('div');
        this.container.id = 'toast-container';
        this.container.className = 'no-print';
        this.container.setAttribute('role', 'region');
        this.container.setAttribute('aria-label', 'Notifications');
        document.body.appendChild(this.container);
    }

    show(message, type = 'info', duration = 4000) {
        if (message === null || message === undefined || String(message).trim() === '') return null;
        if (!this.container) this.init();
        if (!this.container) return null;

        const normalizedType = type === 'warn' ? 'warning' : String(type || 'info').toLowerCase();
        const isUrgent = normalizedType === 'error' || normalizedType === 'warning';

        const toast = document.createElement('div');
        toast.className = `toast toast-${normalizedType}`;
        toast.setAttribute('role', isUrgent ? 'alert' : 'status');
        toast.setAttribute('aria-live', isUrgent ? 'assertive' : 'polite');
        toast.setAttribute('aria-atomic', 'true');

        let icon = 'ℹ️';
        if (normalizedType === 'success') icon = '✨';
        if (normalizedType === 'error') icon = '⚠️';
        if (normalizedType === 'warning') icon = '🔔';

        const iconEl = document.createElement('span');
        iconEl.className = 'toast-icon';
        iconEl.setAttribute('aria-hidden', 'true');
        iconEl.textContent = icon;

        const msgEl = document.createElement('span');
        msgEl.className = 'toast-message';
        msgEl.style.flex = '1 1 auto';
        msgEl.textContent = String(message);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'toast-close';
        closeBtn.setAttribute('aria-label', 'Dismiss notification');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:transparent;border:none;color:inherit;cursor:pointer;font-size:1rem;font-weight:800;min-width:48px;min-height:48px;margin:-12px -16px -12px 0;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;opacity:0.85;';
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.hide(toast);
        });

        toast.appendChild(iconEl);
        toast.appendChild(msgEl);
        toast.appendChild(closeBtn);

        this.container.appendChild(toast);

        const ms = typeof duration === 'number' && duration > 0 ? duration : (isUrgent ? 5500 : 4000);
        const scheduleHide = (delay) => {
            if (toast._hideTimer) clearTimeout(toast._hideTimer);
            toast._hideTimer = setTimeout(() => this.hide(toast), delay);
        };

        scheduleHide(ms);

        toast.addEventListener('mouseenter', () => {
            if (toast._hideTimer) {
                clearTimeout(toast._hideTimer);
                toast._hideTimer = null;
            }
        });
        toast.addEventListener('mouseleave', () => scheduleHide(1800));
        toast.addEventListener('focusin', () => {
            if (toast._hideTimer) {
                clearTimeout(toast._hideTimer);
                toast._hideTimer = null;
            }
        });
        toast.addEventListener('focusout', () => scheduleHide(1800));

        return toast;
    }

    hide(toast) {
        if (!toast || toast.classList.contains('hiding')) return;
        if (toast._hideTimer) {
            clearTimeout(toast._hideTimer);
            toast._hideTimer = null;
        }

        toast.classList.add('hiding');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 400);
    }

    // Shortcut methods
    success(msg, dur) { return this.show(msg, 'success', dur); }
    error(msg, dur) { return this.show(msg, 'error', dur); }
    warn(msg, dur) { return this.show(msg, 'warning', dur); }
    warning(msg, dur) { return this.show(msg, 'warning', dur); }
    info(msg, dur) { return this.show(msg, 'info', dur); }
}

// Global instance with backward-compatible aliases
window.IQA_Notify = new IqaNotificationEngine();
window.Notifications = window.IQA_Notify;
window.LatinosPC_Notify = window.IQA_Notify;
window.Notify = window.IQA_Notify;
window.notifications = window.IQA_Notify;

// Check for session-based notifications (PHP flash messages)
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('msg')) {
        const msg = urlParams.get('msg');

        const messages = {
            'added': 'New entry successfully added ✨',
            'updated': 'Changes saved successfully 💾',
            'deleted': 'Item removed from database 🗑️',
            'customer_deleted': 'Customer profile permanently deleted',
            'order_deleted': 'Order removed from registry',
            'order_finalized': 'Order manifest finalized and archived ✅',
            'item_removed': 'Item removed from batch',
            'zone_deleted': 'Warehouse zone cleared 🧹',
            'zone_merged': 'Locations successfully merged 🔄',
            'working_zone_merged': 'Working zones successfully merged 🔄',
            'working_zone_updated': 'Working zone renamed successfully 💾',
            'error': 'An unexpected error occurred ⚠️',
            'unauthorized': 'Security access denied 🚫'
        };

        if (messages[msg]) {
            window.IQA_Notify.show(messages[msg], msg.includes('error') || msg === 'unauthorized' ? 'error' : 'success');
        }

        // Clean URL without refresh while preserving hash
        const url = new URL(window.location.href);
        url.searchParams.delete('msg');
        window.history.replaceState({}, '', url.pathname + url.search + window.location.hash);
    }
});
