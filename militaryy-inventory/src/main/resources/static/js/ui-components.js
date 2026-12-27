(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const FOCUSABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function getDocument() {
        return typeof document !== 'undefined' ? document : null;
    }

    function escapeHtml(value) {
        const text = value == null ? '' : String(value);
        return text.replace(/[&<>'"]/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        })[character]);
    }

    function safeText(value, fallback = '') {
        return value == null || value === '' ? fallback : escapeHtml(value);
    }

    function setText(element, value, fallback = '') {
        if (element) element.textContent = value == null || value === '' ? fallback : String(value);
        return element;
    }

    function focusFirst(container, fallback = null) {
        const target = container && container.querySelector ? container.querySelector(FOCUSABLE) : null;
        const element = target || fallback;
        if (element && typeof element.focus === 'function') {
            element.focus({ preventScroll: true });
            return element;
        }
        return null;
    }

    function focus(element) {
        if (typeof element === 'string') {
            const doc = getDocument();
            element = doc && doc.querySelector(element);
        }
        if (element && typeof element.focus === 'function') element.focus({ preventScroll: true });
        return element || null;
    }

    function setLoading(target, loading = true, label = 'Yükleniyor') {
        if (!target) return target;
        const element = typeof target === 'string' ? getDocument()?.querySelector(target) : target;
        if (!element) return element;
        element.classList?.toggle('is-loading', Boolean(loading));
        if (loading && 'disabled' in element && !element.disabled) {
            element.dataset.uiWasEnabled = 'true';
            element.disabled = true;
        } else if (!loading && element.dataset.uiWasEnabled === 'true') {
            element.disabled = false;
            delete element.dataset.uiWasEnabled;
        }
        element.setAttribute?.('aria-busy', String(Boolean(loading)));
        if (loading) {
            element.dataset.uiLoadingLabel = element.getAttribute('aria-label') || '';
            if (!element.getAttribute('aria-label')) element.setAttribute('aria-label', label);
            element.querySelectorAll?.('button, input, select, textarea').forEach(control => {
                if (!control.disabled) {
                    control.dataset.uiWasEnabled = 'true';
                    control.disabled = true;
                }
            });
        } else {
            if (element.dataset.uiLoadingLabel) element.setAttribute('aria-label', element.dataset.uiLoadingLabel);
            else element.removeAttribute('aria-label');
            element.querySelectorAll?.('[data-ui-was-enabled="true"]').forEach(control => {
                control.disabled = false;
                delete control.dataset.uiWasEnabled;
            });
        }
        return element;
    }

    async function withLoading(target, task, label) {
        setLoading(target, true, label);
        try {
            return await task();
        } finally {
            setLoading(target, false, label);
        }
    }

    function clearError(target) {
        const element = typeof target === 'string' ? getDocument()?.querySelector(target) : target;
        if (!element) return element;
        element.hidden = true;
        element.textContent = '';
        element.classList?.remove('is-visible');
        return element;
    }

    function showError(target, error, fallback = 'Bir hata oluştu.') {
        const element = typeof target === 'string' ? getDocument()?.querySelector(target) : target;
        if (!element) return null;
        const message = error?.message || (typeof error === 'string' ? error : fallback);
        element.textContent = message;
        element.hidden = false;
        element.classList?.add('is-visible');
        if (error?.fieldErrors) {
            element.dataset.fieldErrors = JSON.stringify(error.fieldErrors);
        }
        return element;
    }

    function ensureToastContainer() {
        const doc = getDocument();
        if (!doc) return null;
        let container = doc.querySelector('[data-ui-toast-container]') || doc.getElementById('toast');
        if (container && container.id === 'toast') return container;
        if (!container) {
            container = doc.createElement('div');
            container.dataset.uiToastContainer = 'true';
            container.className = 'toast-container';
            container.setAttribute('aria-live', 'polite');
            container.setAttribute('aria-atomic', 'true');
            doc.body?.appendChild(container);
        }
        return container;
    }

    function toast(message, options = {}) {
        const container = ensureToastContainer();
        if (!container) return null;
        const doc = getDocument();
        const item = doc.createElement('div');
        const type = options.type || options.variant || 'info';
        item.className = `toast toast-${type}`;
        item.setAttribute('role', options.role || (type === 'error' ? 'alert' : 'status'));
        item.textContent = message == null ? '' : String(message);
        if (container.id === 'toast') {
            container.replaceChildren(item);
            container.classList.remove('hidden');
        } else container.appendChild(item);
        const duration = options.duration === 0 ? 0 : Math.max(500, Number(options.duration) || 4000);
        if (duration) setTimeout(() => {
            item.classList.add('is-leaving');
            setTimeout(() => item.remove(), 220);
        }, duration);
        return item;
    }

    function openModal(modal, options = {}) {
        const element = typeof modal === 'string' ? getDocument()?.querySelector(modal) : modal;
        if (!element) return null;
        element.hidden = false;
        element.classList?.remove('hidden');
        element.classList?.add('is-open');
        element.setAttribute('aria-hidden', 'false');
        element.dataset.uiPreviousFocus = getDocument()?.activeElement?.id || '';
        if (options.initialFocus) focus(options.initialFocus);
        else focusFirst(element);
        return element;
    }

    function closeModal(modal) {
        const element = typeof modal === 'string' ? getDocument()?.querySelector(modal) : modal;
        if (!element) return null;
        element.hidden = true;
        element.classList?.add('hidden');
        element.classList?.remove('is-open');
        element.setAttribute('aria-hidden', 'true');
        const previous = element.dataset.uiPreviousFocus;
        if (previous) {
            const doc = getDocument();
            focus(doc?.getElementById(previous));
        }
        return element;
    }

    function bindEscape(handler, options = {}) {
        const doc = getDocument();
        if (!doc || typeof handler !== 'function') return () => {};
        const listener = event => {
            if (event.key === 'Escape') handler(event);
        };
        doc.addEventListener('keydown', listener, options);
        return () => doc.removeEventListener('keydown', listener, options);
    }

    function trapFocus(container) {
        if (!container || typeof container.addEventListener !== 'function') return () => {};
        const listener = event => {
            if (event.key !== 'Tab') return;
            const elements = [...(container.querySelectorAll?.(FOCUSABLE) || [])];
            if (!elements.length) return;
            const first = elements[0]; const last = elements[elements.length - 1];
            if (event.shiftKey && getDocument()?.activeElement === first) {
                event.preventDefault(); last.focus();
            } else if (!event.shiftKey && getDocument()?.activeElement === last) {
                event.preventDefault(); first.focus();
            }
        };
        container.addEventListener('keydown', listener);
        return () => container.removeEventListener('keydown', listener);
    }

    function confirmAction(message, options = {}) {
        const nativeConfirm = options.native !== false && typeof root.confirm === 'function' ? root.confirm : null;
        if (nativeConfirm) return Promise.resolve(nativeConfirm(message));
        const doc = getDocument();
        if (!doc) return Promise.resolve(false);
        const modal = doc.createElement('div');
        modal.className = 'ui-modal is-open';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        const panel = doc.createElement('div');
        panel.className = 'ui-modal__panel';
        const title = doc.createElement('h2');
        title.textContent = options.title || 'Onay gerekli';
        const body = doc.createElement('p');
        body.textContent = message == null ? '' : String(message);
        const actions = doc.createElement('div');
        actions.className = 'ui-modal__actions';
        const cancel = doc.createElement('button');
        cancel.type = 'button'; cancel.textContent = options.cancelText || 'Vazgeç';
        const approve = doc.createElement('button');
        approve.type = 'button'; approve.textContent = options.confirmText || 'Onayla';
        approve.className = 'btn-primary';
        actions.append(cancel, approve); panel.append(title, body, actions); modal.append(panel); doc.body.append(modal);
        return new Promise(resolve => {
            const finish = value => { modal.remove(); resolve(value); };
            cancel.addEventListener('click', () => finish(false));
            approve.addEventListener('click', () => finish(true));
            bindEscape(() => finish(false), { once: true });
            approve.focus();
        });
    }

    const api = Object.freeze({
        escapeHtml, safeText, setText, focus, focusFirst,
        setLoading, loading: setLoading, withLoading,
        showError, setError: showError, clearError, toast, createToast: toast,
        openModal, closeModal, modal: Object.freeze({ open: openModal, close: closeModal }),
        bindEscape, onEscape: bindEscape, handleEscape: bindEscape, trapFocus,
        confirm: confirmAction, confirmAction, confirmDialog: confirmAction
    });
    root.WwUI = api;
})();
