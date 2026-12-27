/* Ülke sayfasının en altındaki "Silah Alımları & Savunma Tedarik Sözleşmeleri" bölümü. */
(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const PAGE_SIZE = 8;
    const { t } = root.WwI18n;
    const STATUS = Object.freeze({
        DELIVERED: { label: 'Teslim edildi', icon: 'fa-circle-check', tone: 'delivered' },
        CONTRACTED: { label: 'Sözleşme', icon: 'fa-file-signature', tone: 'contracted' },
        IN_NEGOTIATION: { label: 'Müzakere', icon: 'fa-comments', tone: 'negotiation' },
        TESTING: { label: 'Test aşaması', icon: 'fa-flask', tone: 'testing' }
    });
    const TABS = Object.freeze({
        all: { label: 'Tümü', match: () => true },
        imports: { label: 'Alımlar', match: deal => deal.direction !== 'EXPORT' },
        exports: { label: 'İhracat', match: deal => deal.direction === 'EXPORT' }
    });

    const state = { country: null, year: null, data: null, tab: 'all', visible: PAGE_SIZE, request: 0 };
    const cache = new Map();
    const escapeHtml = value => root.WwUI ? root.WwUI.escapeHtml(value) : String(value ?? '');
    const format = value => Number(value || 0).toLocaleString(root.WwI18n.locale);

    function formatUsd(value) {
        if (value == null) return t('Açıklanmadı');
        const short = (amount, unit) => `$${amount.toLocaleString(root.WwI18n.locale, { maximumFractionDigits: 1 })} ${unit}`;
        if (value >= 1e9) return short(value / 1e9, t('milyar'));
        if (value >= 1e6) return short(value / 1e6, t('milyon'));
        return `$${format(value)}`;
    }

    const formatDate = value => {
        if (!value) return t('Tarih yok');
        const [year, month, day] = value.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString(root.WwI18n.locale, { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const isLater = (deal, year) => Number((deal.dealDate || '').slice(0, 4)) > year;

    /** Sekmenin kayıtları; seçili yıldan sonrakiler sona alınır, grup içi sıra (yeniden eskiye) korunur. */
    const dealsFor = (deals, tab, year = Infinity) => (deals || []).filter(TABS[tab].match)
        .sort((a, b) => isLater(a, year) - isLater(b, year));

    const section = () => root.document?.getElementById('armsDealsSection');

    function card(label, icon, value, note, tone = '') {
        return `<div class="ww-deal-stat ${tone}"><span class="ww-label"><i class="fa-solid ${icon}" aria-hidden="true"></i>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
    }

    function summary({ imports, exports, year }) {
        const missing = imports.undisclosedValueCount ? t('{count} kayıtta tutar açıklanmadı', { count: format(imports.undisclosedValueCount) }) : t('Tüm tutarlar açıklandı');
        const negotiation = imports.negotiationValueUsd ? ` · ${t('müzakerede {value}', { value: formatUsd(imports.negotiationValueUsd) })}` : '';
        return `<div class="ww-deal-stats">
            ${card(t('Toplam alım sözleşmesi'), 'fa-cart-flatbed', format(imports.signed), t('{total} alım kaydı · {year} itibarıyla {active} yürürlükte', { total: format(imports.total), year, active: format(imports.inForce) }))}
            ${card(t('Toplam tahmini değer ($)'), 'fa-sack-dollar', imports.estimatedValueUsd ? formatUsd(imports.estimatedValueUsd) : '—', imports.total ? missing + negotiation : t('Alım kaydı yok'), 'is-value')}
            <div class="ww-deal-stat"><span class="ww-label"><i class="fa-solid fa-list-check" aria-hidden="true"></i>${t('Alımların durumu')}</span>
                <div class="ww-deal-split"><span class="is-delivered"><b>${format(imports.delivered)}</b>${t('Teslim')}</span><span class="is-contracted"><b>${format(imports.contracted)}</b>${t('Sözleşme')}</span><span class="is-negotiation"><b>${format(imports.negotiation)}</b>${t('Müzakere')}</span></div>
                ${imports.testing ? `<small>${t('{count} kayıt test aşamasında', { count: format(imports.testing) })}</small>` : ''}</div>
            ${card(t('İhracat'), 'fa-truck-fast', format(exports.total), exports.estimatedValueUsd ? `${t('İmzalanan')}: ${formatUsd(exports.estimatedValueUsd)}` : exports.total ? t('İmzalı tutar açıklanmadı') : t('İhracat kaydı yok'))}
        </div>`;
    }

    function row(deal, year) {
        const status = STATUS[deal.status] || STATUS.TESTING;
        const exported = deal.direction === 'EXPORT';
        const domestic = deal.direction === 'DOMESTIC';
        const later = isLater(deal, year);
        const direction = domestic ? t('Yerli tedarik') : exported ? t('İhracat') : t('Alım');
        const partner = domestic ? t('Yerli sanayi') : exported ? deal.buyerCountry : deal.sellerCountry;
        return `<li class="ww-deal ${deal.inForce ? 'is-in-force' : ''} ${later ? 'is-later' : ''}">
            <div class="ww-deal-main">
                <div class="ww-deal-tags"><span class="ww-tag is-${deal.direction.toLowerCase()}">${direction}</span>${deal.inForce ? `<span class="ww-tag is-force"><i class="fa-solid fa-bolt" aria-hidden="true"></i>${t('{year} itibarıyla yürürlükte', { year })}</span>` : later ? `<span class="ww-tag">${t('{year} sonrası', { year })}</span>` : ''}</div>
                <h5>${escapeHtml(deal.systemName)}</h5>
                <p>${escapeHtml(deal.category || t('Kategori yok'))}${deal.notes ? ` · ${escapeHtml(deal.notes)}` : ''}</p>
            </div>
            <dl>
                <div><dt>${exported ? t('Alıcı') : t('Satıcı')}</dt><dd>${escapeHtml(partner)}</dd></div>
                <div><dt>${t('Adet')}</dt><dd>${deal.quantity == null ? t('Açıklanmadı') : format(deal.quantity)}</dd></div>
                <div><dt>${t('Tahmini değer')}</dt><dd class="is-value">${formatUsd(deal.estimatedValueUsd)}</dd></div>
                <div><dt>${formatDate(deal.dealDate)}</dt><dd><span class="ww-status is-${status.tone}"><i class="fa-solid ${status.icon}" aria-hidden="true"></i>${t(status.label)}</span></dd></div>
            </dl>
        </li>`;
    }

    function body() {
        const { data, tab, visible, country } = state;
        if (!data.deals.length) {
            return `<div class="ww-deal-empty"><i class="fa-solid fa-folder-open" aria-hidden="true"></i><strong>${t('{country} için tedarik kaydı bulunmuyor.', { country: escapeHtml(country.name) })}</strong>
                <span>${t('Veri tabanındaki sözleşmeler {from}–{to} dönemini kapsar.', { from: data.firstRecordYear ?? '—', to: data.lastRecordYear ?? '—' })}</span>
                <a href="/news.html#deals" class="ww-link-btn">${t('Tüm Küresel Alımları Gör')} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></div>`;
        }
        const list = dealsFor(data.deals, tab, data.year);
        const tabs = Object.entries(TABS).map(([key, item]) => `<button type="button" role="tab" data-deal-tab="${key}" aria-selected="${key === tab}" class="${key === tab ? 'is-active' : ''}">${t(item.label)}<b>${dealsFor(data.deals, key).length}</b></button>`).join('');
        const rows = list.slice(0, visible).map(deal => row(deal, data.year)).join('');
        return `${summary(data)}
            <div class="ww-deal-bar"><div class="ww-deal-tabs" role="tablist" aria-label="${t('Sözleşme türü')}">${tabs}</div><a href="/news.html#deals" class="ww-text-link">${t('Tüm Küresel Alımları Gör')} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></div>
            ${rows ? `<ul class="ww-deal-list">${rows}</ul>` : `<p class="ww-note">${t('Bu sekmede kayıt yok.')}</p>`}
            ${list.length > visible ? `<button type="button" class="ww-more" data-deal-more>${t('Daha fazla göster')} (${list.length - visible})</button>` : ''}
            <p class="ww-note">${t('Kayıtlar {from}–{to} dönemini kapsar.', { from: data.firstRecordYear, to: data.lastRecordYear })} ${data.year < data.firstRecordYear ? t('Seçili yıl ({year}) bu dönemden önce olduğu için yürürlükte görünen sözleşme yoktur.', { year: data.year }) : t('Vurgulananlar seçili yılda veya öncesinde imzalanmış ya da teslim edilmiştir.')}</p>`;
    }

    function paint(content) {
        const target = section();
        if (!target) return;
        target.innerHTML = `<header class="ww-deal-head"><div><span class="ww-label">${t('Tedarik istihbaratı')}</span><h4><i class="fa-solid fa-handshake" aria-hidden="true"></i>${t('Silah Alımları & Savunma Tedarik Sözleşmeleri')}</h4></div></header>${content}`;
    }

    async function render(country, year) {
        const target = section();
        if (!target || !country) return;
        if (state.country?.id !== country.id) Object.assign(state, { tab: 'all', visible: PAGE_SIZE, data: null });
        Object.assign(state, { country, year });
        const request = ++state.request;
        // Ülke kodu değişmez; ad yönetici panelinden düzenlenebilir
        const key = country.flagCode || country.id;
        const cacheKey = `${key}|${year}`;
        if (!state.data) paint(`<p class="ww-note" aria-live="polite">${t('Sözleşmeler yükleniyor…')}</p>`);
        try {
            if (!cache.has(cacheKey)) cache.set(cacheKey, await root.WwApi.getCountryArmsDeals(key, year));
            if (request !== state.request) return;
            state.data = cache.get(cacheKey);
            paint(body());
        } catch (error) {
            if (request !== state.request) return;
            state.data = null;
            paint(`<div class="ww-deal-empty"><strong>${t('Sözleşmeler yüklenemedi.')}</strong><span>${escapeHtml(error.message)}</span><button type="button" class="ww-link-btn" data-deal-retry>${t('Tekrar dene')}</button></div>`);
        }
    }

    root.document?.addEventListener('click', event => {
        const button = event.target.closest?.('#armsDealsSection button');
        if (!button) return;
        if (button.dataset.dealTab) {
            Object.assign(state, { tab: button.dataset.dealTab, visible: PAGE_SIZE });
            paint(body());
            section().querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
        } else if ('dealMore' in button.dataset) {
            state.visible += PAGE_SIZE;
            paint(body());
        } else if ('dealRetry' in button.dataset) render(state.country, state.year);
    });

    root.WwArmsDeals = Object.freeze({ render, formatUsd, dealsFor });
})();
