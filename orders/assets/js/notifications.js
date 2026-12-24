/**
 * Standalone IQA Live Notification Engine
 * Standardized system-wide toast notification alerts.
 */

const IQA_Notify = {
    maxVisible: 5,

    _getContainer() {
        let container = document.getElementById('iqa-notification-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'iqa-notification-container';
            container.className = 'no-print';
            container.setAttribute('role', 'region');
            container.setAttribute('aria-label', 'Notifications');
            container.style.cssText = [
                'position: fixed',
                'top: 20px',
                'right: 20px',
                'z-index: 99999',
                'display: flex',
                'flex-direction: column',
                'gap: 10px',
                'max-width: 380px',
                'width: calc(100% - 40px)',
                'pointer-events: none'
            ].join('; ') + ';';
            document.body.appendChild(container);
        }
        return container;
    },

    dismiss(toast) {
        if (!toast || toast.dataset.dismissed === '1') return;
        toast.dataset.dismissed = '1';
        if (toast._dismissTimer) {
            clearTimeout(toast._dismissTimer);
            toast._dismissTimer = null;
        }
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-16px)';
        setTimeout(() => {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 320);
    },

    show(message, type = 'success', duration = 4000) {
        if (message === null || message === undefined || String(message).trim() === '') return null;

        const container = this._getContainer();
        const normalizedType = type === 'warn' ? 'warning' : String(type || 'success').toLowerCase();

        // Cap visible stack so bulk operations never flood the viewport
        while (container.children.length >= this.maxVisible) {
            this.dismiss(container.firstElementChild);
            if (container.firstElementChild) container.firstElementChild.remove();
        }

        const palettes = {
            success: { bg: 'rgba(22, 101, 52, 0.97)', border: '#22c55e', icon: '✅' },
            error: { bg: 'rgba(185, 28, 28, 0.97)', border: '#f87171', icon: '❌' },
            warning: { bg: 'rgba(161, 74, 9, 0.97)', border: '#fbbf24', icon: '⚠️' },
            info: { bg: 'rgba(3, 105, 161, 0.97)', border: '#38bdf8', icon: 'ℹ️' }
        };
        const style = palettes[normalizedType] || palettes.success;
        const isUrgent = normalizedType === 'error' || normalizedType === 'warning';

        const toast = document.createElement('div');
        toast.className = `iqa-toast iqa-toast-${normalizedType}`;
        toast.setAttribute('role', isUrgent ? 'alert' : 'status');
        toast.setAttribute('aria-live', isUrgent ? 'assertive' : 'polite');
        toast.setAttribute('aria-atomic', 'true');
        toast.style.cssText = [
            `background: ${style.bg}`,
            'color: #ffffff',
            'padding: 12px 14px 12px 16px',
            'border-radius: 12px',
            `border: 1px solid ${style.border}`,
            'box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 4px 10px -2px rgba(0, 0, 0, 0.15)',
            "font-family: 'Outfit', system-ui, -apple-system, sans-serif",
            'font-size: 0.92rem',
            'line-height: 1.35',
            'font-weight: 600',
            'display: flex',
            'align-items: center',
            'gap: 10px',
            'pointer-events: auto',
            'opacity: 0',
            'transform: translateY(-16px)',
            'transition: opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1), transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
        ].join('; ') + ';';

        const iconEl = document.createElement('span');
        iconEl.setAttribute('aria-hidden', 'true');
        iconEl.style.cssText = 'font-size: 1.1rem; flex-shrink: 0; line-height: 1;';
        iconEl.textContent = style.icon;

        const msgEl = document.createElement('span');
        msgEl.style.cssText = 'flex: 1 1 auto; word-break: break-word;';
        msgEl.textContent = String(message);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Dismiss notification');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = [
            'background: transparent',
            'border: none',
            'color: #ffffff',
            'cursor: pointer',
            'font-size: 1rem',
            'font-weight: 800',
            'min-width: 48px',
            'min-height: 48px',
            'margin: -10px -10px -10px 0',
            'display: inline-flex',
            'align-items: center',
            'justify-content: center',
            'flex-shrink: 0',
            'border-radius: 10px',
            'opacity: 0.85',
            'transition: opacity 0.15s ease, background-color 0.15s ease'
        ].join('; ') + ';';
        closeBtn.addEventListener('click', () => this.dismiss(toast));
        closeBtn.addEventListener('mouseenter', () => {
            closeBtn.style.opacity = '1';
            closeBtn.style.backgroundColor = 'rgba(255, 255, 255, 0.16)';
        });
        closeBtn.addEventListener('mouseleave', () => {
            closeBtn.style.opacity = '0.85';
            closeBtn.style.backgroundColor = 'transparent';
        });

        toast.appendChild(iconEl);
        toast.appendChild(msgEl);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        // Force reflow to trigger entrance transition
        toast.offsetHeight;
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';

        const ms = typeof duration === 'number' && duration > 0 ? duration : (isUrgent ? 5500 : 4000);
        const scheduleDismiss = (delay) => {
            if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
            toast._dismissTimer = setTimeout(() => this.dismiss(toast), delay);
        };

        scheduleDismiss(ms);

        toast.addEventListener('mouseenter', () => {
            if (toast._dismissTimer) {
                clearTimeout(toast._dismissTimer);
                toast._dismissTimer = null;
            }
        });
        toast.addEventListener('mouseleave', () => scheduleDismiss(1800));
        toast.addEventListener('focusin', () => {
            if (toast._dismissTimer) {
                clearTimeout(toast._dismissTimer);
                toast._dismissTimer = null;
            }
        });
        toast.addEventListener('focusout', () => scheduleDismiss(1800));

        return toast;
    },

    success(message, duration) {
        return this.show(message, 'success', duration);
    },

    error(message, duration) {
        return this.show(message, 'error', duration);
    },

    warning(message, duration) {
        return this.show(message, 'warning', duration);
    },

    warn(message, duration) {
        return this.show(message, 'warning', duration);
    },

    info(message, duration) {
        return this.show(message, 'info', duration);
    }
};

// Expose globally across all legacy & modern caller aliases
window.IQA_Notify = IQA_Notify;
window.Notifications = IQA_Notify;
window.Notify = IQA_Notify;
window.notifications = IQA_Notify;
window.LatinosPC_Notify = IQA_Notify;

// Surface URL ?msg= flash redirects as live toasts when no inline banner handled them
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (!urlParams.has('msg')) return;

    const msgKey = urlParams.get('msg');
    const errDetail = urlParams.get('err');
    const hasInlineBanner = Boolean(document.getElementById('status-msg'));

    const messages = {
        added: { text: 'New entry successfully added.', type: 'success' },
        updated: { text: 'Changes saved successfully.', type: 'success' },
        deleted: { text: 'Item removed from database.', type: 'success' },
        synced: { text: 'Inventory synchronized successfully.', type: 'success' },
        customer_deleted: { text: 'Customer profile permanently deleted.', type: 'warning' },
        order_deleted: { text: 'Order removed from registry.', type: 'warning' },
        order_finalized: { text: 'Order manifest finalized and archived.', type: 'success' },
        item_removed: { text: 'Item removed from batch.', type: 'info' },
        zone_added: { text: 'Warehouse zone added.', type: 'success' },
        zone_updated: { text: 'Warehouse zone updated.', type: 'success' },
        zone_merged: { text: 'Locations successfully merged.', type: 'success' },
        zone_deleted: { text: 'Warehouse zone cleared.', type: 'warning' },
        working_zone_updated: { text: 'Working zone updated.', type: 'success' },
        working_zone_merged: { text: 'Working zones merged.', type: 'success' },
        working_zone_deleted: { text: 'Working zone removed.', type: 'warning' },
        shelf_added: { text: 'Shelf added to zone.', type: 'success' },
        status_added: { text: 'Location status added.', type: 'success' },
        location_archived: { text: 'Location archived.', type: 'info' },
        location_restored: { text: 'Location restored.', type: 'success' },
        photo_uploaded: { text: 'Photo uploaded successfully.', type: 'success' },
        photo_deleted: { text: 'Photo removed.', type: 'info' },
        photo_not_found: { text: 'Photo was already removed or not found.', type: 'warning' },
        photo_error: { text: errDetail ? `Photo error: ${errDetail}` : 'Photo upload failed.', type: 'error' },
        error: { text: errDetail || 'An unexpected error occurred.', type: 'error' },
        unauthorized: { text: 'Security access denied.', type: 'error' }
    };

    if (!hasInlineBanner && messages[msgKey]) {
        IQA_Notify.show(messages[msgKey].text, messages[msgKey].type);
    }

    // Clean flash params while preserving URL hash
    const url = new URL(window.location.href);
    url.searchParams.delete('msg');
    url.searchParams.delete('err');
    window.history.replaceState({}, '', url.pathname + url.search + window.location.hash);
});
