/*
 * Rehber turu: Savaşçı, sayfanın bölümlerini tek tek aydınlatıp anlatır.
 * İlk ziyarette bir kez kendiliğinden, sonrasında yalnızca [data-tour-start] düğmesiyle açılır.
 * Hedefler sayfada data-tour ile işaretlidir; Savaşçı'nın kendisi warrior-widget.js tarafından eklenir.
 */
(root => {
    'use strict';

    const STORAGE_KEY = 'waw_tour_completed_v1';
    const PAD = 8;      // hedef ile çerçeve arası
    const GAP = 16;     // çerçeve ile kart arası
    const MARGIN = 12;  // kart ile ekran kenarı arası
    const EDGE = 6;     // çerçevenin ekran kenarına en fazla yaklaşması

    const WARRIOR = ['.wr-launch', '.wr-panel']; // panel açıksa muhafız düğmesi gizlidir
    const TOURS = {
        home: [
            { target: ['[data-tour="timeline"]'], title: '2010-2030 Zaman Çizelgesi', text: 'Yılı değiştir, tüm envanterler o tarihe geçsin. Geçmiş yılların kuvvet yapısını ve 2030\'a uzanan projeksiyonları yıl yıl incele.' },
            { target: ['[data-tour="ranking"]'], title: 'Ülke Sıralaması ve Arama', text: 'Ülkeler askeri güç skoruna göre dizilir. Adını yazıp ülkeni bul, seç ve rakibiyle hızlıca karşılaştır.' },
            { target: ['[data-tour="simulator"]'], title: 'Harp Simülatörü', text: 'İki ülkeyi gerçek harita üzerinde karşı karşıya getir. Aynı girdiler hep aynı sonucu verir; raporu PDF olarak indirebilirsin.' },
            { target: ['[data-tour="news"]'], title: 'Haber ve Çatışma Merkezi', text: 'Güncel savunma haberleri, dünyadaki silah alımları ve aktif cepheler bu sayfada toplanır.' },
            { target: WARRIOR, title: 'Savaşçı: Yapay Zeka Ajanı', text: 'Her ekranda sağ alttayım. Bana soru sor, iki ülkeyi kıyaslat ya da bir savaşı analiz ettir.' }
        ],
        news: [
            { target: ['[data-tour="tabs"]'], title: 'Sekme Geçişleri', text: 'Haberler, Silah Alımları ve Aktif Savaşlar arasında buradan geçersin.' },
            { target: ['form[data-filters]'], title: 'Arama ve Filtreler', text: 'Bir kelime yaz ya da kategori, ülke ve durum gibi ölçütleri seç. Liste sen seçtikçe anında daralır.' },
            { tab: 'conflicts', target: ['[data-tour="map"]'], title: 'Harita ve Savaş Kartları', text: 'Her çatışma haritada kendi koordinatında durur. Bir işaret ya da alttaki kartlardan birini seçip cepheyi takip et.' },
            { tab: 'conflicts', target: WARRIOR, title: 'Savaşçı Asistan', text: 'İstediğin savaşı seç; başlangıcını, nedenlerini, kayıpları ve olası senaryoları sana analiz edeyim.' }
        ]
    };

    /**
     * Çerçevenin ve kartın yerini hesaplar. Kart hiçbir yana sığmıyorsa ekranın altına ya da üstüne
     * oturur, çerçeve de karta değmeyecek kadar kısalır ({@code tight}).
     * @param target {left, top, width, height}; hedef yoksa null
     */
    function layout(target, card, view) {
        const clamp = (value, size, limit) => Math.max(MARGIN, Math.min(value, limit - size - MARGIN));
        const centered = { left: clamp((view.width - card.width) / 2, card.width, view.width), top: clamp((view.height - card.height) / 2, card.height, view.height) };
        if (!target) return { hole: null, card: centered, tight: false };

        const left = Math.max(EDGE, target.left - PAD), top = Math.max(EDGE, target.top - PAD);
        const right = Math.min(view.width - EDGE, target.left + target.width + PAD);
        const bottom = Math.min(view.height - EDGE, target.top + target.height + PAD);
        if (right <= left || bottom <= top) return { hole: null, card: centered, tight: false }; // hedef henüz ekran dışında

        const alongX = clamp((left + right - card.width) / 2, card.width, view.width);
        const alongY = clamp((top + bottom - card.height) / 2, card.height, view.height);
        const needX = card.width + GAP + MARGIN, needY = card.height + GAP + MARGIN;
        const hole = { left, top, width: right - left, height: bottom - top };
        if (view.height - bottom >= needY) return { hole, card: { left: alongX, top: bottom + GAP }, tight: false };
        if (view.width - right >= needX) return { hole, card: { left: right + GAP, top: alongY }, tight: false };
        if (left >= needX) return { hole, card: { left: left - GAP - card.width, top: alongY }, tight: false };
        if (top >= needY) return { hole, card: { left: alongX, top: top - GAP - card.height }, tight: false };

        const low = view.height - MARGIN - card.height;
        const above = low - GAP - top, below = bottom - (MARGIN + card.height + GAP);
        const cardTop = above >= below ? low : MARGIN;
        const holeTop = above >= below ? top : MARGIN + card.height + GAP;
        return { hole: { left, top: holeTop, width: right - left, height: Math.max(0, Math.max(above, below)) }, card: { left: alongX, top: cardTop }, tight: true };
    }

    root.WwTour = { layout, start };
    const doc = root.document;
    if (!doc) return;

    // Muhafızın WebGL'siz çizimiyle aynı yüz (warrior-widget.js)
    const { t } = root.WwI18n;
    const AVATAR = `<svg viewBox="8 6 88 92" aria-hidden="true">
        <path d="M14 106c0-26 12-36 38-36s38 10 38 36z" fill="#2b3a52"/><path d="M30 104l6-28h32l6 28z" fill="#445775"/>
        <path d="M28 40C28 20 38 10 52 10s24 10 24 30v16L64 72H40L28 56z" fill="#33445f"/><path d="M49 6h6v18h-6z" fill="#f59e0b"/>
        <path d="M30 38h44l-3 11H60l-8 6-8-6H33z" fill="#fbbf24"/><path d="M49 82h6l-3 12z" fill="#f59e0b"/></svg>`;

    const reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');
    let tour = null;

    // Gizli sekmede veya depolama kapalıyken erişim hata verebilir
    function isCompleted() { try { return root.localStorage.getItem(STORAGE_KEY) !== null; } catch (_) { return false; } }
    function markCompleted() { try { root.localStorage.setItem(STORAGE_KEY, '1'); } catch (_) { /* tercih bu oturumda saklanamaz */ } }

    function findTarget(selectors) {
        for (const selector of selectors) {
            for (const element of doc.querySelectorAll(selector)) {
                const { width, height } = element.getBoundingClientRect();
                if (width && height) return element;
            }
        }
        return null;
    }

    /** Üst çubuk, sabit liste ve Savaşçı kaydırmayla yer değiştirmez. */
    function isPinned(element) {
        for (let el = element; el && el !== doc.body; el = el.parentElement) {
            if (['fixed', 'sticky'].includes(root.getComputedStyle(el).position)) return true;
        }
        return false;
    }

    const selectedTab = () => doc.querySelector('[data-tab][aria-selected="true"]');
    function openTab(tab) { if (tab && tab !== selectedTab()) tab.click(); }

    function start() {
        if (tour) return;
        // Mobilde açık kalan ülke paneli hedeflerin üstünü örter
        const drawer = doc.getElementById('publicDrawerBackdrop');
        if (drawer && !drawer.hidden) drawer.click();

        const box = doc.createElement('div');
        box.className = 'wt';
        box.innerHTML = `
            <div class="wt-veil"></div>
            <div class="wt-frame" hidden></div>
            <section class="wt-card" role="dialog" aria-modal="true" aria-labelledby="wt-title" aria-describedby="wt-text" tabindex="-1">
                <div class="wt-head">
                    <div class="wt-avatar">${AVATAR}</div>
                    <p class="wt-id">${t('SAVAŞÇI // REHBER MODU')}<span class="wt-count"></span></p>
                    <button type="button" class="wt-button wt-skip">${t('Turu Atla')}</button>
                </div>
                <div aria-live="polite"><h2 id="wt-title" class="wt-title"></h2><p id="wt-text" class="wt-text"></p></div>
                <div class="wt-actions"><button type="button" class="wt-button wt-back">${t('Geri')}</button><button type="button" class="wt-button wt-next"></button></div>
            </section>`;
        const find = selector => box.querySelector(selector);
        const tab = selectedTab();
        tour = {
            box, veil: find('.wt-veil'), frame: find('.wt-frame'), card: find('.wt-card'), find,
            steps: tab ? TOURS.news : TOURS.home, index: 0, target: null, hole: null, at: null, last: 0, raf: 0, timer: 0,
            focus: doc.activeElement, tab, url: root.location.href,
            // Arkadaki sayfa tur boyunca ne odak alır ne de tıklanır
            muted: [...doc.body.children].filter(el => !el.inert)
        };
        tour.muted.forEach(el => { el.inert = true; });
        doc.body.append(box);

        find('.wt-skip').addEventListener('click', end);
        find('.wt-back').addEventListener('click', () => go(tour.index - 1));
        find('.wt-next').addEventListener('click', () => go(tour.index + 1));
        const holdPage = event => { if (!tour.card.contains(event.target)) event.preventDefault(); };
        box.addEventListener('wheel', holdPage, { passive: false });
        box.addEventListener('touchmove', holdPage, { passive: false });
        root.addEventListener('keydown', onKey, true);
        go(0);
        tour.raf = root.requestAnimationFrame(frame);
    }

    function end() {
        if (!tour) return;
        const { box, raf, timer, muted, tab, url, focus } = tour;
        root.cancelAnimationFrame(raf);
        clearTimeout(timer);
        root.removeEventListener('keydown', onKey, true);
        muted.forEach(el => { el.inert = false; });
        box.remove();
        tour = null;
        markCompleted();
        if (tab && tab !== selectedTab()) {
            openTab(tab);
            root.history.replaceState(null, '', url);
        }
        if (focus && focus !== doc.body) focus.focus({ preventScroll: true });
    }

    function go(index) {
        if (index >= tour.steps.length) { end(); return; }
        if (index < 0) return;
        const step = tour.steps[index];
        const { find } = tour;
        tour.index = index;
        if (tour.tab) openTab(step.tab ? doc.querySelector(`[data-tab="${step.tab}"]`) : tour.tab);
        tour.target = findTarget(step.target);
        find('.wt-count').textContent = `${index + 1} / ${tour.steps.length}`;
        find('.wt-title').textContent = t(step.title);
        find('.wt-text').textContent = t(step.text);
        find('.wt-back').disabled = index === 0;
        find('.wt-next').textContent = index === tour.steps.length - 1 ? t('Turu Bitir') : t('İleri');
        find('.wt-next').focus({ preventScroll: true });
        bringIntoView();
        clearTimeout(tour.timer);
        // Yeni açılan sekmenin içeriği yüklenirken sayfa kısa kalmış olabilir; bir kez daha bakılır
        tour.timer = setTimeout(bringIntoView, 900);
        draw(reducedMotion.matches || !tour.at ? 1 : 0);
    }

    const viewport = () => ({ width: tour.box.clientWidth, height: tour.box.clientHeight });
    const cardSize = () => ({ width: tour.card.offsetWidth, height: tour.card.offsetHeight });

    function bringIntoView() {
        const { target } = tour;
        if (!target || isPinned(target)) return;
        const view = viewport(), card = cardSize(), rect = target.getBoundingClientRect();
        const header = doc.querySelector('body > header')?.getBoundingClientRect().bottom || 0;
        const visible = rect.top >= header && rect.bottom <= view.height;
        if (visible && !layout(rect, card, view).tight) return;
        // Ortalanınca karta yer kalmayan yüksek hedefler üst çubuğun hemen altına alınır
        const tall = (view.height - rect.height) / 2 < card.height + PAD + GAP + MARGIN;
        const margin = target.style.scrollMarginTop;
        target.style.scrollMarginTop = `${header + PAD + EDGE}px`;
        target.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: tall ? 'start' : 'center' });
        target.style.scrollMarginTop = margin;
    }

    /** Hedef her karede ölçülür; kaydırma, yeniden boyutlanma ve geç yüklenen içerik kendiliğinden izlenir. */
    function frame(now) {
        if (!tour) return;
        tour.raf = root.requestAnimationFrame(frame);
        const elapsed = now - tour.last; // kare hızı düşükse adım büyür, süre değişmez
        tour.last = now;
        draw(reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / 80));
    }

    /** @param ease 0 ile 1 arası; şimdiki yerden hedef yere ne kadar yaklaşılacağı */
    function draw(ease) {
        const view = viewport();
        const goal = layout(tour.target?.isConnected ? tour.target.getBoundingClientRect() : null, cardSize(), view);
        const approach = (from, to) => Object.fromEntries(Object.keys(to).map(key => {
            const next = from ? from[key] + (to[key] - from[key]) * ease : to[key];
            return [key, Math.abs(to[key] - next) < .5 ? to[key] : next];
        }));
        tour.at = approach(tour.at, goal.card);
        // Sayfa hedefe kayarken hedef görünene kadar çerçeve gizlidir
        tour.hole = goal.hole ? approach(tour.hole, goal.hole) : null;

        const { at, hole } = tour;
        const key = JSON.stringify([at, hole, view]);
        if (key === tour.key) return;
        tour.key = key;
        tour.card.style.transform = `translate(${at.left}px, ${at.top}px)`;
        tour.frame.hidden = !hole;
        if (!hole) { tour.veil.style.clipPath = 'none'; return; }
        const { left: x, top: y, width: w, height: h } = hole;
        const r = Math.min(14, w / 2, h / 2);
        tour.frame.style.transform = `translate(${x}px, ${y}px)`;
        tour.frame.style.width = `${w}px`;
        tour.frame.style.height = `${h}px`;
        tour.veil.style.clipPath = `path(evenodd, "M0 0H${view.width}V${view.height}H0Z M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z")`;
    }

    function onKey(event) {
        if (event.altKey || event.ctrlKey || event.metaKey) { event.stopPropagation(); return; }
        const action = { Escape: end, ArrowRight: () => { if (tour.index < tour.steps.length - 1) go(tour.index + 1); }, ArrowLeft: () => go(tour.index - 1) }[event.key];
        if (action) {
            event.preventDefault();
            action();
        } else if (event.key === 'Tab') {
            const stops = [...tour.card.querySelectorAll('button:not(:disabled)')];
            const next = stops.indexOf(doc.activeElement) + (event.shiftKey ? -1 : 1);
            event.preventDefault();
            stops[(next + stops.length) % stops.length].focus();
        }
        // Sayfanın kendi kısayolları (Escape, Ctrl+K) tur sırasında çalışmasın; Enter ve boşluk düğmeye ulaşır
        event.stopPropagation();
    }

    /** İlk ziyaret: giriş animasyonu bitince, kullanıcı henüz bir şeye dokunmadıysa açılır. */
    function autoStart() {
        if (isCompleted()) return;
        const events = ['pointerdown', 'keydown'];
        const intro = doc.getElementById('ww-intro-overlay');
        const introVisible = () => Boolean(intro?.isConnected) && Number(root.getComputedStyle(intro).opacity) > 0;
        const stop = () => {
            if (introVisible()) return; // girişi geçmek için yapılan tıklama turu iptal etmez
            clearInterval(timer);
            events.forEach(type => root.removeEventListener(type, stop, true));
        };
        const timer = setInterval(() => {
            if (doc.hidden || introVisible()) return;
            stop();
            start();
        }, 700);
        events.forEach(type => root.addEventListener(type, stop, true));
    }

    doc.addEventListener('click', event => { if (event.target.closest('[data-tour-start]')) start(); });
    autoStart();
})(typeof window === 'undefined' ? globalThis : window);
