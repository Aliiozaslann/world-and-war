(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const DEFAULT_TIMEOUT_MS = 10000;
    // Yönetici sayfası dil sistemini yüklemez; iletiler orada Türkçe kalır
    const t = (text, params = {}) => root.WwI18n ? root.WwI18n.t(text, params) : text.replace(/\{(\w+)\}/g, (_, name) => params[name]);

    class ApiError extends Error {
        constructor(message, details = {}) {
            super(message || t('İstek başarısız oldu.'));
            this.name = 'ApiError';
            Object.assign(this, details);
        }
    }

    function normalizeFieldErrors(errors) {
        if (!errors) return {};
        if (Array.isArray(errors)) {
            return errors.reduce((result, item) => {
                if (!item) return result;
                const field = item.field || item.path || item.name || '_global';
                const message = item.message || item.defaultMessage || String(item);
                result[field] = result[field] ? [].concat(result[field], message) : message;
                return result;
            }, {});
        }
        if (typeof errors === 'object') {
            return Object.keys(errors).reduce((result, key) => {
                const value = errors[key];
                result[key] = Array.isArray(value) ? value.slice() : value;
                return result;
            }, {});
        }
        return { _global: String(errors) };
    }

    function extractFieldErrors(payload) {
        if (!payload || typeof payload !== 'object') return {};
        return normalizeFieldErrors(payload.fieldErrors || payload.errors || payload.violations);
    }

    function extractErrorMessage(payload, status) {
        if (typeof payload === 'string' && payload.trim()) return payload.trim();
        if (payload && typeof payload === 'object') {
            if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
            if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
            const fields = extractFieldErrors(payload);
            const first = Object.values(fields)[0];
            if (first) return Array.isArray(first) ? first[0] : String(first);
        }
        return `HTTP ${status}`;
    }

    async function readPayload(response) {
        const contentType = response.headers && response.headers.get
            ? response.headers.get('content-type') || ''
            : '';
        if (response.status === 204) return null;
        const text = typeof response.text === 'function'
            ? await response.text()
            : JSON.stringify(await response.json());
        if (!text) return null;
        if (contentType.toLowerCase().includes('json')) {
            try {
                return JSON.parse(text);
            } catch (_) {
                return text;
            }
        }
        return text;
    }

    async function request(url, options = {}) {
        const timeoutMs = Number.isFinite(Number(options.timeout))
            ? Math.max(0, Number(options.timeout))
            : DEFAULT_TIMEOUT_MS;
        const controller = new AbortController();
        const externalSignal = options.signal;
        let timedOut = false;
        let removeAbortListener = null;
        const timeout = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, timeoutMs);

        const headers = new Headers(options.headers || {});
        const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
        if (options.body && !headers.has('Content-Type') && !isFormData) {
            headers.set('Content-Type', 'application/json');
        }
        if (options.accept) headers.set('Accept', options.accept);

        if (externalSignal) {
            const abort = () => controller.abort();
            if (externalSignal.aborted) controller.abort();
            else {
                externalSignal.addEventListener('abort', abort, { once: true });
                removeAbortListener = () => externalSignal.removeEventListener('abort', abort);
            }
        }

        const fetchOptions = { ...options, headers, signal: controller.signal };
        delete fetchOptions.timeout;
        delete fetchOptions.accept;

        try {
            const response = await fetch(url, fetchOptions);
            const payload = await readPayload(response);
            if (!response.ok) {
                const unauthorized = response.status === 401;
                throw new ApiError(extractErrorMessage(payload, response.status), {
                    status: response.status,
                    code: unauthorized ? 'UNAUTHORIZED' : (payload && payload.code) || `HTTP_${response.status}`,
                    unauthorized,
                    isUnauthorized: unauthorized,
                    payload,
                    fieldErrors: extractFieldErrors(payload)
                });
            }
            return payload;
        } catch (error) {
            if (error instanceof ApiError) throw error;
            if (timedOut || (error && error.name === 'AbortError' && !externalSignal?.aborted)) {
                throw new ApiError(t('İstek zaman aşımına uğradı ({ms} ms).', { ms: timeoutMs }), {
                    code: 'TIMEOUT',
                    isTimeout: true,
                    timeout: timeoutMs,
                    status: 408,
                    cause: error
                });
            }
            if (error && error.name === 'AbortError') {
                throw new ApiError(t('İstek iptal edildi.'), {
                    code: 'ABORTED',
                    isAborted: true,
                    status: 0,
                    cause: error
                });
            }
            if (error instanceof TypeError) {
                throw new ApiError(t('Ağa bağlanılamadı.'), { code: 'NETWORK_ERROR', status: 0, cause: error });
            }
            throw error;
        } finally {
            clearTimeout(timeout);
            if (removeAbortListener) removeAbortListener();
        }
    }

    const api = {
        DEFAULT_TIMEOUT_MS,
        ApiError,
        request,
        normalizeFieldErrors,
        extractFieldErrors,
        extractErrorMessage,
        // year verilirse o yılın envanteri ve önceki yıla göre değişimler (timeline) döner
        getCountries: year => request(year == null ? '/api/countries' : `/api/countries?year=${encodeURIComponent(year)}`),
        getCountryArmsDeals: (country, year) => request(`/api/arms-deals/summary?country=${encodeURIComponent(country)}&year=${encodeURIComponent(year)}`),
        getWeapons: () => request('/api/weapons'),
        verifyAdmin: key => request('/api/countries/admin/verify', {
            method: 'POST',
            headers: { 'X-Admin-Key': key }
        }),
        saveCountry: (country, key, id = null) => request(id ? `/api/countries/${encodeURIComponent(id)}` : '/api/countries', {
            method: id ? 'PUT' : 'POST',
            headers: { 'X-Admin-Key': key },
            body: JSON.stringify(country)
        }),
        deleteCountry: (id, key) => request(`/api/countries/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Key': key }
        }),
        saveWeapon: (weapon, key) => request('/api/weapons', {
            method: 'POST',
            headers: { 'X-Admin-Key': key },
            body: JSON.stringify(weapon)
        }),
        deleteWeapon: (modelName, key) => request(`/api/weapons?modelName=${encodeURIComponent(modelName)}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Key': key }
        }),
        uploadModel: (file, key) => {
            const form = new FormData();
            form.append('file', file);
            return request('/api/weapons/upload-model', {
                method: 'POST',
                headers: { 'X-Admin-Key': key },
                body: form
            });
        },
        getAudit: (key, limit = 50) => request(`/api/admin/audit?limit=${encodeURIComponent(limit)}`, {
            headers: { 'X-Admin-Key': key }
        })
    };

    root.WwApi = Object.freeze(api);
})();
