/* W&W admin application. The API contract is intentionally kept in api-client.js. */
(() => {
    'use strict';

    const FORCE_SCHEMA = {
        landForces: { label: 'Kara Kuvvetleri', icon: 'fa-shield-halved', categories: [
            { key: 'mainBattleTanks', title: 'Ana Muharebe Tankları (MBT)' },
            { key: 'armoredVehicles', title: 'Zırhlı Muharebe & Taşıyıcılar' },
            { key: 'selfPropelledArtillery', title: 'Kundağı Motorlu Obüsler' },
            { key: 'rocketArtillery', title: 'Çok Namlulu Roketatar / ÇNRA' }
        ] },
        airForces: { label: 'Hava Kuvvetleri', icon: 'fa-jet-fighter', categories: [
            { key: 'fighterAircraft', title: 'Av / Muharebe Uçakları' },
            { key: 'attackHelicopters', title: 'Taarruz Helikopterleri' },
            { key: 'ucavAndDrones', title: 'SİHA Filosu' },
            { key: 'transportAndTanker', title: 'Nakliye & Tanker Uçaklar' }
        ] },
        navalForces: { label: 'Deniz Kuvvetleri', icon: 'fa-ship', categories: [
            { key: 'aircraftCarriers', title: 'Uçak & Amfibi Hücum Gemileri (LHD)' },
            { key: 'submarines', title: 'Denizaltılar' },
            { key: 'destroyersAndFrigates', title: 'Muhrip & Fırkateynler' },
            { key: 'corvettesAndPatrol', title: 'Korvet, Hücumbot & Devriye' }
        ] },
        airDefense: { label: 'Hava Savunma', icon: 'fa-satellite-dish', categories: [
            { key: 'strategicLongRange', title: 'Stratejik Uzun Menzilli SAM' },
            { key: 'mediumShortRange', title: 'Orta & Alçak İrtifa Sistemleri' },
            { key: 'pointDefenseAndGun', title: 'Nokta Savunma & Uçaksavar Top' }
        ] }
    };
    window.FORCE_SCHEMA = FORCE_SCHEMA;

    const titles = { overview: 'Genel bakış', countries: 'Ülkeler & envanter', catalog: 'Platform kataloğu', intel: 'Haber & çatışma merkezi', audit: 'Denetim kayıtları', system: 'Sistem' };
    const state = {
        adminKey: sessionStorage.getItem('waw_admin_key') || '', countries: [], weaponSpecs: [], weaponSpecsMap: {},
        currentCountry: null, isNewRecord: false, activeForceTab: 'landForces', section: 'overview', dirty: false,
        countrySearch: '', countryPage: 1, countryPageSize: 12, catalogSearch: '', catalogFilter: 'all', catalogPage: 1,
        categorySearch: {}, catalogPageSize: 10, loading: {}, errors: {}, optional: {}, lastFocus: null, modal: null, confirmAction: null,
        quickUpload: null
    };

    const $ = id => document.getElementById(id);
    const text = value => String(value ?? '');
    const sharedDataUtils = window.DataUtils || window.dataUtils || {};
    const fallbackEscapeHtml = value => text(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const escapeHtml = value => typeof sharedDataUtils.escapeHtml === 'function' ? sharedDataUtils.escapeHtml(value) : fallbackEscapeHtml(value);
    const encode = value => encodeURIComponent(text(value));
    const normalizeSearchKey = value => typeof sharedDataUtils.normalizeSearchKey === 'function' ? sharedDataUtils.normalizeSearchKey(value) : text(value).toLocaleLowerCase('tr-TR').replace(/[^a-z0-9ğüşıöç]/gi, '');
    const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
    const clone = value => JSON.parse(JSON.stringify(value));
    const formatNumber = value => typeof sharedDataUtils.formatNumber === 'function' ? sharedDataUtils.formatNumber(value) : number(value).toLocaleString('tr-TR');

    function createEmptyCountry() {
        const country = { id: '', rank: state.countries.length + 1, name: '', flagCode: 'tr', activePersonnel: 0 };
        Object.keys(FORCE_SCHEMA).forEach(force => {
            country[force] = {};
            FORCE_SCHEMA[force].categories.forEach(category => { country[force][category.key] = {}; });
        });
        return country;
    }

    function normalizeCountryObject(raw) {
        const merged = { ...createEmptyCountry(), ...clone(raw || {}) };
        Object.keys(FORCE_SCHEMA).forEach(force => {
            merged[force] = { ...(merged[force] || {}) };
            FORCE_SCHEMA[force].categories.forEach(category => {
                merged[force][category.key] = { ...(merged[force][category.key] || {}) };
            });
        });
        return merged;
    }

    function getApi() {
        if (window.WwApi) return window.WwApi;
        // Fallback keeps the panel usable while a shared api-client is being deployed.
        const request = async (url, options = {}) => {
            const headers = new Headers(options.headers || {});
            if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
            const response = await fetch(url, { ...options, headers });
            const type = response.headers.get('content-type') || '';
            const payload = type.includes('json') ? await response.json() : await response.text();
            if (!response.ok) { const error = new Error(payload?.message || payload?.error || `HTTP ${response.status}`); error.status = response.status; error.payload = payload; throw error; }
            return payload;
        };
        return {
            request,
            getCountries: () => request('/api/countries'),
            getWeapons: () => request('/api/weapons'),
            verifyAdmin: key => request('/api/countries/admin/verify', { method: 'POST', headers: { 'X-Admin-Key': key } }),
            saveCountry: (country, key, id = null) => request(id ? `/api/countries/${encodeURIComponent(id)}` : '/api/countries', { method: id ? 'PUT' : 'POST', headers: { 'X-Admin-Key': key }, body: JSON.stringify(country) }),
            deleteCountry: (id, key) => request(`/api/countries/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'X-Admin-Key': key } }),
            saveWeapon: (weapon, key) => request('/api/weapons', { method: 'POST', headers: { 'X-Admin-Key': key }, body: JSON.stringify(weapon) }),
            deleteWeapon: (name, key) => request(`/api/weapons?modelName=${encodeURIComponent(name)}`, { method: 'DELETE', headers: { 'X-Admin-Key': key } }),
            uploadModel: (file, key) => { const form = new FormData(); form.append('file', file); return request('/api/weapons/upload-model', { method: 'POST', headers: { 'X-Admin-Key': key }, body: form }); },
            getAudit: (key, limit = 50) => request(`/api/admin/audit?limit=${encodeURIComponent(limit)}`, { headers: { 'X-Admin-Key': key } })
        };
    }

    function isUnauthorized(error) { return error && Number(error.status) === 401; }
    function errorMessage(error) { return error?.payload?.message || error?.payload?.error || error?.message || 'Beklenmeyen bir hata oluştu.'; }

    function showToast(message, type = 'success') {
        const toast = $('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.className = `toast ${type === 'error' ? 'error' : 'success'}`;
        toast.hidden = false;
        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => { toast.hidden = true; }, 4200);
    }

    function setGlobalError(message) {
        const alert = $('globalAlert');
        if (!alert) return;
        alert.innerHTML = `<i class="fa-solid fa-circle-exclamation mr-2"></i>${escapeHtml(message)}`;
        alert.classList.remove('hidden');
    }

    function clearGlobalError() { $('globalAlert')?.classList.add('hidden'); }

    function setBusy(element, busy) {
        if (!element) return;
        if (busy) {
            element.dataset.wasDisabled = element.disabled ? '1' : '0';
            element.disabled = true;
            element.setAttribute('aria-busy', 'true');
            element.dataset.originalHtml = element.innerHTML;
            element.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> İşleniyor...';
        } else {
            element.disabled = element.dataset.wasDisabled === '1';
            element.removeAttribute('aria-busy');
            if (element.dataset.originalHtml) element.innerHTML = element.dataset.originalHtml;
        }
    }

    async function busy(element, task) {
        setBusy(element, true);
        try { return await task(); } finally { setBusy(element, false); }
    }

    function setLoading(key, value) { state.loading[key] = value; }
    function sectionState(key, retryAction) {
        if (state.loading[key]) return '<div class="panel p-5"><div class="skeleton"></div></div>';
        if (state.errors[key]) return `<div class="panel p-8 text-center"><i class="fa-solid fa-triangle-exclamation text-rose-400 text-2xl"></i><p class="text-sm text-slate-300 mt-3">${escapeHtml(state.errors[key])}</p><button type="button" class="btn btn-muted mt-4" data-action="${retryAction}"><i class="fa-solid fa-rotate-right"></i> Tekrar dene</button></div>`;
        return '';
    }

    function handleUnauthorized() {
        markDirty(false);
        state.adminKey = '';
        sessionStorage.removeItem('waw_admin_key');
        $('appShell').hidden = true;
        $('authOverlay').hidden = false;
        $('adminKeyInput').value = '';
        $('authError').textContent = 'Oturum süresi doldu. Yeniden giriş yapın.';
        $('authError').classList.remove('hidden');
        showToast('Yetkiniz sona erdi, lütfen yeniden giriş yapın.', 'error');
    }

    async function verifyKey(key) {
        if (!key) return false;
        try { await getApi().verifyAdmin(key); return true; } catch (error) { if (isUnauthorized(error)) return false; return false; }
    }

    function showFieldErrors(containerId, errors) {
        const container = $(containerId);
        document.querySelectorAll('[aria-invalid="true"]').forEach(input => { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); });
        if (!container) return;
        const entries = Object.entries(errors || {});
        if (!entries.length) { container.classList.add('hidden'); container.textContent = ''; return; }
        container.innerHTML = `<strong class="block mb-1">Alanları kontrol edin</strong>${entries.map(([key, value]) => `<div><b>${escapeHtml(key)}:</b> ${escapeHtml(value)}</div>`).join('')}`;
        container.classList.remove('hidden');
        entries.forEach(([key]) => { const input = document.querySelector(`[name="${CSS.escape(key)}"]`) || document.getElementById(key); if (input) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', containerId); } });
    }

    function parseFieldErrors(error) {
        const payload = error?.payload;
        const source = payload?.fieldErrors || payload?.errors || (payload?.violations && payload.violations.reduce((all, violation) => ({ ...all, [violation.field || violation.path]: violation.message }), {}));
        if (source && typeof source === 'object') return source;
        return {};
    }

    function markDirty(value = true) {
        state.dirty = value;
        $('dirtyBadge').hidden = !value;
        $('sessionStatus').textContent = value ? 'Kaydedilmemiş değişiklik var' : 'Oturum güvenli';
    }

    function discardCurrentEdits() {
        if (state.isNewRecord) { state.currentCountry = null; state.isNewRecord = false; }
        else if (state.currentCountry?.id) {
            const original = state.countries.find(country => country.id === state.currentCountry.id);
            if (original) state.currentCountry = normalizeCountryObject(original);
        }
        markDirty(false);
    }

    function guardDirty(action) {
        if (!state.dirty) { action(); return true; }
        openConfirm('Kaydedilmemiş değişiklikleriniz var. Devam ederseniz bu değişiklikler kaybolacak.', () => { discardCurrentEdits(); action(); }, 'Değişiklikleri at');
        return false;
    }

    function openConfirm(message, action, title = 'Onay gerekli') {
        state.confirmAction = action;
        state.lastFocus = document.activeElement;
        state.confirmPreviousModal = state.modal;
        if (state.confirmPreviousModal) $(state.confirmPreviousModal).hidden = true;
        state.modal = 'confirmModal';
        $('confirmTitle').textContent = title;
        $('confirmMessage').textContent = message;
        $('confirmModal').hidden = false;
        $('confirmAccept').focus();
    }

    function closeModal() {
        const modal = state.modal ? $(state.modal) : ($('confirmModal').hidden ? null : $('confirmModal'));
        if (modal) modal.hidden = true;
        if (state.modal === 'confirmModal' && state.confirmPreviousModal) {
            $(state.confirmPreviousModal).hidden = false;
            state.modal = state.confirmPreviousModal;
        } else {
            state.modal = null;
        }
        state.confirmPreviousModal = null;
        state.confirmAction = null;
        if (state.lastFocus?.focus) state.lastFocus.focus();
    }

    function navigate(section, force = false) {
        const go = () => {
            state.section = section;
            document.querySelectorAll('[data-page-section]').forEach(el => { el.hidden = el.dataset.pageSection !== section; });
            document.querySelectorAll('[data-action="navigate"]').forEach(el => el.classList.toggle('active', el.dataset.section === section));
            $('pageTitle').textContent = titles[section] || section;
            if (section === 'overview') renderOverview();
            if (section === 'countries') renderCountriesSection();
            if (section === 'catalog') renderCatalog();
            if (section === 'intel') window.WwAdminIntel?.open();
            if (section === 'audit') loadAudit();
            if (section === 'system') loadSystem();
        };
        if (force) go(); else guardDirty(go);
    }

    async function loadInitialData() {
        clearGlobalError();
        setLoading('countries', true); setLoading('weapons', true);
        renderOverview(); renderCountriesSection(); renderCatalog();
        try {
            const countries = await getApi().getCountries();
            state.countries = Array.isArray(countries) ? countries : [];
            state.errors.countries = null;
        } catch (error) {
            if (isUnauthorized(error)) { handleUnauthorized(); return; }
            state.errors.countries = errorMessage(error); setGlobalError(state.errors.countries);
        } finally { setLoading('countries', false); }
        try { await loadWeaponSpecs(); } catch (error) { if (isUnauthorized(error)) { handleUnauthorized(); return; } state.errors.weapons = errorMessage(error); } finally { setLoading('weapons', false); }
        renderOverview(); renderCountriesSection(); renderCatalog();
        if (state.countries.length && !state.currentCountry) {
            const preferred = state.countries.find(country => country.id === 'turkey') || state.countries[0];
            state.currentCountry = normalizeCountryObject(preferred);
        }
        $('sessionStatus').textContent = `${state.countries.length} ülke · oturum güvenli`;
    }

    async function loadWeaponSpecs() {
        const list = await getApi().getWeapons();
        state.weaponSpecs = Array.isArray(list) ? list.filter(item => item && item.modelName) : [];
        state.weaponSpecsMap = {};
        state.weaponSpecs.forEach(item => { state.weaponSpecsMap[normalizeSearchKey(item.modelName)] = item; });
        state.errors.weapons = null;
        return state.weaponSpecs;
    }

    function selectCountry(id, skipGuard = false) {
        const go = () => {
            const found = state.countries.find(country => country.id === id);
            if (!found) return;
            state.currentCountry = normalizeCountryObject(found); state.isNewRecord = false; state.activeForceTab = 'landForces'; markDirty(false); renderCountriesSection();
        };
        if (skipGuard) go(); else guardDirty(go);
    }

    function startNewCountry(skipGuard = false) {
        const go = () => { state.currentCountry = createEmptyCountry(); state.isNewRecord = true; state.activeForceTab = 'landForces'; markDirty(false); renderCountriesSection(); };
        if (skipGuard) go(); else guardDirty(go);
    }

    function filteredCountries() {
        const term = normalizeSearchKey(state.countrySearch);
        return state.countries.filter(country => !term || normalizeSearchKey(country.name).includes(term) || normalizeSearchKey(country.id).includes(term));
    }

    function pagination(total, page, pageSize, key) {
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const safePage = Math.min(Math.max(1, page), pages);
        return `<div class="flex items-center justify-between gap-3 mt-3 text-[10px] text-slate-500"><span>${total ? `${((safePage - 1) * pageSize) + 1}–${Math.min(total, safePage * pageSize)} / ${total}` : '0 kayıt'}</span><div class="flex gap-1"><button type="button" class="btn btn-muted px-2 py-1" data-action="page" data-page-key="${key}" data-page="${safePage - 1}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Önceki sayfa"><i class="fa-solid fa-chevron-left"></i></button><span class="px-2 py-1">${safePage} / ${pages}</span><button type="button" class="btn btn-muted px-2 py-1" data-action="page" data-page-key="${key}" data-page="${safePage + 1}" ${safePage >= pages ? 'disabled' : ''} aria-label="Sonraki sayfa"><i class="fa-solid fa-chevron-right"></i></button></div></div>`;
    }

    function renderOverview() {
        const section = $('section-overview');
        if (!section || state.section !== 'overview') return;
        if (state.loading.countries || state.loading.weapons) { section.innerHTML = '<div class="stat-grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>'; return; }
        if (state.errors.countries && !state.countries.length) { section.innerHTML = sectionState('countries', 'retry-all'); return; }
        const personnel = state.countries.reduce((sum, country) => sum + number(country.activePersonnel), 0);
        const inventory = state.countries.reduce((sum, country) => Object.keys(FORCE_SCHEMA).reduce((all, force) => all + FORCE_SCHEMA[force].categories.reduce((subtotal, cat) => subtotal + Object.values(country[force]?.[cat.key] || {}).length, 0), sum), 0);
        const equipped = state.countries.reduce((sum, country) => Object.keys(FORCE_SCHEMA).reduce((all, force) => all + FORCE_SCHEMA[force].categories.reduce((subtotal, cat) => subtotal + Object.values(country[force]?.[cat.key] || {}).reduce((n, value) => n + number(value), 0), all), sum), 0);
        section.innerHTML = `<div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5"><div><div class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">OPERASYONEL ÖZET</div><h2 class="text-2xl font-black mt-1">Kontrol paneline hoş geldiniz</h2><p class="text-xs text-slate-400 mt-2">Ülke verilerini, platform kartlarını ve 3D modeli tek merkezden yönetin.</p></div><div class="flex gap-2"><button class="btn btn-primary" type="button" data-action="new-country"><i class="fa-solid fa-plus"></i> Yeni ülke</button><button class="btn btn-muted" type="button" data-action="navigate" data-section="catalog"><i class="fa-solid fa-cubes"></i> Kataloğu aç</button></div></div><div class="stat-grid mb-5"><div class="panel stat-card"><span class="stat-label"><i class="fa-solid fa-globe text-sky-400 mr-1"></i> Kayıtlı ülke</span><strong class="stat-value">${formatNumber(state.countries.length)}</strong></div><div class="panel stat-card"><span class="stat-label"><i class="fa-solid fa-users text-emerald-400 mr-1"></i> Aktif personel</span><strong class="stat-value">${formatNumber(personnel)}</strong></div><div class="panel stat-card"><span class="stat-label"><i class="fa-solid fa-truck-fast text-orange-400 mr-1"></i> Platform satırı</span><strong class="stat-value">${formatNumber(inventory)}</strong></div><div class="panel stat-card"><span class="stat-label"><i class="fa-solid fa-cubes text-violet-400 mr-1"></i> Envanter adedi</span><strong class="stat-value">${formatNumber(equipped)}</strong></div></div><div class="grid grid-cols-1 xl:grid-cols-2 gap-5"><div class="panel"><div class="panel-header"><div><h3 class="font-black text-sm">Son ülke kayıtları</h3><p class="text-[10px] text-slate-500 mt-1">Düzenlemeye başlamak için bir ülke seçin.</p></div><button class="btn btn-muted" type="button" data-action="navigate" data-section="countries">Tümünü gör</button></div><div class="p-3">${state.countries.slice(0, 6).map(country => `<button class="country-item" type="button" data-action="select-country" data-id="${escapeHtml(country.id)}"><span class="flex items-center gap-3"><img src="https://flagcdn.com/w40/${escapeHtml(country.flagCode || 'un')}.png" class="w-6 h-4 rounded object-cover" alt=""><span class="font-bold">${escapeHtml(country.name)}</span></span><span class="badge">#${escapeHtml(country.rank)}</span></button>`).join('') || '<div class="p-6 text-center text-xs text-slate-500">Henüz ülke kaydı yok.</div>'}</div></div><div class="panel"><div class="panel-header"><div><h3 class="font-black text-sm">Platform kataloğu durumu</h3><p class="text-[10px] text-slate-500 mt-1">Teknik kartların ve 3D hazır modellerin görünümü.</p></div><span class="badge badge-accent">${state.weaponSpecs.filter(item => item.model3dUrl).length} 3D hazır</span></div><div class="p-5 grid grid-cols-2 gap-3"><div class="rounded-xl border border-slate-800 bg-slate-950/40 p-4"><div class="text-[10px] text-slate-500 uppercase tracking-widest">Toplam kart</div><div class="text-2xl font-black mt-2">${formatNumber(state.weaponSpecs.length)}</div></div><div class="rounded-xl border border-slate-800 bg-slate-950/40 p-4"><div class="text-[10px] text-slate-500 uppercase tracking-widest">3D olmayan</div><div class="text-2xl font-black mt-2">${formatNumber(state.weaponSpecs.filter(item => !item.model3dUrl).length)}</div></div></div></div></div>`;
    }

    function renderCountriesSection() {
        const section = $('section-countries');
        if (!section || state.section !== 'countries') return;
        const error = sectionState('countries', 'retry-countries');
        if (error) { section.innerHTML = error; return; }
        const list = filteredCountries();
        const pages = Math.max(1, Math.ceil(list.length / state.countryPageSize)); state.countryPage = Math.min(state.countryPage, pages);
        const visible = list.slice((state.countryPage - 1) * state.countryPageSize, state.countryPage * state.countryPageSize);
        section.innerHTML = `<div class="country-layout"><aside class="panel"><div class="panel-header"><div><h2 class="font-black text-sm">Ülkeler</h2><p class="text-[10px] text-slate-500 mt-1">${state.countries.length} kayıt</p></div><button type="button" class="btn btn-primary px-2" data-action="new-country" aria-label="Yeni ülke"><i class="fa-solid fa-plus"></i></button></div><div class="p-3"><label class="relative block"><i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-500 text-xs"></i><input id="adminSearch" class="field pl-8" value="${escapeHtml(state.countrySearch)}" placeholder="Ülke veya ID ara..." aria-label="Ülke ara"></label></div><div class="country-list">${visible.map(country => `<button class="country-item ${state.currentCountry && !state.isNewRecord && state.currentCountry.id === country.id ? 'active' : ''}" type="button" data-action="select-country" data-id="${escapeHtml(country.id)}"><span class="flex items-center gap-2 min-w-0"><span class="text-[10px] font-mono text-amber-400 w-5">#${escapeHtml(country.rank)}</span><img src="https://flagcdn.com/w40/${escapeHtml(country.flagCode || 'un')}.png" class="w-5 h-3.5 rounded object-cover" alt=""><span class="truncate font-bold text-xs">${escapeHtml(country.name)}</span></span><i class="fa-solid fa-chevron-right text-[9px] text-slate-600"></i></button>`).join('') || '<div class="p-8 text-center text-xs text-slate-500"><i class="fa-solid fa-inbox text-2xl mb-2"></i><br>Aramanızla eşleşen ülke yok.</div>'}${pagination(list.length, state.countryPage, state.countryPageSize, 'country')}</div></aside><div id="countryEditor" class="editor-stack">${renderCountryEditor()}</div></div>`;
    }

    function fieldErrorMessage(field) { return ''; }

    function renderCountryEditor() {
        if (!state.currentCountry) return '<div class="panel p-12 text-center"><i class="fa-solid fa-hand-pointer text-amber-400 text-2xl"></i><h2 class="font-black mt-3">Bir ülke seçin</h2><p class="text-xs text-slate-500 mt-2">Soldaki listeden ülke seçin veya yeni bir kayıt oluşturun.</p><button class="btn btn-primary mt-5" type="button" data-action="new-country"><i class="fa-solid fa-plus"></i> Yeni ülke</button></div>';
        const country = state.currentCountry;
        const forceTabs = Object.entries(FORCE_SCHEMA).map(([key, config]) => `<button type="button" class="force-tab ${state.activeForceTab === key ? 'active' : ''}" data-action="force-tab" data-force="${key}"><i class="fa-solid ${config.icon} mr-1"></i>${config.label}</button>`).join('');
        const categories = FORCE_SCHEMA[state.activeForceTab].categories.map(category => renderInventoryCategory(state.activeForceTab, category)).join('');
        return `<div class="panel p-5"><div class="flex flex-col xl:flex-row xl:items-start justify-between gap-4 pb-5 border-b border-slate-800"><div class="flex items-center gap-3"><img src="https://flagcdn.com/w80/${escapeHtml(country.flagCode || 'un')}.png" class="w-14 h-10 rounded-lg border border-slate-700 object-cover" alt=""><div><span class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">${state.isNewRecord ? 'YENİ ÜLKE KAYDI' : 'ÜLKE KİMLİĞİ'}</span><h2 class="font-black text-2xl mt-1">${escapeHtml(country.name || 'Yeni ülke')}</h2><span class="text-[10px] text-slate-500 font-mono">${escapeHtml(country.id || 'id bekleniyor')}</span></div></div><div class="flex gap-2 flex-wrap"><button class="btn btn-danger" type="button" data-action="delete-country" ${state.isNewRecord ? 'disabled' : ''}><i class="fa-solid fa-trash"></i> Ülkeyi sil</button><button class="btn btn-primary" type="button" data-action="save-country" data-async="save-country"><i class="fa-solid fa-floppy-disk"></i> Değişiklikleri kaydet</button></div></div><div id="countryFieldErrors" class="hidden mt-4 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3" role="alert"></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-5"><label class="text-[10px] uppercase tracking-wider font-bold text-slate-400">Ülke ID *<input class="field mt-1 font-mono" name="id" data-basic-field="id" value="${escapeHtml(country.id)}" ${!state.isNewRecord ? 'disabled' : ''} placeholder="turkey"></label><label class="text-[10px] uppercase tracking-wider font-bold text-slate-400 lg:col-span-2">Ülke adı *<input class="field mt-1" name="name" data-basic-field="name" value="${escapeHtml(country.name)}" placeholder="Türkiye"></label><label class="text-[10px] uppercase tracking-wider font-bold text-slate-400">Global sıralama<input class="field mt-1 font-mono" name="rank" type="number" min="1" data-basic-field="rank" value="${number(country.rank)}"></label><label class="text-[10px] uppercase tracking-wider font-bold text-slate-400">Bayrak ISO-2<input class="field mt-1 font-mono" name="flagCode" maxlength="2" data-basic-field="flagCode" value="${escapeHtml(country.flagCode)}" placeholder="tr"></label><label class="text-[10px] uppercase tracking-wider font-bold text-slate-400 sm:col-span-2 lg:col-span-5">Aktif askeri personel<input class="field mt-1 font-mono font-bold text-amber-300" type="number" min="0" name="activePersonnel" data-basic-field="activePersonnel" value="${number(country.activePersonnel)}"></label></div></div><div class="force-tabs">${forceTabs}</div><div class="inventory-grid">${categories}</div>`;
    }

    function renderInventoryCategory(force, category) {
        const inventory = state.currentCountry?.[force]?.[category.key] || {};
        const entries = Object.entries(inventory);
        const rows = entries.length ? entries.map(([model, count], index) => { const spec = state.weaponSpecsMap[normalizeSearchKey(model)]; return `<div class="inventory-row"><input class="field" type="text" value="${escapeHtml(model)}" data-inventory-edit="name" data-force="${force}" data-category="${category.key}" data-index="${index}" aria-label="Platform adı"><input class="field text-right font-mono text-amber-300" type="number" min="0" value="${number(count)}" data-inventory-edit="count" data-force="${force}" data-category="${category.key}" data-model="${encode(model)}" aria-label="Adet"><button class="btn ${spec?.model3dUrl ? 'btn-success' : 'btn-muted'} px-2" type="button" data-action="open-weapon" data-model="${encode(model)}" title="Teknik kartı düzenle" aria-label="${escapeHtml(model)} teknik kartı"><i class="fa-solid fa-cube"></i></button><button class="btn btn-danger px-2" type="button" data-action="remove-equipment" data-force="${force}" data-category="${category.key}" data-model="${encode(model)}" aria-label="${escapeHtml(model)} sil"><i class="fa-solid fa-trash-can"></i></button></div>`; }).join('') : '<div class="text-xs text-slate-500 italic py-2">Bu kategoride kayıtlı platform yok.</div>';
        const categoryTerm = normalizeSearchKey(state.categorySearch[category.key] || '');
        const options = state.weaponSpecs.slice().filter(item => !categoryTerm || normalizeSearchKey(item.modelName).includes(categoryTerm)).sort((a, b) => text(a.modelName).localeCompare(text(b.modelName), 'tr')).slice(0, 100).map(item => `<option value="${escapeHtml(item.modelName)}">${escapeHtml(item.modelName)}${item.model3dUrl ? ' · 3D' : ''}</option>`).join('');
        return `<article class="panel inventory-card"><div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-3"><h3 class="font-black text-xs">${escapeHtml(category.title)}</h3><span class="badge">${formatNumber(Object.values(inventory).reduce((sum, value) => sum + number(value), 0))}</span></div><div>${rows}</div><div class="mt-4 pt-3 border-t border-slate-800 space-y-2"><div class="grid grid-cols-12 gap-2"><input class="field col-span-5" data-catalog-search="${category.key}" placeholder="Katalogda ara..." aria-label="Katalogda ara"><select class="field col-span-7" data-catalog-select="${category.key}" aria-label="Katalogdan platform seç"><option value="">Hazır platform seç</option>${options}</select></div><div class="grid grid-cols-12 gap-2"><input class="field col-span-6" id="new_name_${category.key}" placeholder="Yeni model / sistem adı" aria-label="Yeni platform adı"><input class="field col-span-3 font-mono" id="new_count_${category.key}" type="number" min="0" placeholder="Adet" aria-label="Yeni platform adedi"><button class="btn btn-success col-span-3" type="button" data-action="add-equipment" data-force="${force}" data-category="${category.key}"><i class="fa-solid fa-plus"></i> Ekle</button></div><div class="grid grid-cols-12 gap-2"><input class="field col-span-8 font-mono" id="new_model_${category.key}" placeholder="(Opsiyonel) 3D model URL" aria-label="3D model URL"><label class="btn btn-muted col-span-4 cursor-pointer"><i class="fa-solid fa-upload"></i> .GLB seç<input type="file" accept=".glb,.gltf" class="hidden" data-action="quick-upload" data-category="${category.key}"></label></div></div></article>`;
    }

    function filteredSpecs() {
        const term = normalizeSearchKey(state.catalogSearch);
        return state.weaponSpecs.filter(spec => {
            const matchesTerm = !term || [spec.modelName, spec.category, spec.origin].some(value => normalizeSearchKey(value).includes(term));
            const matchesFilter = state.catalogFilter === 'all' || (state.catalogFilter === '3d' ? Boolean(spec.model3dUrl) : !spec.model3dUrl);
            return matchesTerm && matchesFilter;
        }).sort((a, b) => text(a.modelName).localeCompare(text(b.modelName), 'tr'));
    }

    function renderCatalog() {
        const section = $('section-catalog'); if (!section || state.section !== 'catalog') return;
        const error = sectionState('weapons', 'retry-weapons'); if (error) { section.innerHTML = error; return; }
        const filtered = filteredSpecs(); const pages = Math.max(1, Math.ceil(filtered.length / state.catalogPageSize)); state.catalogPage = Math.min(state.catalogPage, pages); const visible = filtered.slice((state.catalogPage - 1) * state.catalogPageSize, state.catalogPage * state.catalogPageSize);
        section.innerHTML = `<div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5"><div><div class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">PLATFORM İSTİHBARATI</div><h2 class="text-2xl font-black mt-1">Silah ve 3D model kataloğu</h2><p class="text-xs text-slate-400 mt-2">Teknik kartları düzenleyin, model dosyası yükleyin ve envantere bağlayın.</p></div><button class="btn btn-primary" type="button" data-action="new-weapon"><i class="fa-solid fa-plus"></i> Yeni platform</button></div><div class="panel"><div class="panel-header"><div class="flex flex-col sm:flex-row gap-2 w-full"><label class="relative flex-1"><i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-500 text-xs"></i><input class="field pl-8" id="catalogSearch" value="${escapeHtml(state.catalogSearch)}" placeholder="Model, kategori veya üretici ara..." aria-label="Katalog ara"></label><select id="catalogFilter" class="field sm:max-w-[180px]" aria-label="3D filtre"><option value="all" ${state.catalogFilter === 'all' ? 'selected' : ''}>Tüm kartlar</option><option value="3d" ${state.catalogFilter === '3d' ? 'selected' : ''}>3D modeli olan</option><option value="no3d" ${state.catalogFilter === 'no3d' ? 'selected' : ''}>3D modeli olmayan</option></select></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Model</th><th>Kategori</th><th>Menşe</th><th>3D durum</th><th class="text-right">İşlem</th></tr></thead><tbody>${visible.map(spec => `<tr><td class="font-bold text-slate-100">${escapeHtml(spec.modelName)}</td><td>${escapeHtml(spec.category || '—')}</td><td>${escapeHtml(spec.origin || '—')}</td><td>${spec.model3dUrl ? '<span class="badge" style="color:#86efac;border-color:#15803d"><i class="fa-solid fa-cube"></i> Hazır</span>' : '<span class="badge">Bekliyor</span>'}</td><td class="text-right"><button class="btn btn-muted" type="button" data-action="open-weapon" data-model="${encode(spec.modelName)}"><i class="fa-solid fa-pen"></i><span class="hidden sm:inline"> Düzenle</span></button></td></tr>`).join('') || '<tr><td colspan="5"><div class="p-10 text-center text-xs text-slate-500"><i class="fa-solid fa-inbox text-2xl mb-2"></i><br>Filtrelerle eşleşen platform yok.</div></td></tr>'}</tbody></table></div><div class="px-4 pb-4">${pagination(filtered.length, state.catalogPage, state.catalogPageSize, 'catalog')}</div></div>`;
    }

    async function loadAudit() {
        const section = $('section-audit'); if (!section || state.optional.audit?.loaded) { if (section && state.optional.audit?.loaded) renderOptional('audit'); return; }
        state.optional.audit = { loading: true }; section.innerHTML = '<div class="panel p-5"><div class="skeleton"></div></div>';
        try { const api = getApi(); const payload = typeof api.getAudit === 'function'
            ? await api.getAudit(state.adminKey, 50)
            : await api.request('/api/admin/audit?limit=50', { headers: { 'X-Admin-Key': state.adminKey } }); state.optional.audit = { loaded: true, supported: true, payload }; } catch (error) { if (isUnauthorized(error)) { handleUnauthorized(); return; } state.optional.audit = { loaded: true, supported: false, message: 'Denetim kayıtları şu anda alınamadı.' }; }
        renderOptional('audit');
    }

    async function loadSystem() {
        const section = $('section-system'); if (!section || state.optional.system?.loaded) { if (section && state.optional.system?.loaded) renderOptional('system'); return; }
        state.optional.system = { loading: true }; section.innerHTML = '<div class="panel p-5"><div class="skeleton"></div></div>';
        let payload = null;
        for (const endpoint of ['/actuator/health', '/api/system/health', '/api/health']) { try { payload = await getApi().request(endpoint, { headers: { 'X-Admin-Key': state.adminKey } }); break; } catch (error) { if (isUnauthorized(error)) { handleUnauthorized(); return; } } }
        state.optional.system = { loaded: true, supported: Boolean(payload), payload, message: payload ? '' : 'Sistem durum endpoint’i bu kurulumda sunulmuyor.' };
        renderOptional('system');
    }

    function renderOptional(type) {
        const section = $(`section-${type}`); const data = state.optional[type]; if (!section || !data) return;
        if (type === 'audit') {
            const rows = Array.isArray(data.payload) ? data.payload : (Array.isArray(data.payload?.items) ? data.payload.items : []);
            section.innerHTML = `<div class="mb-5"><div class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">GÖZETİM</div><h2 class="text-2xl font-black mt-1">Denetim kayıtları</h2><p class="text-xs text-slate-400 mt-2">Yönetici işlemlerinin izlenebilirlik görünümü.</p></div><div class="panel p-8 text-center">${data.supported ? (rows.length ? `<div class="table-wrap text-left"><table class="data-table"><thead><tr><th>Zaman</th><th>İşlem</th><th>Hedef</th><th>Durum</th><th>Request ID</th></tr></thead><tbody>${rows.map(row => `<tr><td>${escapeHtml(row.timestamp || row.createdAt || '—')}</td><td>${escapeHtml(row.action || row.event || '—')}</td><td>${escapeHtml(row.resourceId || row.target || row.entity || '—')}</td><td>${escapeHtml(row.outcome || row.status || '—')}</td><td class="font-mono text-[10px] text-slate-500">${escapeHtml(row.requestId || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<i class="fa-solid fa-clipboard-check text-emerald-400 text-2xl"></i><p class="text-sm mt-3">Henüz denetim kaydı yok.</p>') : `<i class="fa-solid fa-circle-info text-sky-400 text-2xl"></i><p class="text-sm text-slate-300 mt-3">${escapeHtml(data.message)}</p><p class="text-xs text-slate-500 mt-2">Mevcut API sözleşmesi değişmeden panel çalışmaya devam eder.</p>`}</div>`;
        } else {
            const payload = data.payload || {}; section.innerHTML = `<div class="mb-5"><div class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">ALTYAPI</div><h2 class="text-2xl font-black mt-1">Sistem</h2><p class="text-xs text-slate-400 mt-2">Bağlantı ve istemci çalışma durumu.</p></div><div class="grid grid-cols-1 md:grid-cols-3 gap-4"><div class="panel p-5"><div class="text-[10px] uppercase tracking-widest text-slate-500">API bağlantısı</div><div class="text-lg font-black text-emerald-300 mt-3"><i class="fa-solid fa-circle-check mr-1"></i> Yetkili</div></div><div class="panel p-5"><div class="text-[10px] uppercase tracking-widest text-slate-500">Veritabanı</div><div class="text-lg font-black mt-3">${escapeHtml(payload.database || payload.db || 'API üzerinden')}</div></div><div class="panel p-5"><div class="text-[10px] uppercase tracking-widest text-slate-500">İstemci</div><div class="text-lg font-black mt-3">Hazır</div></div></div>${data.supported ? `<pre class="panel mt-4 p-4 text-[11px] text-slate-400 overflow-auto">${escapeHtml(JSON.stringify(payload, null, 2))}</pre>` : `<div class="panel mt-4 p-8 text-center text-xs text-slate-500"><i class="fa-solid fa-circle-info text-sky-400 text-2xl"></i><p class="mt-3">${escapeHtml(data.message)}</p></div>`}`;
        }
    }

    function openWeaponModal(modelName = '') {
        state.lastFocus = document.activeElement; state.modal = 'weaponModal'; const existing = state.weaponSpecsMap[normalizeSearchKey(modelName)] || {};
        $('weaponModalTitle').textContent = modelName ? `${modelName} kartı` : 'Yeni platform'; $('weaponOriginalName').value = modelName;
        [['weaponModelName', modelName || ''], ['weaponModelUrl', existing.model3dUrl || ''], ['weaponCategory', existing.category || ''], ['weaponOrigin', existing.origin || ''], ['weaponSpeed', existing.speed || ''], ['weaponRange', existing.range || ''], ['weaponArmament', existing.armament || ''], ['weaponDescription', existing.description || '']].forEach(([id, value]) => { $(id).value = value; });
        $('deleteWeaponButton').hidden = !modelName; $('weaponFieldErrors').classList.add('hidden'); previewModel(existing.model3dUrl || ''); $('weaponModal').hidden = false; $('weaponModelName').focus();
    }

    function previewModel(url) { const viewer = $('weaponViewer'); const box = $('weaponPreview'); if (!url?.trim()) { viewer.removeAttribute('src'); box.classList.add('hidden'); return; } viewer.setAttribute('src', url.trim()); box.classList.remove('hidden'); }

    async function uploadModel(file) {
        const filename = text(file?.name).toLowerCase(); if (!filename.endsWith('.glb') && !filename.endsWith('.gltf')) throw new Error('Sadece .glb veya .gltf dosyaları yüklenebilir.');
        const result = await getApi().uploadModel(file, state.adminKey); return result.model3dUrl;
    }

    async function handleWeaponFile(input) {
        const file = input.files?.[0]; if (!file) return;
        try { const url = await busy(input.closest('label'), () => uploadModel(file)); $('weaponModelUrl').value = url || ''; previewModel(url); showToast('3D model yüklendi. Kartı kaydetmeyi unutmayın.'); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else showToast(errorMessage(error), 'error'); } finally { input.value = ''; }
    }

    async function saveWeapon(event, button) {
        event.preventDefault(); const modelName = $('weaponModelName').value.trim(); const original = $('weaponOriginalName').value.trim();
        const duplicate = state.weaponSpecs.find(item => normalizeSearchKey(item.modelName) === normalizeSearchKey(modelName) && normalizeSearchKey(item.modelName) !== normalizeSearchKey(original));
        if (!modelName) { showFieldErrors('weaponFieldErrors', { modelName: 'Model adı zorunludur.' }); $('weaponModelName').focus(); return; }
        if (duplicate) { showFieldErrors('weaponFieldErrors', { modelName: 'Bu model adı katalogda zaten mevcut.' }); $('weaponModelName').focus(); return; }
        const payload = { modelName, model3dUrl: $('weaponModelUrl').value.trim(), category: $('weaponCategory').value.trim(), origin: $('weaponOrigin').value.trim(), speed: $('weaponSpeed').value.trim(), range: $('weaponRange').value.trim(), armament: $('weaponArmament').value.trim(), description: $('weaponDescription').value.trim() };
        try { await busy(button, () => getApi().saveWeapon(payload, state.adminKey)); await loadWeaponSpecs(); closeModal(); renderCatalog(); renderOverview(); showToast(`"${modelName}" kartı kaydedildi.`); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else { showFieldErrors('weaponFieldErrors', parseFieldErrors(error)); showToast(errorMessage(error), 'error'); } }
    }

    function deleteWeapon() {
        const modelName = $('weaponOriginalName').value.trim(); if (!modelName) return;
        openConfirm(`"${modelName}" platform kartı kalıcı olarak silinsin mi?`, async () => { try { await getApi().deleteWeapon(modelName, state.adminKey); await loadWeaponSpecs(); closeModal(); renderCatalog(); renderOverview(); showToast('Platform kartı silindi.'); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else showToast(errorMessage(error), 'error'); } }, 'Platform kartını sil');
    }

    function updateBasicField(input) {
        if (!state.currentCountry) return; const field = input.dataset.basicField; let value = input.value;
        if (field === 'rank' || field === 'activePersonnel') value = Math.max(0, parseInt(value, 10) || 0); if (field === 'flagCode') value = value.toLowerCase().slice(0, 2); state.currentCountry[field] = value; markDirty(true);
    }

    function updateInventory(input) {
        const force = input.dataset.force; const category = input.dataset.category; const inventory = state.currentCountry?.[force]?.[category]; if (!inventory) return;
        if (input.dataset.inventoryEdit === 'count') { const model = decodeURIComponent(input.dataset.model); inventory[model] = Math.max(0, parseInt(input.value, 10) || 0); }
        else { const index = Number(input.dataset.index); const oldName = Object.keys(inventory)[index]; const newName = input.value.trim(); if (!newName || !oldName) { renderCountriesSection(); return; } const duplicate = Object.keys(inventory).some((name, i) => i !== index && normalizeSearchKey(name) === normalizeSearchKey(newName)); if (duplicate) { showToast('Bu platform aynı kategoride zaten mevcut.', 'error'); renderCountriesSection(); return; } const rebuilt = {}; Object.entries(inventory).forEach(([name, count], i) => { rebuilt[i === index ? newName : name] = count; }); state.currentCountry[force][category] = rebuilt; }
        markDirty(true); renderCountriesSection();
    }

    async function addEquipment(force, category, button) {
        const nameInput = $(`new_name_${category}`); const countInput = $(`new_count_${category}`); const modelInput = $(`new_model_${category}`); const name = nameInput?.value.trim(); const count = parseInt(countInput?.value, 10); const model3dUrl = modelInput?.value.trim() || '';
        if (!name) { showToast('Platform adı girin veya katalogdan seçin.', 'error'); nameInput?.focus(); return; } if (!Number.isFinite(count) || count < 0) { showToast('Geçerli bir adet girin.', 'error'); countInput?.focus(); return; }
        const inventory = state.currentCountry[force][category] || {}; if (Object.keys(inventory).some(existing => normalizeSearchKey(existing) === normalizeSearchKey(name))) { showToast('Bu model aynı kategoride zaten kayıtlı.', 'error'); nameInput.focus(); return; }
        await busy(button, async () => { if (model3dUrl) { const existing = state.weaponSpecsMap[normalizeSearchKey(name)] || {}; try { await getApi().saveWeapon({ modelName: name, model3dUrl, category: existing.category || '', origin: existing.origin || '', speed: existing.speed || '', range: existing.range || '', armament: existing.armament || '', description: existing.description || '' }, state.adminKey); await loadWeaponSpecs(); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else throw error; } } state.currentCountry[force][category][name] = count; markDirty(true); renderCountriesSection(); showToast(`"${name}" envantere eklendi.`); });
    }

    function applyCatalogSelection(category, value) { if (!value) return; const name = $(`new_name_${category}`); const model = $(`new_model_${category}`); if (name) name.value = value; const spec = state.weaponSpecsMap[normalizeSearchKey(value)]; if (model) model.value = spec?.model3dUrl || ''; }

    async function quickUpload(input) {
        const file = input.files?.[0]; if (!file) return; const category = input.dataset.category; try { const url = await busy(input.closest('label'), () => uploadModel(file)); const model = $(`new_model_${category}`); if (model) model.value = url || ''; showToast('3D model yüklendi.'); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else showToast(errorMessage(error), 'error'); } finally { input.value = ''; }
    }

    async function saveCountry(button) {
        const country = state.currentCountry; if (!country) return; country.id = text(country.id).trim().toLowerCase(); country.name = text(country.name).trim(); country.flagCode = text(country.flagCode || 'un').trim().toLowerCase();
        const errors = {}; if (!country.id) errors.id = 'Ülke ID zorunludur.'; if (!country.name) errors.name = 'Ülke adı zorunludur.'; if (!/^[a-z0-9_-]+$/i.test(country.id)) errors.id = 'ID yalnızca harf, rakam, alt çizgi ve tire içerebilir.'; if (state.isNewRecord && state.countries.some(item => item.id === country.id)) errors.id = 'Bu ülke ID zaten mevcut.';
        if (Object.keys(errors).length) { showFieldErrors('countryFieldErrors', errors); showToast('Zorunlu alanları kontrol edin.', 'error'); return; }
        try { const saved = await busy(button, () => getApi().saveCountry(country, state.adminKey, state.isNewRecord ? null : country.id)); state.isNewRecord = false; markDirty(false); await reloadCountries(saved?.id || country.id); showToast(`${saved?.name || country.name} kaydedildi.`); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else { showFieldErrors('countryFieldErrors', parseFieldErrors(error)); showToast(errorMessage(error), 'error'); } }
    }

    async function reloadCountries(selectId = null) { setLoading('countries', true); try { state.countries = await getApi().getCountries(); state.errors.countries = null; if (selectId) { const selected = state.countries.find(item => item.id === selectId); if (selected) state.currentCountry = normalizeCountryObject(selected); } } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else state.errors.countries = errorMessage(error); } finally { setLoading('countries', false); } renderOverview(); renderCountriesSection(); }

    function deleteCountry() { if (!state.currentCountry || state.isNewRecord) return; const name = state.currentCountry.name; openConfirm(`"${name}" ülkesi ve envanteri kalıcı olarak silinsin mi?`, async () => { try { await getApi().deleteCountry(state.currentCountry.id, state.adminKey); state.currentCountry = null; markDirty(false); await reloadCountries(); showToast(`${name} silindi.`); } catch (error) { if (isUnauthorized(error)) handleUnauthorized(); else showToast(errorMessage(error), 'error'); } }, 'Ülkeyi sil'); }

    function removeEquipment(force, category, encodedModel) { const model = decodeURIComponent(encodedModel); openConfirm(`"${model}" envanterden çıkarılsın mı?`, () => { delete state.currentCountry[force][category][model]; markDirty(true); renderCountriesSection(); }, 'Envanter kaydını sil'); }

    function acceptConfirm() {
        const action = state.confirmAction;
        if (!action) return;
        const button = $('confirmAccept');
        setBusy(button, true);
        closeModal();
        Promise.resolve().then(action).catch(error => { if (isUnauthorized(error)) handleUnauthorized(); else showToast(errorMessage(error), 'error'); }).finally(() => setBusy(button, false));
    }

    function exportAllJson() {
        const backup = {
            exportedAt: new Date().toISOString(),
            schemaVersion: 2,
            countries: state.countries,
            weaponSpecs: state.weaponSpecs
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `world-war-backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        showToast('Ülke ve platform kataloğu yedeği indirildi.');
    }

    function handlePage(key, page) { if (key === 'country') state.countryPage = Number(page); if (key === 'catalog') state.catalogPage = Number(page); if (state.section === 'countries') renderCountriesSection(); else renderCatalog(); }

    async function retryAll() { state.errors.countries = null; state.errors.weapons = null; await loadInitialData(); }

    function onClick(event) {
        const trigger = event.target.closest('[data-action]'); if (!trigger) return; const action = trigger.dataset.action;
        if (action === 'navigate') navigate(trigger.dataset.section);
        else if (action === 'select-country') guardDirty(() => { navigate('countries', true); selectCountry(trigger.dataset.id, true); });
        else if (action === 'new-country') guardDirty(() => { navigate('countries', true); startNewCountry(true); });
        else if (action === 'force-tab') { state.activeForceTab = trigger.dataset.force; renderCountriesSection(); }
        else if (action === 'save-country') saveCountry(trigger);
        else if (action === 'delete-country') deleteCountry();
        else if (action === 'remove-equipment') removeEquipment(trigger.dataset.force, trigger.dataset.category, trigger.dataset.model);
        else if (action === 'add-equipment') addEquipment(trigger.dataset.force, trigger.dataset.category, trigger);
        else if (action === 'open-weapon') openWeaponModal(decodeURIComponent(trigger.dataset.model || ''));
        else if (action === 'new-weapon') openWeaponModal();
        else if (action === 'delete-weapon') deleteWeapon();
        else if (action === 'close-modal') closeModal();
        else if (action === 'confirm') acceptConfirm();
        else if (action === 'logout') guardDirty(() => handleUnauthorized());
        else if (action === 'export-json') exportAllJson();
        else if (action === 'retry-all') retryAll();
        else if (action === 'retry-countries') reloadCountries();
        else if (action === 'retry-weapons') loadWeaponSpecs().then(() => { state.errors.weapons = null; renderCatalog(); renderOverview(); }).catch(error => { if (isUnauthorized(error)) handleUnauthorized(); else { state.errors.weapons = errorMessage(error); renderCatalog(); } });
        else if (action === 'page') handlePage(trigger.dataset.pageKey, trigger.dataset.page);
    }

    function onInput(event) {
        const target = event.target;
        if (target.id === 'adminSearch') {
            const cursor = target.selectionStart;
            state.countrySearch = target.value; state.countryPage = 1; renderCountriesSection();
            const replacement = $('adminSearch'); if (replacement) { replacement.focus(); replacement.setSelectionRange(cursor, cursor); }
        } else if (target.id === 'catalogSearch') {
            const cursor = target.selectionStart;
            state.catalogSearch = target.value; state.catalogPage = 1; renderCatalog();
            const replacement = $('catalogSearch'); if (replacement) { replacement.focus(); replacement.setSelectionRange(cursor, cursor); }
        } else if (target.dataset.catalogSearch) {
            const key = target.dataset.catalogSearch; const cursor = target.selectionStart;
            state.categorySearch[key] = target.value; renderCountriesSection();
            const replacement = document.querySelector(`[data-catalog-search="${CSS.escape(key)}"]`); if (replacement) { replacement.focus(); replacement.setSelectionRange(cursor, cursor); }
        } else if (target.dataset.basicField && target.dataset.basicField !== 'name') updateBasicField(target);
    }
    function onChange(event) { const target = event.target; if (target.id === 'catalogFilter') { state.catalogFilter = target.value; state.catalogPage = 1; renderCatalog(); } else if (target.dataset.basicField) { updateBasicField(target); renderCountriesSection(); } else if (target.dataset.inventoryEdit) updateInventory(target); else if (target.dataset.catalogSelect) applyCatalogSelection(target.dataset.catalogSelect, target.value); else if (target.dataset.action === 'quick-upload') quickUpload(target); else if (target.id === 'weaponFile') handleWeaponFile(target); }

    function keyboardTrap(event) { const modal = state.modal ? $(state.modal) : null; if (!modal || modal.hidden) return; if (event.key === 'Escape') { event.preventDefault(); closeModal(); return; } if (event.key !== 'Tab') return; const focusable = [...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')]; if (!focusable.length) return; const first = focusable[0], last = focusable[focusable.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }

    function bind() {
        document.addEventListener('click', onClick); document.addEventListener('input', onInput); document.addEventListener('change', onChange); document.addEventListener('keydown', keyboardTrap);
        $('loginForm').addEventListener('submit', async event => { event.preventDefault(); const button = event.submitter || $('loginForm').querySelector('button[type="submit"]'); const key = $('adminKeyInput').value.trim(); if (!key) { $('authError').textContent = 'Yönetici anahtarı zorunludur.'; $('authError').classList.remove('hidden'); return; } $('authError').classList.add('hidden'); await busy(button, async () => { if (!await verifyKey(key)) { $('authError').textContent = 'Hatalı yönetici anahtarı.'; $('authError').classList.remove('hidden'); return; } state.adminKey = key; sessionStorage.setItem('waw_admin_key', key); $('authOverlay').hidden = true; $('appShell').hidden = false; await loadInitialData(); navigate('overview', true); }); });
        $('weaponForm').addEventListener('submit', event => saveWeapon(event, event.submitter || $('weaponForm').querySelector('[type="submit"]'))); $('confirmAccept').addEventListener('click', acceptConfirm);
        window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
    }

    async function bootstrap() {
        bind(); if (state.adminKey && await verifyKey(state.adminKey)) { $('authOverlay').hidden = true; $('appShell').hidden = false; await loadInitialData(); navigate('overview', true); } else { sessionStorage.removeItem('waw_admin_key'); state.adminKey = ''; $('authOverlay').hidden = false; $('appShell').hidden = true; $('adminKeyInput').focus(); }
    }

    function openModal(id) { state.lastFocus = document.activeElement; state.modal = id; $(id).hidden = false; }

    // admin-intel.js (haber, silah alımı, çatışma) aynı oturumu, modalı ve bildirimleri kullanır.
    window.WwAdmin = Object.freeze({
        request: (url, options = {}) => getApi().request(url, { ...options, headers: { ...options.headers, 'X-Admin-Key': state.adminKey } }),
        busy, closeModal, errorMessage, escapeHtml, handleUnauthorized, isUnauthorized, openConfirm, openModal, parseFieldErrors, showFieldErrors, showToast
    });

    // Compatibility exports for integrations that used the previous inline admin functions.
    window.handleLogin = event => { event?.preventDefault?.(); $('loginForm')?.requestSubmit(); };
    window.logoutAdmin = () => guardDirty(() => handleUnauthorized());
    window.exportAllJson = exportAllJson;
    window.loadAllCountries = reloadCountries;
    window.loadWeaponSpecs = loadWeaponSpecs;
    window.startNewCountry = startNewCountry;
    window.selectCountry = id => { const value = text(id); selectCountry(value.includes('%') ? decodeURIComponent(value) : value); };
    window.openWeaponSpecModal = encodedName => { const value = text(encodedName); openWeaponModal(value.includes('%') ? decodeURIComponent(value) : value); };
    window.closeWeaponSpecModal = closeModal;
    window.previewWeapon3dModel = previewModel;
    window.saveWeaponSpecToDb = () => $('weaponForm')?.requestSubmit();
    window.deleteWeaponSpecFromDb = deleteWeapon;
    window.saveCountryToServer = () => saveCountry($('[data-action="save-country"]'));
    window.deleteCurrentCountry = deleteCountry;

    bootstrap().catch(error => { setGlobalError(errorMessage(error)); showToast(errorMessage(error), 'error'); });
})();
