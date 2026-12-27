/*
 * Savaşçı: her sayfanın sağ alt köşesindeki 3D muhafız ve komuta paneli.
 * Muhafızın çizimi warrior-guard.js içindedir.
 * Analizler /api/ai/warrior-chat uç noktasından gelir. i18n.js, api-client.js ve warrior-guard.js bu dosyadan önce yüklenmelidir.
 */
(() => {
    'use strict';

    // tag: rapor ve ileti dizisinde kalan metin; dil değişince yerinde çevrilir
    const { t, tag } = window.WwI18n;
    const locale = () => window.WwI18n.locale;

    const MODES = {
        COMPARE: {
            tab: 'Güç', icon: 'fa-scale-balanced', invite: 'Hangi ülke daha güçlü? Bana sor.',
            placeholder: 'Örn. Türkiye mi Yunanistan mı güçlü?',
            chips: ['Hangi ülke daha güçlü?', 'Türkiye ile Yunanistan', 'ABD ile Çin', 'Hindistan ile Pakistan']
        },
        NEWS_BRIEF: {
            tab: 'Haberler', icon: 'fa-bolt', invite: 'Son gelişmeleri anlatayım.',
            placeholder: 'Ülke veya konu yaz, özetleyeyim',
            chips: ['Türkiye', 'Ukrayna', 'İsrail', 'ABD']
        },
        ARMS_BRIEF: {
            tab: 'Alımlar', icon: 'fa-file-signature', invite: 'Küresel silah alımlarını özetleyeyim.',
            placeholder: 'Ülke veya sistem yaz, özetleyeyim',
            chips: ['Türkiye', 'Polonya', 'Suudi Arabistan', 'F-35']
        },
        CONFLICT: {
            tab: 'Savaşlar', icon: 'fa-crosshairs', invite: 'Savaşların son durumunu sor.',
            placeholder: 'Bu savaş hakkında ek soru sor...', chips: []
        }
    };
    const PAGE_TABS = { news: 'NEWS_BRIEF', deals: 'ARMS_BRIEF', conflicts: 'CONFLICT' };
    const ENGINES = { OPENAI: 'OpenAI', GEMINI: 'Gemini', BUILT_IN: 'Yerleşik analiz motoru' };
    const STATUSES = {
        ACTIVE: ['Aktif çatışma', 'rose'], ESCALATING: ['Tırmanıyor', 'amber'], CEASEFIRE: ['Ateşkes', 'emerald'],
        FROZEN: ['Donmuş', 'sky'], REGIONAL_TENSION: ['Gerilim', 'slate']
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const safeUrl = value => /^https?:\/\//i.test(value || '') ? value : '';
    const icon = name => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
    const formatDate = value => value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    // Sunucudaki SearchText.fold ile aynı kural
    const fold = value => String(value ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replaceAll('ı', 'i').trim();

    // =====================================================================
    // Arayüz iskeleti
    // =====================================================================

    const root = document.createElement('div');
    root.className = 'wr';
    root.innerHTML = `
        <div class="wr-dock">
            <div class="wr-pill">
                <button type="button" class="wr-pill-text" data-wr="open"></button>
                <button type="button" class="wr-pill-close" data-wr="hide-pill" aria-label="Davet balonunu gizle">${icon('fa-xmark')}</button>
            </div>
            <button type="button" class="wr-launch" data-wr="open" aria-haspopup="dialog" aria-expanded="false">
                <span class="wr-stage"><span class="wr-radar"><i></i><i></i><i></i><i></i></span></span>
            </button>
        </div>
        <section class="wr-panel" role="dialog" aria-labelledby="wr-title" tabindex="-1" hidden>
            <header class="wr-head">
                <div class="wr-head-text"><h2 id="wr-title" class="wr-title">Savaşçı</h2><p class="wr-status" data-ref="status">Komuta paneli hazır</p></div>
                <button type="button" class="wr-icon-button" data-wr="close" aria-label="Savaşçı panelini kapat">${icon('fa-xmark')}</button>
            </header>
            <div class="wr-modes" role="tablist" aria-label="Analiz modu">${Object.entries(MODES).map(([key, mode]) =>
                `<button type="button" role="tab" class="wr-mode" id="wr-tab-${key}" data-wr-mode="${key}" aria-controls="wr-view-${key}">${icon(mode.icon)}<span>${mode.tab}</span></button>`).join('')}</div>
            <div class="wr-body" data-ref="body">${Object.keys(MODES).map(key =>
                `<div role="tabpanel" id="wr-view-${key}" aria-labelledby="wr-tab-${key}" hidden><div data-ref="${key}-top"></div><div class="wr-thread" data-ref="${key}-thread"></div></div>`).join('')}</div>
            <form class="wr-ask" data-ref="ask">
                <input class="wr-field" data-ref="question" type="text" maxlength="500" autocomplete="off" enterkeyhint="send">
                <button type="submit" class="wr-send" aria-label="Savaşçı'ya gönder">${icon('fa-paper-plane')}</button>
            </form>
            <p class="wr-sr" role="status" data-ref="announce"></p>
        </section>`;
    window.WwI18n.bind(root);

    const find = selector => root.querySelector(selector);
    const ref = name => find(`[data-ref="${name}"]`);
    const panel = find('.wr-panel');
    const launch = find('.wr-launch');
    const stage = find('.wr-stage');
    const body = ref('body');

    const ui = { open: false, mode: 'COMPARE', hover: false, countries: null, zones: null, zone: null, pair: '' };
    /** Her modun süren isteği, yazma animasyonu ve kopyalanacak metni ayrıdır; mod değişince kaybolmaz. */
    const views = Object.fromEntries(Object.keys(MODES).map(key => [key, { request: null, typing: null, log: [], started: false }]));
    let guard;

    function refreshActivity() {
        const { request, typing } = views[ui.mode];
        const busy = Boolean(request || typing);
        root.dataset.busy = busy;
        guard?.setEnergy(busy || ui.hover ? 1 : 0);
        ref('status').textContent = request ? t('Kayıtlar inceleniyor') : typing ? t('Rapor yazılıyor') : t('Komuta paneli hazır');
        find('.wr-send').disabled = Boolean(request);
    }

    // =====================================================================
    // Rapor çizimi
    // =====================================================================

    const LABELLED = /^([^:.\n]{2,60}): ([\s\S]+)$/;

    function labelled(text) {
        const match = LABELLED.exec(text);
        return match ? `<strong>${tag(match[1])}:</strong> ${escapeHtml(match[2])}` : escapeHtml(text);
    }

    /** Sunucunun düz metnini paragraf, madde ve (tamamı "Başlık: değer" ise) tabloya çevirir. */
    function prose(text, asTable = false) {
        const blocks = String(text ?? '').trim().split(/\n{2,}/);
        if (asTable && blocks.length > 1 && blocks.every(block => LABELLED.test(block))) {
            return `<dl class="wr-rows wr-prose">${blocks.map(block => {
                const [, label, value] = LABELLED.exec(block);
                return `<div data-block><dt>${tag(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
            }).join('')}</dl>`;
        }
        const html = blocks.map(block => {
            let out = '', items = '';
            const flush = () => { if (items) out += `<ul>${items}</ul>`; items = ''; };
            block.split('\n').forEach(line => {
                if (line.startsWith('• ')) items += `<li data-block>${labelled(line.slice(2))}</li>`;
                else if (line.trim()) { flush(); out += `<p data-block>${labelled(line)}</p>`; }
            });
            flush();
            return out;
        }).join('');
        return `<div class="wr-prose">${html}</div>`;
    }

    function comparisonHtml({ country1, country2, rows }) {
        const flag = side => /^[a-z]{2}$/i.test(side.flagCode || '') ? `<img src="https://flagcdn.com/w40/${side.flagCode.toLowerCase()}.png" alt="">` : '';
        const side = (country, n) => `<div class="wr-side${n}">${flag(country)}<strong>${escapeHtml(country.name)}</strong><small>${tag('Sıra {rank}', { rank: country.rank })}</small></div>`;
        const value = (row, n) => `<b class="${row.leader === n ? `wr-lead${n}` : ''}">${row.unit}${row[`value${n}`].toLocaleString(locale())}${row.leader === n ? `<span class="wr-sr"> (${tag('önde')})</span>` : ''}</b>`;
        return `<div class="wr-versus"><div class="wr-sides">${side(country1, 1)}${side(country2, 2)}</div><ul>${rows.map(row => {
            const total = row.value1 + row.value2;
            const share = total ? row.value1 / total * 100 : 50;
            return `<li><div class="wr-row">${value(row, 1)}<span>${tag(row.label)}</span>${value(row, 2)}</div>
                <div class="wr-bar" aria-hidden="true"><i class="${row.leader === 1 ? 'wr-on' : ''}" style="width:${share}%"></i><i class="${row.leader === 2 ? 'wr-on' : ''}" style="width:${100 - share}%"></i></div></li>`;
        }).join('')}</ul></div>`;
    }

    function cardsHtml(cards) {
        return `<div class="wr-cards">${cards.map(card => {
            const url = safeUrl(card.sourceUrl);
            const source = card.source ? url
                ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${tag('Kaynak')}: ${escapeHtml(card.source)}</a>`
                : `<p>${tag('Kaynak')}: ${escapeHtml(card.source)}</p>` : '';
            return `<article class="wr-card" data-tone="${escapeHtml(card.tone)}"><div class="wr-card-top"><span class="wr-badge">${tag(card.badge)}</span><span>${formatDate(card.date)}</span></div>
                <h4>${escapeHtml(card.title)}</h4><p class="wr-card-label">${escapeHtml(card.label)}</p>${card.body ? `<p>${escapeHtml(card.body)}</p>` : ''}${source}</article>`;
        }).join('')}</div>`;
    }

    function sourcesHtml(news) {
        if (!news.length) return '';
        return `<details class="wr-sources"><summary>${tag('Yararlanılan haberler')} (${news.length})</summary><ul>${news.map(item => {
            const url = safeUrl(item.sourceUrl);
            const text = `${escapeHtml(item.title)} (${escapeHtml(item.sourceName || t('kaynak belirtilmemiş'))}, ${formatDate(item.publishedAt)})`;
            return `<li>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text}</li>`;
        }).join('')}</ul></details>`;
    }

    /** "Önde Olduğu Başlıklar: Türkiye" gibi başlıklarda yalnızca sabit bölüm çevrilir. */
    const splitTitle = title => (/^([^:]+)(: .+)?$/s.exec(title) || [null, title]).slice(1);
    const titleHtml = title => { const [label, rest = ''] = splitTitle(title); return tag(label) + escapeHtml(rest); };
    const titleText = title => { const [label, rest = ''] = splitTitle(title); return t(label) + rest; };

    function reportHtml(result) {
        const numbered = result.mode === 'CONFLICT';
        const sections = result.sections.map((section, i) => `<section class="wr-section" data-block><h4>${numbered ? `${i + 1}. ` : ''}${titleHtml(section.title)}</h4>
            <div data-type>${prose(section.body, numbered && i === 2)}</div></section>`);
        const facts = result.facts.length ? `<dl class="wr-rows wr-facts">${result.facts.map(fact => `<div><dt>${tag(fact.label)}</dt><dd>${tag(fact.value)}</dd></div>`).join('')}</dl>` : '';
        const cards = result.cards.length ? cardsHtml(result.cards) : '';
        return `<article class="wr-report">
            <div class="wr-report-head"><div>${numbered ? '' : `<h3>${titleHtml(result.title)}</h3>`}<small>${tag(ENGINES[result.engine] || '')}</small></div>
                <button type="button" class="wr-button wr-skip" data-wr="skip" hidden>${tag('Yazmayı atla')}</button></div>
            ${facts}${result.comparison ? comparisonHtml(result.comparison) : ''}
            ${sections[0]}${cards}${sections.slice(1).join('')}${sourcesHtml(result.relatedNews)}
            <div><button type="button" class="wr-button" data-wr="copy">${icon('fa-copy')}${tag('Raporu Kopyala')}</button></div>
        </article>`;
    }

    function reportText(result) {
        const rows = result.comparison?.rows.map(row => `${t(row.label)}: ${row.unit}${row.value1.toLocaleString(locale())} / ${row.unit}${row.value2.toLocaleString(locale())}`);
        return [
            `${t('SAVAŞÇI RAPORU')}: ${titleText(result.title)}`,
            ...(result.facts.length ? [result.facts.map(fact => `${t(fact.label)}: ${t(fact.value)}`).join('\n')] : []),
            ...(rows ? [`${result.comparison.country1.name} / ${result.comparison.country2.name}\n${rows.join('\n')}`] : []),
            ...result.sections.map((section, i) => `${result.mode === 'CONFLICT' ? `${i + 1}. ` : ''}${titleText(section.title)}\n${section.body}`),
            ...(result.cards.length ? [result.cards.map(card => `- ${card.title} (${card.label}, ${formatDate(card.date)})${card.sourceUrl ? ` ${card.sourceUrl}` : ''}`).join('\n')] : []),
            ...(result.relatedNews.length ? [`${t('Yararlanılan haberler')}:\n${result.relatedNews.map(item => `- ${item.title}${item.sourceUrl ? ` (${item.sourceUrl})` : ''}`).join('\n')}`] : [])
        ].join('\n\n');
    }

    /** [data-type] altındaki metni sırayla yazar. Ekran okuyucuya yazım bitince tek duyuru yapılır. */
    function typeInto(entry, key) {
        const view = views[key];
        const skip = entry.querySelector('.wr-skip');
        const nodes = [];
        entry.querySelectorAll('[data-type]').forEach(area => {
            const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                if (node.data.trim()) nodes.push({ node, text: node.data, blocks: [] });
            }
        });
        // Blok, içindeki ilk harf yazılana kadar gizlidir
        nodes.forEach(item => {
            for (let el = item.node.parentElement; el && el !== entry; el = el.parentElement) if (el.matches('[data-block]')) item.blocks.push(el);
        });
        const total = nodes.reduce((sum, item) => sum + item.text.length, 0);
        const finish = () => {
            clearInterval(timer);
            nodes.forEach(item => { item.node.data = item.text; item.blocks.forEach(block => block.classList.remove('wr-wait', 'wr-caret')); });
            if (skip) skip.hidden = true;
            entry.removeAttribute('aria-busy');
            view.typing = null;
            ref('announce').textContent = t('Savaşçı yanıtı hazır.');
            refreshActivity();
        };
        let timer = 0;
        if (reducedMotion.matches || !total) { finish(); return; }

        nodes.forEach(item => { item.node.data = ''; item.blocks.forEach(block => block.classList.add('wr-wait')); });
        entry.setAttribute('aria-busy', 'true');
        if (skip) skip.hidden = false;
        view.typing = { finish };
        const duration = Math.min(9000, Math.max(900, total * 8));
        const started = performance.now();
        let index = 0, before = 0;
        timer = setInterval(() => {
            const target = Math.min(total, Math.ceil((performance.now() - started) / duration * total));
            while (index < nodes.length) {
                const item = nodes[index];
                item.blocks.forEach(block => block.classList.remove('wr-wait'));
                item.node.data = item.text.slice(0, target - before);
                const block = item.blocks[0];
                if (target - before < item.text.length) { block?.classList.add('wr-caret'); return; }
                block?.classList.remove('wr-caret');
                before += item.text.length;
                index++;
            }
            finish();
        }, 30);
        refreshActivity();
    }

    // =====================================================================
    // İstekler
    // =====================================================================

    function append(key, html) {
        const thread = ref(`${key}-thread`);
        const entry = document.createElement('div');
        entry.className = 'wr-thread';
        entry.innerHTML = html;
        thread.append(entry);
        return entry;
    }

    function reveal(key, entry) {
        if (ui.mode === key) body.scrollTop += entry.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
    }

    function stop(key) {
        const view = views[key];
        view.request?.abort();
        view.request = null;
        view.typing?.finish();
    }

    /** @param fresh önceki yanıtlar silinip yeni rapor mu gösterilsin */
    async function ask(key, { fresh = false, ...fields } = {}) {
        const view = views[key];
        const question = fields.userQuestion;
        const { shown = question, ...payload } = fields;
        stop(key);
        if (fresh) ref(`${key}-thread`).replaceChildren();
        const controller = view.request = new AbortController();
        const entry = append(key, `${question ? `<p class="wr-me">${escapeHtml(shown)}</p>` : ''}
            <div class="wr-loading"><span aria-hidden="true"><i></i><i></i><i></i></span>${tag('Savaşçı kayıtları inceliyor')}</div>`);
        const slot = entry.querySelector('.wr-loading');
        refreshActivity();
        if (question) reveal(key, entry);
        try {
            const result = await window.WwApi.request('/api/ai/warrior-chat', {
                method: 'POST', timeout: 60000, signal: controller.signal, body: JSON.stringify({ mode: key, ...payload })
            });
            if (view.request !== controller) return;
            view.request = null;
            slot.outerHTML = resultHtml(key, result, fresh, shown);
            typeInto(entry, key);
            if (question) reveal(key, entry); // sorusuz raporda seçiciler görünür kalır
        } catch (error) {
            if (view.request !== controller) { entry.remove(); return; }
            view.request = null;
            slot.outerHTML = `<div class="wr-error" role="alert">${tag('Analiz alınamadı.')} ${escapeHtml(error.message)}<br><button type="button" class="wr-button">${tag('Tekrar dene')}</button></div>`;
            entry.querySelector('.wr-error button').addEventListener('click', () => { entry.remove(); ask(key, { fresh, ...fields }); });
        }
        refreshActivity();
    }

    /** Ek soruda yalnızca yanıt gösterilir; rapor, konusu değiştiyse ya da henüz yoksa eklenir. */
    function resultHtml(key, result, fresh, shown) {
        const view = views[key];
        let withReport = fresh || key === 'NEWS_BRIEF' || key === 'ARMS_BRIEF';
        if (key === 'COMPARE') {
            const pair = `${result.comparison.country1.id},${result.comparison.country2.id}`;
            withReport ||= pair !== ui.pair;
            ui.pair = pair;
            find('#wr-country1').value = result.comparison.country1.id;
            find('#wr-country2').value = result.comparison.country2.id;
        }
        const repeated = withReport && result.answer === result.sections[0].body;
        const answer = result.answer && !repeated ? `<div class="wr-answer" data-type>${prose(result.answer)}</div>` : '';
        if (withReport) view.log = [reportText(result)];
        if (answer) view.log.push(`${t('Soru')}: ${shown}\n${result.answer}`);
        return answer + (withReport ? reportHtml(result) : '');
    }

    async function copyReport(button) {
        const text = views[ui.mode].log.join('\n\n');
        let copied = true;
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            // HTTP üzerinden açılan sayfada Clipboard API bulunmaz
            const area = Object.assign(document.createElement('textarea'), { value: text });
            area.style.cssText = 'position:fixed;opacity:0';
            panel.append(area);
            area.select();
            copied = document.execCommand('copy');
            area.remove();
            button.focus();
        }
        const label = button.querySelector('span');
        label.textContent = copied ? t('Kopyalandı') : t('Kopyalanamadı');
        ref('announce').textContent = label.textContent;
        setTimeout(() => { label.textContent = t('Raporu Kopyala'); }, 2000);
    }

    // =====================================================================
    // Modlar
    // =====================================================================

    const chipsHtml = key => `<div class="wr-chips">${MODES[key].chips.map(text => `<button type="button" class="wr-chip" data-wr-chip="${escapeHtml(text)}">${tag(text)}</button>`).join('')}</div>`;

    function listError(key, title, detail, retry) {
        const box = document.createElement('div');
        box.className = 'wr-error';
        box.setAttribute('role', 'alert');
        box.innerHTML = `${tag(title)} ${escapeHtml(detail)}<br><button type="button" class="wr-button">${tag('Tekrar dene')}</button>`;
        box.querySelector('button').addEventListener('click', retry);
        ref(`${key}-top`).replaceChildren(box);
    }

    async function startCompare() {
        const select = n => `<div><label class="wr-label" for="wr-country${n}">${tag(n === 1 ? 'Ülke A' : 'Ülke B')}</label><select id="wr-country${n}" class="wr-field" data-wr-country><option value="" data-i18n="Yükleniyor">${t('Yükleniyor')}</option></select></div>`;
        ref('COMPARE-top').innerHTML = `<p class="wr-lead">${tag('İki ülke seç ya da sorunu yaz; envanterlerini başlık başlık karşılaştırayım.')}</p>
            <div class="wr-pair">${select(1)}<button type="button" class="wr-icon-button" data-wr="swap" aria-label="${t('Ülkelerin yerini değiştir')}">${icon('fa-right-left')}</button>${select(2)}</div>${chipsHtml('COMPARE')}`;
        try {
            ui.countries = (await window.WwApi.getCountries()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
        } catch (error) {
            listError('COMPARE', 'Ülke listesi alınamadı.', error.message, startCompare);
            return;
        }
        const options = `<option value="" data-i18n="Ülke seç">${t('Ülke seç')}</option>${ui.countries.map(country => `<option value="${escapeHtml(country.id)}">${escapeHtml(country.name)}</option>`).join('')}`;
        // Liste inerken gelen bir yanıt ikiliyi belirlemiş olabilir
        const pair = ui.pair.split(',');
        [1, 2].forEach(n => { find(`#wr-country${n}`).innerHTML = options; find(`#wr-country${n}`).value = pair[n - 1] || ''; });
    }

    const selectedPair = () => ({ country1Id: find('#wr-country1')?.value || null, country2Id: find('#wr-country2')?.value || null });

    function comparePair() {
        const pair = selectedPair();
        if (!pair.country1Id || !pair.country2Id) return;
        if (pair.country1Id === pair.country2Id) {
            stop('COMPARE');
            ref('COMPARE-thread').innerHTML = `<p class="wr-error" role="alert">${tag('Karşılaştırma için iki farklı ülke seç.')}</p>`;
            ui.pair = '';
            refreshActivity();
            return;
        }
        ask('COMPARE', { fresh: true, ...pair });
    }

    function startBrief(key) {
        ref(`${key}-top`).innerHTML = chipsHtml(key);
        ask(key, { fresh: true });
    }

    async function startConflict() {
        ref('CONFLICT-top').innerHTML = `<p class="wr-lead">${tag('Bir savaş seç; başlangıcını, nedenlerini, kayıpları ve olası senaryoları anlatayım.')}</p>
            <label class="wr-label" for="wr-zone-search">${tag('Savaş veya bölge ara')}</label>
            <input id="wr-zone-search" class="wr-field" type="search" placeholder="${t('Örn. Ukrayna, Sudan, Orta Doğu')}" autocomplete="off">
            <ul class="wr-zones" data-ref="zones"><li class="wr-zone">${tag('Yükleniyor')}</li></ul>`;
        if (!ui.zones) {
            try {
                const order = Object.keys(STATUSES);
                ui.zones = (await window.WwApi.request('/api/conflicts')).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
            } catch (error) {
                listError('CONFLICT', 'Savaş listesi alınamadı.', error.message, startConflict);
                return;
            }
        }
        if (!ui.zone) listZones('');
    }

    function listZones(query) {
        const needle = fold(query);
        const matches = ui.zones.filter(zone => !needle || fold(`${zone.name} ${zone.parties} ${zone.region}`).includes(needle));
        ref('zones').innerHTML = matches.map(zone => {
            const [label, tone] = STATUSES[zone.status] || [zone.status, 'slate'];
            return `<li><button type="button" class="wr-zone" data-wr-zone="${zone.id}" data-tone="${tone}"><span class="wr-dot"></span><span><strong>${escapeHtml(zone.name)}</strong><small>${escapeHtml(zone.region)}</small></span><span class="wr-zone-status">${tag(label)}</span></button></li>`;
        }).join('') || `<li class="wr-zone">${tag('Eşleşen savaş yok.')}</li>`;
    }

    function pickZone(id) {
        ui.zone = ui.zones.find(zone => zone.id === Number(id));
        ref('CONFLICT-top').innerHTML = `<div class="wr-target" data-tone="${STATUSES[ui.zone.status]?.[1] || 'slate'}"><span class="wr-dot"></span><strong>${escapeHtml(ui.zone.name)}</strong>
            <button type="button" class="wr-button" data-wr="change-zone">${tag('Değiştir')}</button></div>`;
        body.scrollTop = 0;
        refreshForm();
        ask('CONFLICT', { fresh: true, conflictId: ui.zone.id });
    }

    function changeZone() {
        stop('CONFLICT');
        ui.zone = null;
        ref('CONFLICT-thread').replaceChildren();
        refreshForm();
        refreshActivity();
        startConflict();
        find('#wr-zone-search').focus();
    }

    function refreshForm() {
        ref('ask').hidden = ui.mode === 'CONFLICT' && !ui.zone;
        ref('question').placeholder = t(MODES[ui.mode].placeholder);
        ref('question').setAttribute('aria-label', t(MODES[ui.mode].placeholder));
    }

    function refreshInvite() {
        const invite = t(MODES[ui.mode].invite);
        find('.wr-pill-text').textContent = invite;
        launch.setAttribute('aria-label', `${t("Savaşçı'yı aç.")} ${invite}`);
    }

    function setMode(key) {
        ui.mode = key;
        Object.keys(MODES).forEach(mode => {
            const active = mode === key;
            const tab = find(`#wr-tab-${mode}`);
            tab.setAttribute('aria-selected', active);
            tab.tabIndex = active ? 0 : -1;
            find(`#wr-view-${mode}`).hidden = !active;
        });
        refreshInvite();
        body.scrollTop = 0;
        refreshForm();
        refreshActivity();
        if (ui.open) startMode();
    }

    /** Verisi, mod ilk kez açıldığında istenir. */
    function startMode() {
        const view = views[ui.mode];
        if (view.started) return;
        view.started = true;
        if (ui.mode === 'COMPARE') startCompare();
        else if (ui.mode === 'CONFLICT') startConflict();
        else startBrief(ui.mode);
    }

    function openPanel() {
        ui.open = true;
        ui.hover = false;
        find('.wr-head').prepend(stage);
        find('.wr-dock').hidden = true;
        panel.hidden = false;
        launch.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('wr-lock');
        panel.focus({ preventScroll: true });
        startMode();
        refreshActivity();
    }

    function closePanel() {
        ui.open = false;
        views[ui.mode].typing?.finish();
        launch.append(stage);
        panel.hidden = true;
        find('.wr-dock').hidden = false;
        launch.setAttribute('aria-expanded', 'false');
        document.documentElement.classList.remove('wr-lock');
        launch.focus({ preventScroll: true });
        refreshActivity();
    }

    // =====================================================================
    // Olaylar
    // =====================================================================

    const ACTIONS = {
        open: openPanel,
        close: closePanel,
        'hide-pill': () => { find('.wr-pill').hidden = true; launch.focus({ preventScroll: true }); },
        skip: () => views[ui.mode].typing?.finish(),
        copy: copyReport,
        'change-zone': changeZone,
        swap: () => {
            const [a, b] = [find('#wr-country1'), find('#wr-country2')];
            [a.value, b.value] = [b.value, a.value];
            comparePair();
        }
    };

    root.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        // Panelin tıklamaları sayfanın kendi belge düzeyindeki dinleyicilerine karışmasın
        event.stopPropagation();
        if (button.dataset.wr) ACTIONS[button.dataset.wr](button);
        else if (button.dataset.wrMode) setMode(button.dataset.wrMode);
        else if (button.dataset.wrZone) pickZone(button.dataset.wrZone);
        else if ('wrChip' in button.dataset) submit(button.dataset.wrChip, button.textContent);
    });
    root.addEventListener('change', event => { if (event.target.matches('[data-wr-country]')) comparePair(); });
    root.addEventListener('input', event => { if (event.target.id === 'wr-zone-search' && ui.zones) listZones(event.target.value); });

    root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && ui.open) { event.stopPropagation(); closePanel(); return; }
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step && event.target.matches('.wr-mode')) {
            const keys = Object.keys(MODES);
            setMode(keys[(keys.indexOf(ui.mode) + step + keys.length) % keys.length]);
            find(`#wr-tab-${ui.mode}`).focus();
        }
        const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (move && event.target.matches('#wr-zone-search, .wr-zone')) {
            event.preventDefault();
            const stops = [find('#wr-zone-search'), ...root.querySelectorAll('button.wr-zone')];
            stops[stops.indexOf(event.target) + move]?.focus();
        }
    });

    /**
     * Sunucu ülke adlarını Türkçe tanır. İngilizce arayüzde yazılan ("Turkey") adlar gönderilmeden önce çevrilir;
     * kullanıcı kendi yazdığını görür.
     */
    const countryPairs = () => {
        const [english, turkish] = ['en', 'tr'].map(language => new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }));
        const pairs = [['USA', 'ABD'], ['UK', 'İngiltere'], ['Britain', 'İngiltere'], ['United States', 'ABD'], ['Turkey', 'Türkiye']];
        const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
        letters.forEach(a => letters.forEach(b => { if (english.of(a + b)) pairs.push([english.of(a + b), turkish.of(a + b)]); }));
        return pairs.sort((a, b) => b[0].length - a[0].length); // "South Sudan", "Sudan"dan önce denenir
    };
    function inTurkish(text) {
        if (window.WwI18n.lang !== 'en') return text;
        return countryPairs().reduce((result, [english, turkish]) => {
            const name = english.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return result.replace(new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, 'giu'), turkish);
        }, text);
    }

    function submit(text, shown = text) {
        const userQuestion = inTurkish(text.trim());
        if (!userQuestion || views[ui.mode].request) return;
        if (ui.mode === 'COMPARE') ask('COMPARE', { userQuestion, shown, ...distinctPair() });
        else if (ui.mode === 'CONFLICT') ask('CONFLICT', { userQuestion, shown, conflictId: ui.zone.id });
        else ask(ui.mode, { fresh: true, userQuestion, shown });
    }

    /** Aynı ülke iki kez seçiliyse soru yine de yanıtlansın. */
    function distinctPair() {
        const pair = selectedPair();
        return pair.country1Id === pair.country2Id ? { ...pair, country2Id: null } : pair;
    }

    ref('ask').addEventListener('submit', event => {
        event.preventDefault();
        const input = ref('question');
        if (views[ui.mode].request) return;
        submit(input.value);
        input.value = '';
    });

    launch.addEventListener('pointerenter', () => { ui.hover = true; refreshActivity(); });
    launch.addEventListener('pointerleave', () => { ui.hover = false; refreshActivity(); });

    // =====================================================================
    // Sayfa bağlamı
    // =====================================================================

    const activePageTab = () => PAGE_TABS[document.querySelector('[data-tab][aria-selected="true"]')?.dataset.tab];

    function followPage() {
        const mode = activePageTab();
        if (!mode || mode === ui.mode) return;
        find('.wr-pill').hidden = false; // davet metni değişti
        setMode(mode);
    }

    document.body.classList.add('wr-host');
    document.body.append(root);
    setMode(activePageTab() || (location.pathname.endsWith('/news.html') ? 'NEWS_BRIEF' : 'COMPARE'));
    guard = window.WwGuard.create(stage);
    refreshActivity();
    window.addEventListener('ww:langchange', () => {
        refreshInvite();
        refreshForm();
        refreshActivity();
        find('#wr-zone-search')?.setAttribute('placeholder', t('Örn. Ukrayna, Sudan, Orta Doğu'));
        find('[data-wr="swap"]')?.setAttribute('aria-label', t('Ülkelerin yerini değiştir'));
    });
    // news-app.js sekmeyi aria-selected ile işaretler
    const observer = new MutationObserver(followPage);
    document.querySelectorAll('[data-tab]').forEach(tab => observer.observe(tab, { attributes: true, attributeFilter: ['aria-selected'] }));
})();
