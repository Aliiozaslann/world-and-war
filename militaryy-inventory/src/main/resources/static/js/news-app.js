/* Haber & Çatışma Merkezi (news.html). Sekme verileri ilk açılışta, harita kütüphanesi yalnızca çatışma sekmesinde yüklenir. */
(() => {
    'use strict';

    const LABELS = {
        category: { ARMS_DEAL: 'Silah Alımı', CONFLICT_UPDATE: 'Çatışma', DEFENSE_TECH: 'Savunma Teknolojisi', GEOPOLITICS: 'Jeopolitik' },
        severity: { CRITICAL: 'KRİTİK', HIGH: 'YÜKSEK', MEDIUM: 'ORTA', LOW: 'DÜŞÜK' },
        dealStatus: { DELIVERED: 'Teslim Edildi', CONTRACTED: 'Sözleşme İmzalandı', IN_NEGOTIATION: 'Müzakere', TESTING: 'Testte' },
        conflictStatus: { ACTIVE: 'Aktif Çatışma', ESCALATING: 'Tırmanıyor', CEASEFIRE: 'Ateşkes', FROZEN: 'Donmuş', REGIONAL_TENSION: 'Bölgesel Gerilim' }
    };
    const TONES = {
        rose: 'bg-rose-500/15 text-rose-300 border-rose-500/50',
        amber: 'bg-amber-500/15 text-amber-300 border-amber-500/50',
        sky: 'bg-sky-500/15 text-sky-300 border-sky-500/50',
        emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50',
        slate: 'bg-slate-700/40 text-slate-300 border-slate-600'
    };
    const TONE_OF = {
        CRITICAL: 'rose', HIGH: 'amber', MEDIUM: 'sky', LOW: 'slate',
        DELIVERED: 'emerald', CONTRACTED: 'sky', IN_NEGOTIATION: 'amber', TESTING: 'slate',
        ACTIVE: 'rose', ESCALATING: 'amber', CEASEFIRE: 'emerald', FROZEN: 'sky', REGIONAL_TENSION: 'slate'
    };
    const MAP_COLORS = { ACTIVE: '#f43f5e', ESCALATING: '#f59e0b', CEASEFIRE: '#10b981', FROZEN: '#0ea5e9', REGIONAL_TENSION: '#94a3b8' };

    const { t } = window.WwI18n;
    const locale = () => window.WwI18n.locale;
    const translated = labels => Object.entries(labels).map(([value, label]) => [value, t(label)]);

    const $ = id => document.getElementById(id);
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const badge = (key, labels) => `<span class="inline-block whitespace-nowrap border rounded-full px-2.5 py-0.5 text-[10px] font-bold font-mono tracking-wider ${TONES[TONE_OF[key]] || TONES.slate}">${escapeHtml(t(labels[key] || key))}</span>`;
    const formatDate = value => value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
    const formatUsd = value => {
        if (value == null) return '—';
        if (value >= 1e9) return `$${(value / 1e9).toLocaleString(locale(), { maximumFractionDigits: 2 })} ${t('milyar')}`;
        if (value >= 1e6) return `$${(value / 1e6).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${t('milyon')}`;
        return `$${value.toLocaleString(locale())}`;
    };
    const safeUrl = value => /^https?:\/\//i.test(value || '') ? value : '';
    const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));

    // Sunucudaki SearchText.fold ile aynı kural: Türkçe karakter ve büyük/küçük harf duyarsız
    const fold = value => String(value ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replaceAll('ı', 'i').trim();

    const regionNames = new Intl.DisplayNames(['tr'], { type: 'region' });
    const englishRegionNames = new Intl.DisplayNames(['en'], { type: 'region' });
    function countryName(code) {
        try { return (window.WwI18n.lang === 'en' ? englishRegionNames : regionNames).of(code.toUpperCase()); } catch (_) { return code.toUpperCase(); }
    }
    // Silah alımlarında ülke adı serbest metin; bayrak kodu tarayıcının Türkçe ülke adlarından bulunur
    const codeByName = (() => {
        const map = { ABD: 'us', 'İngiltere': 'gb' };
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (const a of letters) for (const b of letters) {
            const name = regionNames.of(a + b);
            // Eski kodlar (ör. SU, DD) güncel ülkelerle aynı adı verebilir; ilk eşleşme korunur
            if (name && name !== a + b && !map[name]) map[name] = (a + b).toLowerCase();
        }
        return map;
    })();
    const flag = code => /^[a-z]{2}$/i.test(code || '') ? `<img src="https://flagcdn.com/w40/${code.toLowerCase()}.png" alt="" loading="lazy" class="inline-block w-5 h-3.5 rounded object-cover shadow shrink-0">` : '';

    const message = (icon, text, retryTab = '') => `<div class="col-span-full p-10 text-center text-sm text-slate-400"><i class="fa-solid ${icon} text-2xl text-amber-500/70 mb-3 block"></i>${escapeHtml(text)}${retryTab ? `<button type="button" data-retry="${retryTab}" class="block mx-auto mt-4 px-4 py-2 border border-slate-700 bg-slate-800/60 hover:bg-slate-800 rounded-xl text-xs font-bold">${t('Tekrar dene')}</button>` : ''}</div>`;

    function renderNews(items) {
        return items.map(item => {
            const url = safeUrl(item.sourceUrl);
            const detail = item.content && item.content !== item.summary
                ? `<details class="mt-3 text-xs text-slate-400"><summary class="cursor-pointer text-amber-400 font-bold">${t('Ayrıntı')}</summary><p class="mt-2 leading-relaxed whitespace-pre-line">${escapeHtml(item.content)}</p></details>` : '';
            const source = url
                ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="text-sky-300 hover:text-sky-200 truncate">${escapeHtml(item.sourceName || t('Kaynak'))} <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></a>`
                : `<span class="truncate">${escapeHtml(item.sourceName || '')}</span>`;
            return `<article class="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-5 flex flex-col">
                <div class="flex items-center justify-between gap-2 mb-3">${badge(item.severityLevel, LABELS.severity)}<span class="text-[10px] font-mono text-slate-500 uppercase">${escapeHtml(t(LABELS.category[item.category] || item.category))}</span></div>
                <h2 class="font-bold text-sm leading-snug text-slate-100">${escapeHtml(item.title)}</h2>
                <p class="text-xs text-slate-400 leading-relaxed mt-2">${escapeHtml(item.summary)}</p>${detail}
                <div class="mt-auto pt-4 flex items-center justify-between gap-3 text-[11px] text-slate-500">
                    <span class="flex items-center gap-1.5 shrink-0">${flag(item.countryCode)}${item.countryCode ? `<span>${escapeHtml(countryName(item.countryCode))}</span> · ` : ''}<time datetime="${escapeHtml(item.publishedAt)}">${formatDate(item.publishedAt)}</time></span>${source}
                </div>
            </article>`;
        }).join('');
    }

    function renderDealStats(items) {
        const sum = list => list.reduce((total, deal) => total + (deal.estimatedValueUsd || 0), 0);
        const of = (...statuses) => items.filter(deal => statuses.includes(deal.status));
        const undisclosed = items.filter(deal => deal.estimatedValueUsd == null).length;
        const signed = of('CONTRACTED', 'DELIVERED');
        const sellers = {};
        items.forEach(deal => { sellers[deal.sellerCountry] = (sellers[deal.sellerCountry] || 0) + 1; });
        const top = Object.entries(sellers).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'))[0];
        const card = (label, value, note, tone) => `<div class="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-4"><div class="text-[10px] font-mono uppercase tracking-wider text-slate-500">${label}</div><div class="text-lg sm:text-xl font-black mt-1.5 ${tone}">${escapeHtml(value)}</div><div class="text-[11px] text-slate-500 mt-1">${escapeHtml(note)}</div></div>`;
        $('dealStats').innerHTML = card(t('Listelenen kayıt'), items.length, undisclosed ? t('{count} kaydın bedeli açıklanmadı', { count: undisclosed }) : t('Tüm bedeller mevcut'), 'text-slate-100')
            + card(t('İmzalanan / teslim'), formatUsd(sum(signed)), t('{count} kayıt', { count: signed.length }), 'text-sky-300')
            + card(t('Müzakerede'), formatUsd(sum(of('IN_NEGOTIATION'))), t('{count} kayıt', { count: of('IN_NEGOTIATION').length }), 'text-amber-300')
            + card(t('En çok kayıtlı satıcı'), top ? top[0] : '—', top ? t('{count} kayıt', { count: top[1] }) : '', 'text-rose-300');
    }

    function renderDeals(items) {
        const country = name => `<span class="flex items-center gap-2">${flag(codeByName[name])}<span>${escapeHtml(name)}</span></span>`;
        const head = ['Alan ülke', 'Satan ülke', 'Sistem', 'Adet', 'Tahmini bütçe', 'Durum', 'Tarih']
            .map((title, i) => `<th scope="col" class="px-4 py-3 font-bold ${i === 3 || i === 4 ? 'text-right' : 'text-left'}">${t(title)}</th>`).join('');
        return `<table class="w-full min-w-[900px] text-xs"><thead class="text-[10px] font-mono uppercase tracking-wider text-slate-500 border-b border-slate-800"><tr>${head}</tr></thead><tbody>${items.map(deal => `
            <tr class="border-b border-slate-800/60 last:border-0 hover:bg-slate-800/30 align-top">
                <td class="px-4 py-3 font-semibold">${country(deal.buyerCountry)}</td>
                <td class="px-4 py-3">${country(deal.sellerCountry)}</td>
                <td class="px-4 py-3 max-w-md"><div class="font-bold text-slate-100">${escapeHtml(deal.systemName)}</div><div class="text-[10px] font-mono text-amber-400/80 mt-0.5">${escapeHtml(deal.category)}</div>${deal.notes ? `<div class="text-[11px] text-slate-500 mt-1 leading-relaxed">${escapeHtml(deal.notes)}</div>` : ''}</td>
                <td class="px-4 py-3 text-right font-mono">${deal.quantity == null ? '—' : deal.quantity.toLocaleString(locale())}</td>
                <td class="px-4 py-3 text-right font-mono text-amber-300 whitespace-nowrap">${formatUsd(deal.estimatedValueUsd)}</td>
                <td class="px-4 py-3">${badge(deal.status, LABELS.dealStatus)}</td>
                <td class="px-4 py-3 whitespace-nowrap text-slate-400">${formatDate(deal.dealDate)}</td>
            </tr>`).join('')}</tbody></table>`;
    }

    const hasCoordinates = zone => zone.latitude != null && zone.longitude != null;

    function renderConflicts(items) {
        const total = region => state.conflicts.filtered.filter(zone => zone.region === region).length;
        return unique(items.map(zone => zone.region)).map(region => `<div class="mb-6"><h2 class="text-xs font-bold text-slate-300 uppercase tracking-widest mb-3">${escapeHtml(region)} <span class="font-mono text-slate-500">(${total(region)})</span></h2><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">${items.filter(zone => zone.region === region).map(zone => `
            <article id="conflict-${zone.id}" data-select-zone="${zone.id}" class="conflict-card ${zone.id === warrior.zone?.id ? 'focused ' : ''}bg-slate-900/70 border border-slate-800/80 rounded-2xl p-5 flex flex-col transition">
                <div class="flex items-start justify-between gap-3"><h3 class="font-bold text-sm leading-snug">${escapeHtml(zone.name)}</h3>${badge(zone.status, LABELS.conflictStatus)}</div>
                <p class="text-[11px] text-amber-300/90 mt-2"><i class="fa-solid fa-people-arrows mr-1.5"></i>${escapeHtml(zone.parties)}</p>
                <p class="text-xs text-slate-300 leading-relaxed mt-3 whitespace-pre-line">${escapeHtml(zone.frontlineSummary)}</p>
                ${zone.casualtyEstimateNote ? `<p class="text-[11px] text-slate-500 leading-relaxed mt-3">${escapeHtml(zone.casualtyEstimateNote)}</p>` : ''}
                <div class="mt-auto pt-4 flex items-center justify-between gap-2 text-[11px] text-slate-500"><span>${t('Güncelleme')}: ${formatDate(zone.lastUpdated)}</span>${hasCoordinates(zone) ? `<button type="button" data-focus-zone="${zone.id}" class="font-mono text-sky-300 hover:text-sky-200" aria-label="${t('{name} konumunu haritada göster', { name: escapeHtml(zone.name) })}"><i class="fa-solid fa-location-crosshairs mr-1"></i>${zone.latitude.toFixed(1)}, ${zone.longitude.toFixed(1)}</button>` : ''}</div>
                <button type="button" data-ask-zone="${zone.id}" class="mt-3 w-full px-3 py-2 border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-xl text-[11px] font-bold transition" aria-label="${t('{name} için Savaşçı\'ya sor', { name: escapeHtml(zone.name) })}"><i class="fa-solid fa-person-military-rifle mr-1.5" aria-hidden="true"></i>${t('Savaşçı\'ya Sor')}</button>
            </article>`).join('')}</div></div>`).join('');
    }

    const mapState = { loading: null, map: null, layer: null, markers: {} };

    const loadScript = src => new Promise((resolve, reject) => {
        document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: reject }));
    });

    // 180° meridyenini geçen sınırlar (Rusya, Fiji) haritayı boydan boya kesen çizgiye dönüşmesin
    function joinAtDateLine(ring) {
        const longitudes = ring.map(point => point[0]);
        if (Math.max(...longitudes) - Math.min(...longitudes) <= 180) return;
        ring.forEach(point => { if (point[0] < 0) point[0] += 360; });
    }

    // Zemin, API anahtarı gerektirmeyen Natural Earth ülke sınırlarıdır (karo servisi kullanılmaz)
    function loadMapAssets() {
        if (!mapState.loading) {
            document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css' }));
            mapState.loading = Promise.all([
                fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json').then(response => response.json()),
                loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'),
                loadScript('https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js')
            ]).then(([world]) => {
                const countries = window.topojson.feature(world, world.objects.countries);
                countries.features = countries.features.filter(country => country.id !== '010'); // Antarktika
                countries.features.forEach(({ geometry }) => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
                    .forEach(polygon => polygon.forEach(joinAtDateLine)));
                return countries;
            });
        }
        return mapState.loading;
    }

    async function drawMap(items) {
        let countries;
        try { countries = await loadMapAssets(); } catch (_) {
            $('conflictMap').innerHTML = message('fa-map', t('Harita yüklenemedi. Bölge bilgileri aşağıdaki kartlarda.'));
            return;
        }
        const L = window.L;
        if (!mapState.map) {
            mapState.map = L.map('conflictMap', { scrollWheelZoom: false, minZoom: 1, maxZoom: 7 }).setView([25, 25], 2);
            L.geoJSON(countries, { interactive: false, style: { color: '#334155', weight: .8, fillColor: '#111c30', fillOpacity: 1 }, attribution: 'Natural Earth' }).addTo(mapState.map);
            mapState.layer = L.layerGroup().addTo(mapState.map);
        }
        mapState.map.invalidateSize();
        mapState.layer.clearLayers();
        mapState.markers = {};
        items.filter(hasCoordinates).forEach(zone => {
            const color = MAP_COLORS[zone.status];
            mapState.markers[zone.id] = L.circleMarker([zone.latitude, zone.longitude], { radius: 7, color, weight: 2, fillColor: color, fillOpacity: .35 })
                .bindPopup(`<strong>${escapeHtml(zone.name)}</strong><br>${escapeHtml(t(LABELS.conflictStatus[zone.status]))}<br>${escapeHtml(zone.parties)}`)
                .on('click', () => selectZone(zone.id, { reveal: true }))
                .addTo(mapState.layer);
        });
    }

    function highlightCard(id) {
        document.querySelectorAll('.conflict-card.focused').forEach(card => card.classList.remove('focused'));
        $(`conflict-${id}`)?.classList.add('focused');
    }

    function focusZone(id) {
        const marker = mapState.markers[id];
        if (!marker) return;
        selectZone(id);
        $('conflictMap').scrollIntoView({ behavior: 'smooth', block: 'center' });
        mapState.map.setView(marker.getLatLng(), 5);
        marker.openPopup();
    }

    // Kayıtların tamamı bir kez indirilir; arama, filtre ve sayfalama tarayıcıda çalışır
    const state = {
        news: { items: null, filtered: [], page: 1 },
        deals: { items: null, filtered: [], page: 1 },
        conflicts: { items: null, filtered: [], page: 1 }
    };
    const same = values => unique(values).map(value => [value, value]);

    const TABS = {
        news: {
            url: '/api/news', list: 'newsList', pager: 'newsPager', size: 18, empty: 'Bu filtrelere uyan haber yok.', render: renderNews,
            search: item => [item.title, item.summary, item.content, item.sourceName, item.countryCode && countryName(item.countryCode)],
            filters: { category: item => item.category, country: item => item.countryCode, severity: item => item.severityLevel },
            options: items => ({
                category: [t('Tüm kategoriler'), translated(LABELS.category)],
                country: [t('Tüm ülkeler'), unique(items.map(item => item.countryCode)).map(code => [code, countryName(code)]).sort((a, b) => a[1].localeCompare(b[1], locale()))],
                severity: [t('Tüm önem dereceleri'), translated(LABELS.severity)]
            })
        },
        deals: {
            url: '/api/arms-deals', list: 'dealList', pager: 'dealPager', size: 20, empty: 'Bu filtrelere uyan silah alımı yok.', render: renderDeals, after: renderDealStats,
            search: deal => [deal.systemName, deal.category, deal.buyerCountry, deal.sellerCountry, deal.notes],
            filters: { buyer: deal => deal.buyerCountry, seller: deal => deal.sellerCountry, category: deal => deal.category, status: deal => deal.status },
            options: items => ({
                buyer: [t('Tüm alıcılar'), same(items.map(deal => deal.buyerCountry))],
                seller: [t('Tüm satıcılar'), same(items.map(deal => deal.sellerCountry))],
                category: [t('Tüm sistemler'), same(items.map(deal => deal.category))],
                status: [t('Tüm durumlar'), translated(LABELS.dealStatus)]
            })
        },
        conflicts: {
            url: '/api/conflicts', list: 'conflictList', pager: 'conflictPager', size: 18, empty: 'Bu filtrelere uyan çatışma bölgesi yok.', render: renderConflicts, after: drawMap,
            search: zone => [zone.name, zone.region, zone.parties, zone.frontlineSummary],
            filters: { region: zone => zone.region, status: zone => zone.status },
            // Kartlar bölgeye göre gruplandığından aynı bölge ardışık sayfalarda kalmalı; bölge içinde en güncel önce gelir
            sort: (a, b) => a.region.localeCompare(b.region, 'tr'),
            options: items => ({
                region: [t('Tüm bölgeler'), same(items.map(zone => zone.region))],
                status: [t('Tüm durumlar'), translated(LABELS.conflictStatus)]
            })
        }
    };

    const formOf = key => document.querySelector(`[data-filters="${key}"]`);

    function pagerHtml(key, page, pages, total) {
        if (!total) return '';
        const size = TABS[key].size;
        const button = (target, label, attributes = '') => `<button type="button" class="nc-page" data-page="${target}" data-page-tab="${key}" ${attributes}>${label}</button>`;
        const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter(number => number >= 1 && number <= pages);
        const numbers = shown.map((number, i) => `${i && number - shown[i - 1] > 1 ? '<span class="text-slate-600 px-1">…</span>' : ''}${button(number, number, `aria-label="${t('Sayfa {page}', { page: number })}"${number === page ? ' aria-current="page"' : ''}`)}`).join('');
        return `<div class="flex flex-wrap items-center justify-between gap-3">
            <span class="text-[11px] font-mono text-slate-500">${(page - 1) * size + 1}–${Math.min(page * size, total)} / ${t('{count} kayıt', { count: total })}</span>
            ${pages > 1 ? `<div class="flex flex-wrap items-center gap-1.5">${button(page - 1, '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i>', `aria-label="${t('Önceki sayfa')}"${page === 1 ? ' disabled' : ''}`)}${numbers}${button(page + 1, '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>', `aria-label="${t('Sonraki sayfa')}"${page === pages ? ' disabled' : ''}`)}</div>` : ''}
        </div>`;
    }

    function renderPage(key, page) {
        const tab = TABS[key];
        const data = state[key];
        const pages = Math.max(1, Math.ceil(data.filtered.length / tab.size));
        data.page = Math.min(Math.max(1, page), pages);
        const items = data.filtered.slice((data.page - 1) * tab.size, data.page * tab.size);
        $(tab.list).innerHTML = items.length ? tab.render(items) : message('fa-magnifying-glass', t(tab.empty));
        $(tab.pager).innerHTML = pagerHtml(key, data.page, pages, data.filtered.length);
    }

    /** Filtre seçenekleri ve arama dizini görünen dile bağlıdır; seçili değerler korunur. */
    function prepare(key) {
        const tab = TABS[key];
        const data = state[key];
        data.index = new Map(data.items.map(item => [item, tab.search(item).map(fold).join('\n')]));
        Object.entries(tab.options(data.items)).forEach(([name, [all, entries]]) => {
            const select = formOf(key).elements[name];
            const chosen = select.value;
            select.innerHTML = `<option value="">${all}</option>${entries.map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('')}`;
            select.value = chosen;
        });
    }

    function applyFilters(key, page = 1) {
        const tab = TABS[key];
        const data = state[key];
        if (!data.items) return;
        const values = Object.fromEntries(new FormData(formOf(key)));
        const query = fold(values.q);
        data.filtered = data.items.filter(item => (!query || data.index.get(item).includes(query))
            && Object.entries(tab.filters).every(([name, read]) => !values[name] || read(item) === values[name]));
        renderPage(key, page);
        tab.after?.(data.filtered);
    }

    async function load(key) {
        const tab = TABS[key];
        const data = state[key];
        if (data.loading) return;
        data.loading = true;
        $(tab.list).innerHTML = message('fa-satellite-dish', t('Veriler yükleniyor...'));
        $(tab.pager).innerHTML = '';
        try {
            const items = await window.WwApi.request(tab.url);
            if (tab.sort) items.sort(tab.sort);
            data.items = items;
            prepare(key);
            applyFilters(key);
        } catch (error) {
            $(tab.list).innerHTML = message('fa-triangle-exclamation', `${t('Veriler alınamadı.')} ${error.message}`, key);
        } finally {
            data.loading = false;
        }
    }

    // --- Savaşçı'ya Sor ---
    const warrior = { zone: null, request: null, result: null, render: null };
    const ENGINES = { OPENAI: 'OpenAI', GEMINI: 'Gemini', BUILT_IN: 'Yerleşik analiz motoru' };

    /** Çizim işlevi saklanır; dil değişince aynı içerik yeni dilde yeniden çizilir. */
    function showWarrior(render) {
        warrior.render = render;
        $('warriorResult').innerHTML = render();
    }

    /** Kartı, haritayı ve paneldeki seçiciyi aynı çatışmaya getirir. */
    function selectZone(id, { reveal = false } = {}) {
        const zone = state.conflicts.items?.find(item => item.id === Number(id));
        if (!zone) return;
        const changed = warrior.zone?.id !== zone.id;
        warrior.zone = zone;
        if (reveal) {
            const index = state.conflicts.filtered.indexOf(zone);
            const page = Math.floor(index / TABS.conflicts.size) + 1;
            if (index >= 0 && page !== state.conflicts.page) renderPage('conflicts', page);
        }
        highlightCard(zone.id);
        $('zoneSearch').value = zone.name;
        if (changed) {
            warrior.request?.abort();
            $('warriorAsk').disabled = false;
            showWarrior(() => `<p class="text-xs text-slate-400"><i class="fa-solid fa-crosshairs text-amber-400 mr-1.5" aria-hidden="true"></i>${t('Hedef: {name}. Analiz için “Savaşçı\'ya Sor” düğmesine bas.', { name: `<strong class="text-slate-100">${escapeHtml(zone.name)}</strong>` })}</p>`);
        }
    }

    const warriorNotice = (icon, text) => `<p role="status" class="border border-rose-500/40 bg-rose-500/10 text-rose-200 rounded-xl px-4 py-3 text-xs"><i class="fa-solid ${icon} mr-1.5" aria-hidden="true"></i>${escapeHtml(text)}</p>`;

    function warriorHtml(result) {
        const icons = ['fa-calendar-day', 'fa-scale-unbalanced', 'fa-heart-crack', 'fa-chess-knight'];
        const answer = result.answer ? `<article class="lg:col-span-2 bg-sky-500/10 border border-sky-500/40 rounded-2xl p-4 sm:p-5">
                <h3 class="text-sm font-bold text-sky-200"><i class="fa-solid fa-comment-dots mr-2" aria-hidden="true"></i>${escapeHtml(result.question)}</h3>
                <p class="text-sm text-slate-200 leading-relaxed mt-3 whitespace-pre-line break-words">${escapeHtml(result.answer)}</p></article>` : '';
        const sections = result.sections.map((section, i) => `<article class="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5">
                <h3 class="text-sm font-bold text-amber-300"><i class="fa-solid ${icons[i]} mr-2" aria-hidden="true"></i>${i + 1}. ${escapeHtml(t(section.title))}</h3>
                <p class="text-sm text-slate-300 leading-relaxed mt-3 whitespace-pre-line break-words">${escapeHtml(section.body)}</p></article>`).join('');
        const news = result.relatedNews.length ? `<div class="mt-4"><h3 class="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-2">${t('Yararlanılan haberler')}</h3><ul class="space-y-1.5 text-xs text-slate-400">${result.relatedNews.map(item => {
            const url = safeUrl(item.sourceUrl);
            const text = `${escapeHtml(item.title)} <span class="text-slate-500">(${escapeHtml(item.sourceName || t('Kaynak belirtilmemiş'))}, ${formatDate(item.publishedAt)})</span>`;
            return `<li>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="hover:text-sky-200">${text}</a>` : text}</li>`;
        }).join('')}</ul></div>` : '';
        return `<div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div class="flex flex-wrap items-center gap-2 min-w-0"><strong class="text-sm">${escapeHtml(result.conflictName)}</strong>${badge(result.status, LABELS.conflictStatus)}<span class="text-[10px] font-mono text-slate-500">${t(ENGINES[result.engine] || '')}</span></div>
                <button type="button" data-copy-analysis class="px-3 py-2 border border-slate-700 bg-slate-800/60 hover:bg-slate-800 rounded-xl text-[11px] font-bold"><i class="fa-solid fa-copy mr-1.5" aria-hidden="true"></i><span>${t('Analizi kopyala')}</span></button>
            </div>
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${answer}${sections}</div>${news}`;
    }

    const analysisText = result => [
        `${t('SAVAŞÇI ANALİZİ')}: ${result.conflictName}`,
        ...(result.answer ? [`${t('Soru')}: ${result.question}\n${result.answer}`] : []),
        ...result.sections.map((section, i) => `${i + 1}. ${t(section.title)}\n${section.body}`),
        ...(result.relatedNews.length ? [`${t('Yararlanılan haberler')}:\n${result.relatedNews.map(item => `- ${item.title}${item.sourceUrl ? ` (${item.sourceUrl})` : ''}`).join('\n')}`] : [])
    ].join('\n\n');

    async function askWarrior() {
        if (!warrior.zone) {
            showWarrior(() => warriorNotice('fa-circle-exclamation', t('Önce analiz edilecek çatışmayı seç.')));
            $('zoneSearch').focus();
            return;
        }
        warrior.request?.abort();
        const controller = warrior.request = new AbortController();
        $('warriorAsk').disabled = true;
        const { name } = warrior.zone;
        showWarrior(() => `<div role="status" class="flex items-center gap-3 border border-slate-800 bg-slate-950/60 rounded-2xl px-4 py-4 text-xs text-slate-300"><i class="fa-solid fa-person-military-rifle text-amber-400 text-lg" aria-hidden="true"></i><span>${t('Savaşçı, {name} verilerini inceliyor', { name: escapeHtml(name) })}</span><span class="flex gap-1" aria-hidden="true"><span class="warrior-dot"></span><span class="warrior-dot"></span><span class="warrior-dot"></span></span></div>`);
        try {
            const result = await window.WwApi.request('/api/ai/ask-warrior', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 60000, signal: controller.signal,
                body: JSON.stringify({ conflictId: warrior.zone.id, userQuestion: $('warriorQuestion').value.trim() || null })
            });
            if (controller !== warrior.request || controller.signal.aborted) return;
            warrior.result = result;
            showWarrior(() => warriorHtml(result));
        } catch (error) {
            if (controller !== warrior.request || controller.signal.aborted) return;
            showWarrior(() => warriorNotice('fa-triangle-exclamation', `${t('Analiz alınamadı.')} ${error.message}`));
        }
        $('warriorAsk').disabled = false;
    }

    async function copyAnalysis(button) {
        const text = analysisText(warrior.result);
        let copied = true;
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            // HTTP üzerinden açılan sayfada Clipboard API bulunmaz
            const area = Object.assign(document.createElement('textarea'), { value: text });
            area.style.cssText = 'position:fixed;opacity:0';
            document.body.append(area);
            area.select();
            copied = document.execCommand('copy');
            area.remove();
        }
        const label = button.querySelector('span');
        label.textContent = copied ? t('Kopyalandı') : t('Kopyalanamadı');
        setTimeout(() => { label.textContent = t('Analizi kopyala'); }, 2000);
    }

    // Aranabilir çatışma seçici
    const picker = { matches: [], active: -1 };

    function closePicker() {
        $('zoneOptions').hidden = true;
        $('zoneSearch').setAttribute('aria-expanded', 'false');
        $('zoneSearch').removeAttribute('aria-activedescendant');
        picker.active = -1;
    }

    function openPicker(query) {
        const needle = fold(query);
        // Adı aranan sözcükle başlayanlar, sonra adında geçenler, en son taraf veya bölgesi eşleşenler
        const rank = zone => { const at = fold(zone.name).indexOf(needle); return at === 0 ? 0 : at > 0 ? 1 : 2; };
        picker.matches = (state.conflicts.items || [])
            .filter(zone => !needle || fold(`${zone.name} ${zone.parties} ${zone.region}`).includes(needle))
            .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'tr'));
        picker.active = -1;
        $('zoneOptions').innerHTML = picker.matches.map((zone, i) => `<div role="option" id="zone-option-${i}" data-zone-option="${zone.id}" aria-selected="false" class="px-3 py-2.5 cursor-pointer border-b border-slate-800/60 last:border-0"><span class="font-bold">${escapeHtml(zone.name)}</span><span class="block text-[10px] text-slate-500 mt-0.5">${escapeHtml(zone.region)} · ${escapeHtml(t(LABELS.conflictStatus[zone.status]))}</span></div>`).join('')
            || `<div class="px-3 py-3 text-slate-500">${t('Eşleşen çatışma yok.')}</div>`;
        $('zoneOptions').hidden = false;
        $('zoneSearch').setAttribute('aria-expanded', 'true');
    }

    function movePicker(step) {
        if ($('zoneOptions').hidden) openPicker('');
        if (!picker.matches.length) return;
        picker.active = (picker.active + step + picker.matches.length) % picker.matches.length;
        [...$('zoneOptions').children].forEach((option, i) => option.setAttribute('aria-selected', i === picker.active));
        $('zoneSearch').setAttribute('aria-activedescendant', `zone-option-${picker.active}`);
        $(`zone-option-${picker.active}`).scrollIntoView({ block: 'nearest' });
    }

    function pickZone(id) {
        closePicker();
        selectZone(id, { reveal: true });
    }

    $('zoneSearch').addEventListener('focus', event => { event.target.select(); openPicker(''); });
    $('zoneSearch').addEventListener('input', event => openPicker(event.target.value));
    $('zoneSearch').addEventListener('blur', () => {
        closePicker();
        $('zoneSearch').value = warrior.zone?.name || '';
    });
    $('zoneSearch').addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); movePicker(event.key === 'ArrowDown' ? 1 : -1); }
        else if (event.key === 'Escape') closePicker();
        else if (event.key === 'Enter' && !$('zoneOptions').hidden) {
            event.preventDefault();
            const zone = picker.matches[Math.max(picker.active, 0)];
            if (zone) pickZone(zone.id);
        }
    });
    // Alan odağı kaybetmeden önce seçim yapılabilsin diye varsayılan odak değişimi engellenir
    $('zoneOptions').addEventListener('mousedown', event => event.preventDefault());
    $('warriorForm').addEventListener('submit', event => { event.preventDefault(); askWarrior(); });

    function openTab(key) {
        document.querySelectorAll('[data-tab]').forEach(button => {
            const active = button.dataset.tab === key;
            button.classList.toggle('active', active);
            button.setAttribute('aria-selected', active);
            $(`panel-${button.dataset.tab}`).hidden = !active;
        });
        if (!state[key].items) load(key);
        else if (key === 'conflicts') mapState.map?.invalidateSize();
    }

    const tabFromHash = () => TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'news';

    document.addEventListener('click', event => {
        const hit = selector => event.target.closest(selector);
        const tab = hit('[data-tab]');
        if (tab) { history.replaceState(null, '', `#${tab.dataset.tab}`); openTab(tab.dataset.tab); return; }
        const page = hit('[data-page]');
        if (page) {
            const key = page.dataset.pageTab;
            renderPage(key, Number(page.dataset.page));
            formOf(key).scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
        const retry = hit('[data-retry]');
        if (retry) { load(retry.dataset.retry); return; }
        const option = hit('[data-zone-option]');
        if (option) { pickZone(option.dataset.zoneOption); return; }
        const copy = hit('[data-copy-analysis]');
        if (copy) { copyAnalysis(copy); return; }
        const focus = hit('[data-focus-zone]');
        if (focus) { focusZone(focus.dataset.focusZone); return; }
        const ask = hit('[data-ask-zone]');
        if (ask) {
            selectZone(ask.dataset.askZone);
            $('warriorPanel').scrollIntoView({ block: 'start' }); // liste uzun olduğundan yumuşak kaydırma saniyeler sürer
            askWarrior();
            return;
        }
        const card = hit('[data-select-zone]');
        if (card) selectZone(card.dataset.selectZone);
    });
    document.querySelectorAll('[data-filters]').forEach(form => {
        form.addEventListener('submit', event => event.preventDefault());
        form.addEventListener('input', () => applyFilters(form.dataset.filters));
    });
    window.addEventListener('ww:langchange', () => {
        Object.keys(TABS).filter(key => state[key].items).forEach(key => {
            prepare(key);
            applyFilters(key, state[key].page);
        });
        if (warrior.render) $('warriorResult').innerHTML = warrior.render();
        closePicker();
    });
    window.addEventListener('hashchange', () => openTab(tabFromHash()));
    openTab(tabFromHash());
})();
