/* Admin: haber, silah alımı ve çatışma kayıtlarının listesi ve formları. Oturum/modal altyapısı admin-app.js (window.WwAdmin) içindedir. */
(() => {
    'use strict';

    const CATEGORY = { ARMS_DEAL: 'Silah alımı', CONFLICT_UPDATE: 'Çatışma', DEFENSE_TECH: 'Savunma teknolojisi', GEOPOLITICS: 'Jeopolitik' };
    const SEVERITY = { LOW: 'Düşük', MEDIUM: 'Orta', HIGH: 'Yüksek', CRITICAL: 'Kritik' };
    const DEAL_STATUS = { DELIVERED: 'Teslim edildi', CONTRACTED: 'Sözleşme imzalandı', IN_NEGOTIATION: 'Müzakere', TESTING: 'Testte' };
    const CONFLICT_STATUS = { ACTIVE: 'Aktif çatışma', ESCALATING: 'Tırmanıyor', CEASEFIRE: 'Ateşkes', FROZEN: 'Donmuş', REGIONAL_TENSION: 'Bölgesel gerilim' };

    const date = value => value ? value.slice(0, 10).split('-').reverse().join('.') : '—';
    const TYPES = {
        news: {
            label: 'Haberler', one: 'haber', url: '/api/news', listUrl: '/api/news?includeInactive=true', title: item => item.title,
            columns: [['Başlık', item => item.title], ['Kategori', item => CATEGORY[item.category]], ['Önem', item => SEVERITY[item.severityLevel]], ['Yayın', item => date(item.publishedAt)], ['Durum', item => item.isActive ? 'Yayında' : 'Pasif']],
            fields: [
                { name: 'title', label: 'Başlık *', wide: true, max: 300 },
                { name: 'category', label: 'Kategori *', options: CATEGORY },
                { name: 'severityLevel', label: 'Önem derecesi *', options: SEVERITY, initial: 'MEDIUM' },
                { name: 'summary', label: 'Özet', type: 'textarea', rows: 2, wide: true, max: 2000 },
                { name: 'content', label: 'İçerik', type: 'textarea', rows: 5, wide: true, max: 20000 },
                { name: 'countryCode', label: 'Ülke kodu (ör. tr)', max: 16 },
                { name: 'relatedCountryId', label: 'İlişkili ülke ID (ör. turkey)', max: 64 },
                { name: 'sourceName', label: 'Kaynak adı', max: 200 },
                { name: 'sourceUrl', label: 'Kaynak linki', type: 'url', max: 2048 },
                { name: 'publishedAt', label: 'Yayın zamanı (boşsa şimdi)', type: 'datetime-local' },
                { name: 'isActive', label: 'Yayında', type: 'checkbox', initial: true }
            ]
        },
        deals: {
            label: 'Silah alımları', one: 'silah alımı', url: '/api/arms-deals', title: item => `${item.buyerCountry} · ${item.systemName}`,
            columns: [['Alan', item => item.buyerCountry], ['Satan', item => item.sellerCountry], ['Sistem', item => item.systemName], ['Adet', item => item.quantity ?? '—'], ['Durum', item => DEAL_STATUS[item.status]], ['Tarih', item => date(item.dealDate)]],
            fields: [
                { name: 'buyerCountry', label: 'Alan ülke *', max: 150 },
                { name: 'sellerCountry', label: 'Satan ülke *', max: 150 },
                { name: 'systemName', label: 'Sistem adı *', max: 200 },
                { name: 'category', label: 'Sistem kategorisi', max: 100 },
                { name: 'quantity', label: 'Adet (açıklanmadıysa boş)', type: 'number', min: 0, step: 1 },
                { name: 'estimatedValueUsd', label: 'Tahmini bütçe, USD (açıklanmadıysa boş)', type: 'number', min: 0, step: 1 },
                { name: 'status', label: 'Durum *', options: DEAL_STATUS, initial: 'CONTRACTED' },
                { name: 'dealDate', label: 'Anlaşma tarihi', type: 'date' },
                { name: 'notes', label: 'Notlar', type: 'textarea', rows: 3, wide: true, max: 5000 }
            ]
        },
        conflicts: {
            label: 'Çatışmalar', one: 'çatışma bölgesi', url: '/api/conflicts', title: item => item.name,
            columns: [['Ad', item => item.name], ['Bölge', item => item.region], ['Taraflar', item => item.parties], ['Durum', item => CONFLICT_STATUS[item.status]], ['Güncelleme', item => date(item.lastUpdated)]],
            fields: [
                { name: 'name', label: 'Ad *', max: 200 },
                { name: 'region', label: 'Bölge *', max: 100 },
                { name: 'parties', label: 'Taraflar *', wide: true, max: 500 },
                { name: 'status', label: 'Durum *', options: CONFLICT_STATUS },
                { name: 'lastUpdated', label: 'Son güncelleme (boşsa şimdi)', type: 'datetime-local' },
                { name: 'frontlineSummary', label: 'Cephe / son durum özeti', type: 'textarea', rows: 4, wide: true, max: 5000 },
                { name: 'casualtyEstimateNote', label: 'Kayıp tahmini notu', type: 'textarea', rows: 2, wide: true, max: 2000 },
                { name: 'startInfo', label: 'Savaş ne zaman başladı? (Savaşçı analizi)', type: 'textarea', rows: 3, wide: true, max: 3000 },
                { name: 'rootCauses', label: 'Neden başladı? (Savaşçı analizi)', type: 'textarea', rows: 3, wide: true, max: 3000 },
                { name: 'outlook', label: 'Öngörü ve senaryolar (Savaşçı analizi)', type: 'textarea', rows: 3, wide: true, max: 3000 },
                { name: 'latitude', label: 'Enlem (-90 – 90)', type: 'number', min: -90, max: 90, step: 'any' },
                { name: 'longitude', label: 'Boylam (-180 – 180)', type: 'number', min: -180, max: 180, step: 'any' }
            ]
        }
    };

    const state = { type: 'news', items: {}, error: null, search: '', editing: null };
    const $ = id => document.getElementById(id);
    const admin = () => window.WwAdmin;
    const escapeHtml = value => admin().escapeHtml(value);
    const lower = value => String(value ?? '').toLocaleLowerCase('tr-TR');

    function fail(error) {
        if (admin().isUnauthorized(error)) { admin().handleUnauthorized(); return; }
        admin().showFieldErrors('intelFieldErrors', admin().parseFieldErrors(error));
        admin().showToast(admin().errorMessage(error), 'error');
    }

    async function load() {
        const type = state.type;
        state.error = null;
        render();
        try {
            state.items[type] = await admin().request(TYPES[type].listUrl || TYPES[type].url);
        } catch (error) {
            if (admin().isUnauthorized(error)) { admin().handleUnauthorized(); return; }
            if (type === state.type) state.error = admin().errorMessage(error);
        }
        if (type === state.type) render();
    }

    function rows() {
        const type = TYPES[state.type];
        const term = lower(state.search.trim());
        const items = (state.items[state.type] || []).filter(item => !term || type.columns.some(([, value]) => lower(value(item)).includes(term)));
        if (state.error) return `<div class="p-8 text-center text-sm text-slate-300">${escapeHtml(state.error)}<br><button type="button" class="btn btn-muted mt-4" data-intel="retry"><i class="fa-solid fa-rotate-right"></i> Tekrar dene</button></div>`;
        if (!state.items[state.type]) return '<div class="p-5"><div class="skeleton"></div></div>';
        if (!items.length) return '<div class="p-8 text-center text-sm text-slate-400">Kayıt bulunamadı.</div>';
        return `<div class="table-wrap"><table class="data-table"><thead><tr>${type.columns.map(([label]) => `<th>${label}</th>`).join('')}<th></th></tr></thead><tbody>${items.map(item => `<tr>${type.columns.map(([, value]) => `<td>${escapeHtml(value(item))}</td>`).join('')}<td class="whitespace-nowrap text-right"><button type="button" class="btn btn-muted px-2 py-1" data-intel="edit" data-id="${item.id}" aria-label="${escapeHtml(type.title(item))} kaydını düzenle"><i class="fa-solid fa-pen"></i></button> <button type="button" class="btn btn-danger px-2 py-1" data-intel="delete" data-id="${item.id}" aria-label="${escapeHtml(type.title(item))} kaydını sil"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')}</tbody></table></div>`;
    }

    function render() {
        $('section-intel').innerHTML = `<div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5"><div><div class="text-[10px] uppercase tracking-widest text-amber-400 font-mono">KÜRESEL AKIŞ</div><h2 class="text-2xl font-black mt-1">Haber & çatışma merkezi</h2></div><div class="flex gap-2"><a class="btn btn-muted" href="/news.html" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square"></i> Sayfayı aç</a><button type="button" class="btn btn-primary" data-intel="new"><i class="fa-solid fa-plus"></i> Yeni ${TYPES[state.type].one}</button></div></div>
            <div class="panel"><div class="panel-header flex-wrap"><div class="force-tabs">${Object.entries(TYPES).map(([key, type]) => `<button type="button" class="force-tab ${key === state.type ? 'active' : ''}" data-intel="tab" data-type="${key}">${type.label}</button>`).join('')}</div><input id="intelSearch" type="search" class="field" style="max-width:260px" placeholder="Kayıtlarda ara..." aria-label="Kayıtlarda ara" value="${escapeHtml(state.search)}"></div><div id="intelRows">${rows()}</div></div>`;
    }

    function fieldHtml(field, value) {
        const attrs = ['max', 'min', 'step'].filter(key => field[key] !== undefined && field.type === 'number').map(key => `${key}="${field[key]}"`).join(' ')
            + (field.type !== 'number' && field.max ? ` maxlength="${field.max}"` : '');
        const shared = `name="${field.name}" class="field mt-1" ${attrs}`;
        let input;
        if (field.type === 'checkbox') return `<label class="flex items-center gap-2 text-[11px] font-bold text-slate-400 self-end pb-3"><input type="checkbox" name="${field.name}" ${value ? 'checked' : ''}> ${field.label}</label>`;
        if (field.options) input = `<select ${shared}>${Object.entries(field.options).map(([key, label]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${label}</option>`).join('')}</select>`;
        else if (field.type === 'textarea') input = `<textarea ${shared} rows="${field.rows}">${escapeHtml(value)}</textarea>`;
        else input = `<input ${shared} type="${field.type || 'text'}" value="${escapeHtml(field.type === 'datetime-local' ? String(value ?? '').slice(0, 16) : value)}">`;
        return `<label class="text-[11px] font-bold text-slate-400 ${field.wide ? 'sm:col-span-2' : ''}">${field.label}${input}</label>`;
    }

    function openForm(item = null) {
        const type = TYPES[state.type];
        state.editing = item;
        $('intelModalTitle').textContent = item ? type.title(item) : `Yeni ${type.one}`;
        $('intelFields').innerHTML = type.fields.map(field => fieldHtml(field, item ? item[field.name] : field.initial)).join('');
        $('intelDelete').hidden = !item;
        admin().showFieldErrors('intelFieldErrors', {});
        admin().openModal('intelModal');
        $('intelFields').querySelector('input,select').focus();
    }

    async function save(event) {
        event.preventDefault();
        const type = TYPES[state.type];
        const editing = state.editing;
        const payload = {};
        const errors = {};
        type.fields.forEach(field => {
            const input = $('intelForm').elements[field.name];
            if (field.type === 'checkbox') { payload[field.name] = input.checked; return; }
            const value = input.value.trim();
            payload[field.name] = value === '' ? null : (field.type === 'number' ? Number(value) : value);
            if (field.label.endsWith('*') && !value) errors[field.name] = 'Bu alan zorunludur.';
            else if (!input.validity.valid) errors[field.name] = input.validationMessage;
        });
        if (Object.keys(errors).length) { admin().showFieldErrors('intelFieldErrors', errors); return; }
        const button = $('intelForm').querySelector('[type="submit"]');
        try {
            await admin().busy(button, () => admin().request(editing ? `${type.url}/${editing.id}` : type.url, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload) }));
            admin().closeModal();
            admin().showToast(editing ? 'Kayıt güncellendi.' : 'Kayıt eklendi.');
            await load();
        } catch (error) { fail(error); }
    }

    function remove(item) {
        const type = TYPES[state.type];
        admin().openConfirm(`"${type.title(item)}" kaydı kalıcı olarak silinsin mi?`, async () => {
            try {
                await admin().request(`${type.url}/${item.id}`, { method: 'DELETE' });
                $('intelModal').hidden = true;
                admin().closeModal();
                admin().showToast('Kayıt silindi.');
                await load();
            } catch (error) { fail(error); }
        }, 'Kaydı sil');
    }

    document.addEventListener('click', event => {
        const trigger = event.target.closest('[data-intel]');
        if (!trigger) return;
        const action = trigger.dataset.intel;
        const item = (state.items[state.type] || []).find(entry => String(entry.id) === trigger.dataset.id);
        if (action === 'tab') { state.type = trigger.dataset.type; state.search = ''; load(); }
        else if (action === 'new') openForm();
        else if (action === 'edit' && item) openForm(item);
        else if (action === 'delete' && item) remove(item);
        else if (action === 'retry') load();
    });
    document.addEventListener('input', event => {
        if (event.target.id !== 'intelSearch') return;
        state.search = event.target.value;
        $('intelRows').innerHTML = rows();
    });
    $('intelForm').addEventListener('submit', save);
    $('intelDelete').addEventListener('click', () => { if (state.editing) remove(state.editing); });

    window.WwAdminIntel = Object.freeze({ open: load });
})();
