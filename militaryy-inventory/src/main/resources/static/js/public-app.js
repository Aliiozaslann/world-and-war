(() => {
    'use strict';

    const root = window;
    const doc = document;
    const DATA_CACHE_KEY = 'ww:public-countries:v2';
    const FAVORITES_KEY = 'ww:favorites';
    const RECENT_KEY = 'ww:recent-countries';
    const state = {
        countries: [],
        query: '',
        sort: 'rank',
        favoriteOnly: false,
        view: 'grid',
        basket: [],
        recent: [],
        favorites: [],
        initialized: false
    };

    const { t, percent } = root.WwI18n;
    const ui = root.WwUI || {};
    const data = root.WwData || root.WwDataUtils || {};
    const escapeHtml = ui.escapeHtml || (value => String(value == null ? '' : value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])));
    const number = value => {
        const n = Number(value);
        return Number.isFinite(n) ? n : 0;
    };
    const fmt = value => number(value).toLocaleString(root.WwI18n.locale);
    const ratio = country => typeof root.getDomesticDefenseRatio === 'function'
        ? root.getDomesticDefenseRatio(country)
        : Math.max(12, Math.min(75, Math.round(62 - number(country?.rank) * 0.55)));
    const metricsFor = country => typeof data.getCountryMetrics === 'function'
        ? data.getCountryMetrics(country)
        : { personnel: number(country?.activePersonnel), totalEquipment: 0, total: number(country?.activePersonnel) };

    function readCache() {
        try {
            const value = JSON.parse(root.sessionStorage?.getItem(DATA_CACHE_KEY) || 'null');
            return Array.isArray(value) ? value : [];
        } catch (_) { return []; }
    }

    function writeCache(list) {
        try { root.sessionStorage?.setItem(DATA_CACHE_KEY, JSON.stringify(list)); } catch (_) { /* storage may be unavailable */ }
    }

    function refreshPreferences() {
        state.favorites = typeof data.getFavorites === 'function' ? data.getFavorites(null, FAVORITES_KEY) : [];
        state.recent = typeof data.getRecent === 'function' ? data.getRecent(null, RECENT_KEY) : [];
    }

    function shellMarkup() {
        return `
            <section id="publicDashboard" class="public-dashboard" aria-labelledby="publicDashboardTitle" aria-busy="true">
                <div class="public-hero">
                    <div class="public-hero-copy">
                        <div class="public-eyebrow"><span class="public-live-dot"></span> Küresel kuvvet istihbaratı • canlı veri görünümü</div>
                        <h2 id="publicDashboardTitle">Dünyanın savunma kapasitesini tek ekranda okuyun.</h2>
                        <p>Ülke envanterlerini keşfedin, kuvvetleri karşılaştırın ve deterministik harekât simülasyonuna geçin.</p>
                        <form id="publicSearchForm" class="public-search" role="search">
                            <span class="public-search-icon" aria-hidden="true"><i class="fa-solid fa-magnifying-glass"></i></span>
                            <input id="publicSearch" type="search" autocomplete="off" placeholder="Ülke, bölge veya sıra ara..." aria-label="Ülke ara">
                            <kbd>⌘ K</kbd>
                        </form>
                        <div class="public-hero-actions">
                            <button type="button" class="public-btn public-btn-primary" data-action="simulate"><i class="fa-solid fa-crosshairs"></i> Simülasyon başlat</button>
                            <button type="button" class="public-btn public-btn-ghost" data-action="map"><i class="fa-solid fa-globe"></i> Globe'a git</button>
                        </div>
                    </div>
                    <div class="public-hero-status" aria-label="Sistem durumu">
                        <div class="public-status-top"><span class="public-status-chip"><span class="public-live-dot"></span> SYSTEM ONLINE</span><span class="public-status-code">WW / 01</span></div>
                        <div class="public-orbit" aria-hidden="true"><span class="public-orbit-ring"></span><span class="public-orbit-core"><i class="fa-solid fa-earth-americas"></i></span><span class="public-orbit-node node-a"></span><span class="public-orbit-node node-b"></span></div>
                    </div>
                </div>
                <div id="publicMetrics" class="public-metrics" aria-label="Küresel metrikler"></div>
                <div class="public-section-heading"><div><span class="public-section-kicker">ENVANTER AĞI</span><h2>Ülkeleri keşfedin</h2></div><span id="publicResultCount" class="public-result-count" aria-live="polite"></span></div>
                <div class="public-toolbar" role="toolbar" aria-label="Ülke filtreleri">
                    <div class="public-toolbar-search"><i class="fa-solid fa-filter" aria-hidden="true"></i><input id="publicInlineSearch" type="search" placeholder="Filtrele..." aria-label="Ülke listesini filtrele"></div>
                    <label class="public-select-label" for="publicSort">Sırala<select id="publicSort"><option value="rank">Global sıra</option><option value="name">İsim</option><option value="personnel">Aktif personel</option><option value="metrics">Envanter hacmi</option></select></label>
                    <button type="button" class="public-tool-btn" data-action="favorites" aria-pressed="false"><i class="fa-regular fa-star"></i><span>Favoriler</span></button>
                    <div class="public-view-toggle" aria-label="Görünüm seçimi"><button type="button" class="public-tool-btn is-active" data-view="grid" aria-label="Kart görünümü" aria-pressed="true"><i class="fa-solid fa-grip"></i></button><button type="button" class="public-tool-btn" data-view="list" aria-label="Liste görünümü" aria-pressed="false"><i class="fa-solid fa-list"></i></button></div>
                </div>
                <div id="publicLoadState" class="public-load-state"><span class="public-spinner"></span><span>İstihbarat ağı senkronize ediliyor...</span></div>
                <div id="publicError" class="public-message public-message-error" hidden role="alert"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>Veri ağına bağlanılamadı.</strong><span id="publicErrorText">Lütfen tekrar deneyin.</span></div><button type="button" data-action="retry">Tekrar dene</button></div>
                <div id="publicCountryGrid" class="public-country-grid" hidden></div>
                <div id="publicEmpty" class="public-message public-message-empty" hidden><i class="fa-solid fa-radar"></i><strong>Eşleşen ülke bulunamadı.</strong><span>Arama veya filtreleri değiştirerek tekrar deneyin.</span><button type="button" data-action="reset">Filtreleri temizle</button></div>
                <div id="publicRecent" class="public-recent" hidden></div>
                <div id="publicCompareBasket" class="public-compare-basket" hidden aria-live="polite"></div>
            </section>
            <div id="publicDrawerBackdrop" class="public-drawer-backdrop" hidden></div>`;
    }

    function styles() {
        if (doc.getElementById('publicAppStyles')) return;
        const style = doc.createElement('style');
        style.id = 'publicAppStyles';
        style.textContent = `
            :root { --ww-amber:#f5a524; --ww-cyan:#38bdf8; --ww-panel:rgba(15,23,42,.78); --ww-line:rgba(148,163,184,.16); }
            .public-dashboard [hidden] { display:none !important; }
            .public-dashboard { width:calc(100% - 366px); margin-left:366px; padding:28px 18px 8px 0; color:#e2e8f0; }
            .public-hero { min-height:278px; display:grid; grid-template-columns:minmax(0,1.5fr) minmax(260px,.7fr); gap:24px; overflow:hidden; padding:32px 36px; border:1px solid rgba(148,163,184,.18); border-radius:28px; background:radial-gradient(circle at 80% 20%,rgba(245,158,11,.16),transparent 36%),linear-gradient(135deg,rgba(15,23,42,.96),rgba(8,15,29,.88)); box-shadow:0 24px 70px rgba(0,0,0,.2); position:relative; }
            .public-hero:after { content:""; position:absolute; inset:0; pointer-events:none; opacity:.25; background-image:linear-gradient(rgba(148,163,184,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.08) 1px,transparent 1px); background-size:32px 32px; mask-image:linear-gradient(110deg,black,transparent 70%); }
            .public-hero-copy,.public-hero-status { position:relative; z-index:1; }.public-eyebrow,.public-section-kicker { color:#fbbf24; font:700 10px/1.2 ui-monospace,SFMono-Regular,monospace; letter-spacing:.16em; text-transform:uppercase; }.public-live-dot { display:inline-block; width:7px; height:7px; margin-right:7px; border-radius:50%; background:#34d399; box-shadow:0 0 0 4px rgba(52,211,153,.12); vertical-align:middle; }.public-hero h2 { max-width:700px; margin:14px 0 10px; color:#f8fafc; font-size:clamp(30px,3.3vw,52px); line-height:1.04; letter-spacing:-.045em; }.public-hero p { max-width:620px; margin:0; color:#94a3b8; font-size:14px; line-height:1.7; }.public-search { display:flex; align-items:center; gap:10px; max-width:560px; margin-top:22px; padding:6px 12px; border:1px solid rgba(148,163,184,.24); border-radius:14px; background:rgba(2,6,23,.68); }.public-search:focus-within { border-color:rgba(245,158,11,.78); box-shadow:0 0 0 3px rgba(245,158,11,.12); }.public-search-icon { color:#64748b; }.public-search input,.public-toolbar-search input { flex:1; min-width:0; padding:8px 0; border:0; outline:0; color:#f8fafc; background:transparent; font-size:14px; }.public-search input::placeholder,.public-toolbar-search input::placeholder { color:#64748b; }.public-search kbd { padding:3px 7px; border:1px solid #334155; border-radius:6px; color:#64748b; font:10px ui-monospace,monospace; }.public-hero-actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:16px; }.public-btn,.public-tool-btn,.public-compare-basket button { cursor:pointer; border:1px solid var(--ww-line); border-radius:10px; color:#cbd5e1; background:rgba(30,41,59,.7); transition:.18s ease; }.public-btn { padding:10px 14px; font-size:12px; font-weight:800; }.public-btn:hover,.public-tool-btn:hover { transform:translateY(-1px); border-color:rgba(245,158,11,.55); }.public-btn-primary { border-color:rgba(245,158,11,.55); color:#111827; background:linear-gradient(135deg,#fbbf24,#f59e0b); }.public-btn-ghost { background:rgba(15,23,42,.55); }.public-hero-status { display:flex; flex-direction:column; justify-content:space-between; min-height:210px; padding:16px 18px; border:1px solid rgba(148,163,184,.15); border-radius:20px; background:rgba(2,6,23,.35); }.public-status-top,.public-status-foot { display:flex; justify-content:space-between; align-items:center; color:#64748b; font:10px ui-monospace,monospace; letter-spacing:.1em; }.public-status-chip { color:#6ee7b7; }.public-status-code { color:#475569; }.public-status-foot strong { color:#fbbf24; }.public-orbit { position:relative; margin:auto; display:grid; place-items:center; width:150px; height:150px; align-self:center; }.public-orbit-ring { position:absolute; width:130px; height:130px; border:1px solid rgba(56,189,248,.28); border-radius:50%; box-shadow:0 0 40px rgba(56,189,248,.1), inset 0 0 30px rgba(245,158,11,.05); }.public-orbit-ring:before,.public-orbit-ring:after { content:""; position:absolute; inset:15px; border:1px dashed rgba(245,158,11,.3); border-radius:50%; transform:rotate(50deg) scaleX(1.35); }.public-orbit-ring:after { transform:rotate(-50deg) scaleX(1.35); }.public-orbit-core { display:grid; place-items:center; width:58px; height:58px; border:1px solid rgba(245,158,11,.6); border-radius:50%; color:#fbbf24; font-size:25px; background:radial-gradient(circle,#172554,#020617); box-shadow:0 0 25px rgba(245,158,11,.3); }.public-orbit-node { position:absolute; width:8px; height:8px; border-radius:50%; background:#38bdf8; box-shadow:0 0 15px #38bdf8; }.node-a { top:14px; right:22px; }.node-b { bottom:17px; left:19px; background:#f59e0b; box-shadow:0 0 15px #f59e0b; }.public-metrics { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin:14px 0 30px; }.public-metric { padding:16px 18px; border:1px solid var(--ww-line); border-radius:16px; background:rgba(15,23,42,.58); }.public-metric-label { color:#64748b; font:10px ui-monospace,monospace; letter-spacing:.1em; text-transform:uppercase; }.public-metric-value { margin-top:7px; color:#f8fafc; font-size:24px; font-weight:850; letter-spacing:-.03em; }.public-metric-note { margin-top:3px; color:#64748b; font-size:11px; }.public-section-heading { display:flex; align-items:end; justify-content:space-between; gap:12px; margin-bottom:12px; }.public-section-heading h2 { margin:6px 0 0; color:#f8fafc; font-size:24px; letter-spacing:-.025em; }.public-result-count { color:#64748b; font-size:12px; }.public-toolbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:14px; padding:8px; border:1px solid var(--ww-line); border-radius:14px; background:rgba(15,23,42,.48); }.public-toolbar-search { display:flex; align-items:center; gap:8px; flex:1 1 220px; padding:0 10px; color:#64748b; }.public-select-label { display:flex; align-items:center; gap:7px; color:#64748b; font-size:11px; }.public-select-label select { padding:8px 25px 8px 9px; border:1px solid var(--ww-line); border-radius:9px; outline:0; color:#cbd5e1; background:#0f172a; font-size:11px; }.public-tool-btn { display:inline-flex; align-items:center; gap:7px; min-height:34px; padding:8px 10px; font-size:11px; }.public-tool-btn.is-active,.public-tool-btn[aria-pressed="true"] { border-color:rgba(245,158,11,.6); color:#fbbf24; background:rgba(245,158,11,.12); }.public-view-toggle { display:flex; gap:4px; }.public-view-toggle .public-tool-btn { width:34px; justify-content:center; }.public-load-state { display:flex; align-items:center; justify-content:center; min-height:160px; gap:10px; color:#94a3b8; font-size:12px; }.public-spinner { width:16px; height:16px; border:2px solid rgba(148,163,184,.24); border-top-color:#f59e0b; border-radius:50%; animation:ww-spin .75s linear infinite; }.public-country-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }.public-country-grid.is-list { grid-template-columns:1fr; }.public-country-card { position:relative; min-width:0; padding:17px; border:1px solid var(--ww-line); border-radius:17px; background:linear-gradient(145deg,rgba(15,23,42,.86),rgba(8,15,29,.78)); transition:.2s ease; }.public-country-card:hover { transform:translateY(-2px); border-color:rgba(245,158,11,.52); box-shadow:0 15px 30px rgba(0,0,0,.18); }.public-card-top,.public-card-title,.public-card-foot { display:flex; align-items:center; justify-content:space-between; gap:10px; }.public-card-top { color:#64748b; font:10px ui-monospace,monospace; }.public-rank { color:#fbbf24; font-weight:800; }.public-card-actions { display:flex; gap:3px; }.public-icon-btn { width:28px; height:28px; padding:0; border:0; border-radius:8px; color:#64748b; background:transparent; cursor:pointer; }.public-icon-btn:hover,.public-icon-btn.is-active { color:#fbbf24; background:rgba(245,158,11,.12); }.public-card-main { display:flex; align-items:center; gap:12px; margin:17px 0 16px; cursor:pointer; }.public-flag { width:42px; height:29px; object-fit:cover; border:1px solid rgba(148,163,184,.22); border-radius:7px; background:#1e293b; }.public-card-title { justify-content:flex-start; }.public-card-title strong { color:#f8fafc; font-size:15px; }.public-card-subtitle { margin-top:4px; color:#64748b; font-size:11px; }.public-score { padding:4px 7px; border:1px solid rgba(56,189,248,.25); border-radius:7px; color:#7dd3fc; background:rgba(56,189,248,.08); font:700 10px ui-monospace,monospace; }.public-card-foot { padding-top:12px; border-top:1px solid rgba(148,163,184,.1); color:#94a3b8; font-size:11px; }.public-card-foot strong { color:#34d399; }.public-card-open { color:#fbbf24; font-weight:700; cursor:pointer; }.public-card-open:hover { text-decoration:underline; }.public-list-row .public-card-main { margin:0; }.public-list-row { display:grid; grid-template-columns:80px minmax(180px,1fr) 130px 130px auto; align-items:center; gap:15px; }.public-list-row .public-card-foot { padding:0; border:0; display:contents; }.public-list-row .public-card-foot span { display:block; }.public-message { display:flex; align-items:center; justify-content:center; gap:10px; min-height:130px; padding:24px; border:1px dashed var(--ww-line); border-radius:16px; color:#94a3b8; text-align:center; }.public-message-error { justify-content:flex-start; text-align:left; border-color:rgba(244,63,94,.35); color:#fda4af; background:rgba(127,29,29,.12); }.public-message-error div { display:flex; flex-direction:column; gap:4px; flex:1; }.public-message-error strong { color:#fecdd3; font-size:13px; }.public-message-error span { color:#fda4af; font-size:11px; }.public-message button,.public-message-error button { padding:8px 11px; border:1px solid rgba(244,63,94,.4); border-radius:8px; color:#fecdd3; background:rgba(127,29,29,.3); cursor:pointer; }.public-message-empty { flex-direction:column; }.public-message-empty i { color:#fbbf24; font-size:24px; }.public-message-empty strong { color:#e2e8f0; }.public-message-empty button { border-color:rgba(245,158,11,.4); color:#fbbf24; background:rgba(245,158,11,.1); }.public-recent { margin-top:26px; padding-top:20px; border-top:1px solid var(--ww-line); }.public-recent-title { margin-bottom:10px; color:#64748b; font:700 10px ui-monospace,monospace; letter-spacing:.12em; text-transform:uppercase; }.public-recent-list { display:flex; gap:8px; overflow:auto; }.public-recent-item { display:flex; align-items:center; flex:0 0 auto; gap:8px; padding:7px 10px; border:1px solid var(--ww-line); border-radius:9px; color:#cbd5e1; background:rgba(15,23,42,.58); cursor:pointer; font-size:11px; }.public-recent-item:hover { border-color:rgba(245,158,11,.5); }.public-recent-item img { width:22px; height:15px; object-fit:cover; border-radius:3px; }.public-compare-basket { position:sticky; bottom:18px; z-index:20; display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:17px; padding:12px 14px; border:1px solid rgba(245,158,11,.45); border-radius:14px; color:#fde68a; background:rgba(69,40,5,.94); box-shadow:0 15px 35px rgba(0,0,0,.3); font-size:12px; }.public-compare-basket button { padding:8px 11px; color:#111827; border-color:#fbbf24; background:#fbbf24; font-size:11px; font-weight:800; }.public-drawer-backdrop[hidden] { display:none; }.public-sim-wizard { margin:12px 24px 0; padding:12px 15px; border:1px solid rgba(245,158,11,.24); border-radius:13px; background:rgba(245,158,11,.06); }.public-sim-wizard-steps { display:flex; flex-wrap:wrap; gap:7px; color:#94a3b8; font:10px ui-monospace,monospace; text-transform:uppercase; letter-spacing:.07em; }.public-sim-wizard-steps span { padding:5px 8px; border:1px solid rgba(148,163,184,.15); border-radius:7px; }.public-sim-wizard-steps span:first-child { color:#fbbf24; border-color:rgba(245,158,11,.45); }.public-sim-wizard p { margin:7px 0 0; color:#64748b; font-size:11px; }
            @keyframes ww-spin { to { transform:rotate(360deg); } }
            @media (max-width:1023px) { .public-dashboard { width:100%; margin-left:0; padding:18px 14px 8px; }.public-hero { grid-template-columns:1fr; padding:25px 22px; }.public-hero-status { display:none; }.public-metrics { grid-template-columns:repeat(2,1fr); }.public-country-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .public-drawer-backdrop { position:fixed; inset:0; z-index:70; background:rgba(2,6,23,.76); backdrop-filter:blur(3px); } body.public-detail-drawer-open { overflow:hidden; } body.public-detail-drawer-open #detailSection { position:fixed; inset:10px; z-index:80; width:auto!important; height:auto!important; min-height:0!important; max-height:calc(100vh - 20px)!important; margin:0!important; padding:18px!important; overflow-y:auto; border-color:rgba(245,158,11,.45); box-shadow:0 25px 80px rgba(0,0,0,.55); }.public-drawer-close { display:flex!important; position:sticky; top:0; z-index:4; margin:0 0 10px auto; width:32px; height:32px; align-items:center; justify-content:center; border:1px solid #334155; border-radius:9px; color:#cbd5e1; background:#0f172a; cursor:pointer; } }
            @media (max-width:640px) { .public-hero h2 { font-size:32px; }.public-metrics { gap:8px; margin-bottom:23px; }.public-metric { padding:13px; }.public-metric-value { font-size:20px; }.public-country-grid { grid-template-columns:1fr; }.public-toolbar { align-items:stretch; }.public-toolbar-search { flex-basis:100%; }.public-select-label { flex:1; justify-content:space-between; }.public-select-label select { flex:1; }.public-list-row { display:block; }.public-list-row .public-card-foot { display:flex; }.public-compare-basket { align-items:flex-start; flex-direction:column; }.public-compare-basket button { width:100%; }.public-hero-actions .public-btn { flex:1; } }
        `;
        doc.head.appendChild(style);
    }

    function ensureShell() {
        styles();
        if (!doc.getElementById('publicDashboard')) {
            const header = doc.querySelector('body > header');
            if (header) header.insertAdjacentHTML('afterend', shellMarkup());
            root.WwI18n.bind(doc.getElementById('publicDashboard'));
        }
        const detail = doc.getElementById('detailSection');
        if (detail && !detail.querySelector('.public-drawer-close')) {
            detail.insertAdjacentHTML('afterbegin', '<button type="button" class="public-drawer-close" data-action="close-drawer" aria-label="Detay panelini kapat" style="display:none"><i class="fa-solid fa-xmark"></i></button>');
            root.WwI18n.bind(detail.querySelector('.public-drawer-close'));
        }
        enhanceModals();
        ensureSimulationWizard();
    }

    function enhanceModals() {
        ['compareModal', 'allianceModal', 'specModal', 'tacticalCommandModal', 'tacticalBattleOverlay'].forEach(id => {
            const modal = doc.getElementById(id);
            if (!modal) return;
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-hidden', modal.classList.contains('hidden') ? 'true' : 'false');
        });
        if (root.MutationObserver) {
            const observer = new MutationObserver(records => records.forEach(record => {
                if (record.type !== 'attributes' || record.attributeName !== 'class') return;
                const el = record.target;
                if (el.getAttribute('role') === 'dialog') el.setAttribute('aria-hidden', el.classList.contains('hidden') ? 'true' : 'false');
            }));
            ['compareModal', 'allianceModal', 'specModal', 'tacticalCommandModal', 'tacticalBattleOverlay'].forEach(id => { const el = doc.getElementById(id); if (el) observer.observe(el, { attributes: true }); });
        }
    }

    function ensureSimulationWizard() {
        const modal = doc.getElementById('tacticalCommandModal');
        if (!modal || modal.querySelector('.public-sim-wizard')) return;
        const firstBar = modal.firstElementChild;
        if (!firstBar) return;
        firstBar.insertAdjacentHTML('afterend', '<div class="public-sim-wizard" aria-label="Simülasyon adımları"><div class="public-sim-wizard-steps"><span>01 Taraflar</span><span>02 Cephe</span><span>03 Kuvvet tahsisi</span><span>04 Sonuç raporu</span></div><p>Parametreleri sırayla seçin; aynı girdiler her zaman aynı sonucu üretir.</p></div>');
        root.WwI18n.bind(modal.querySelector('.public-sim-wizard'));
    }

    function setLoading(loading) {
        const dashboard = doc.getElementById('publicDashboard');
        const stateEl = doc.getElementById('publicLoadState');
        if (dashboard) dashboard.setAttribute('aria-busy', String(loading));
        if (stateEl) stateEl.hidden = !loading;
    }

    function renderMetrics() {
        const target = doc.getElementById('publicMetrics');
        if (!target) return;
        const aggregate = typeof data.aggregateMetrics === 'function' ? data.aggregateMetrics(state.countries) : {};
        const totalPersonnel = number(aggregate.personnel);
        const totalSystems = number(aggregate.totalEquipment);
        const top = state.countries.slice().sort((a, b) => number(a.rank) - number(b.rank))[0];
        target.innerHTML = [
            ['fa-earth-americas', t('Kapsanan ülke'), fmt(state.countries.length), t('Küresel envanter ağı')],
            ['fa-users', t('Aktif personel'), fmt(totalPersonnel), t('Toplam kayıtlı kuvvet')],
            ['fa-cubes-stacked', t('Envanter sistemi'), fmt(totalSystems), t('Platform ve batarya')],
            ['fa-ranking-star', t('Lider güç'), top ? escapeHtml(top.name) : '—', top ? `${t('Global sıra')} #${number(top.rank)}` : t('Veri bekleniyor')]
        ].map(([icon, label, value, note]) => `<article class="public-metric"><div class="public-metric-label"><i class="fa-solid ${icon}" style="color:#fbbf24;margin-right:6px"></i>${label}</div><div class="public-metric-value">${value}</div><div class="public-metric-note">${note}</div></article>`).join('');
    }

    function filteredCountries() {
        const options = { query: state.query, favoriteOnly: state.favoriteOnly, favorites: state.favorites };
        const filtered = typeof data.filterCountries === 'function' ? data.filterCountries(state.countries, options) : state.countries.filter(country => !state.query || String(country.name).toLocaleLowerCase().includes(state.query.toLocaleLowerCase()));
        return typeof data.sortCountries === 'function' ? data.sortCountries(filtered, state.sort) : filtered;
    }

    function flagUrl(country, size = 'w80') { return country?.flagCode ? `https://flagcdn.com/${size}/${encodeURIComponent(country.flagCode)}.png` : ''; }

    function card(country) {
        const metrics = metricsFor(country);
        const favorite = state.favorites.includes(String(country.id));
        const selected = state.basket.includes(String(country.id));
        return `<article class="public-country-card ${state.view === 'list' ? 'public-list-row' : ''}" data-country-card="${escapeHtml(country.id)}">
            <div class="public-card-top"><span class="public-rank">#${fmt(country.rank)}</span>${root.WwTimeline?.deltaBadge(country.timeline?.rankChange) || ''}<span>${escapeHtml(country.continent || t('KÜRESEL'))}</span><div class="public-card-actions"><button type="button" class="public-icon-btn ${favorite ? 'is-active' : ''}" data-action="favorite" data-country-id="${escapeHtml(country.id)}" aria-label="${favorite ? t('Favorilerden çıkar') : t('Favorilere ekle')}" aria-pressed="${favorite}"><i class="fa-${favorite ? 'solid' : 'regular'} fa-star"></i></button><button type="button" class="public-icon-btn ${selected ? 'is-active' : ''}" data-action="basket" data-country-id="${escapeHtml(country.id)}" aria-label="${selected ? t('Karşılaştırmaya ekli') : t('Karşılaştırmaya ekle')}" aria-pressed="${selected}"><i class="fa-solid fa-scale-balanced"></i></button></div></div>
            <div class="public-card-main" data-action="open-country" data-country-id="${escapeHtml(country.id)}" tabindex="0" role="button"><img class="public-flag" src="${flagUrl(country)}" alt="${t('{country} bayrağı', { country: escapeHtml(country.name) })}" loading="lazy"><div><div class="public-card-title"><strong>${escapeHtml(country.name)}</strong></div><div class="public-card-subtitle">${t('Yerli savunma kapasitesi')} <strong style="color:#34d399">${percent(ratio(country))}</strong></div></div><span class="public-score">${fmt(metrics.totalEquipment)} SYS</span></div>
            <div class="public-card-foot"><span><i class="fa-solid fa-users" style="color:#64748b;margin-right:5px"></i>${t('{count} aktif', { count: fmt(metrics.personnel) })}</span><span class="public-card-open" data-action="open-country" data-country-id="${escapeHtml(country.id)}">${t('Detay')} <i class="fa-solid fa-arrow-up-right-from-square"></i></span></div>
        </article>`;
    }

    function renderCountries() {
        const grid = doc.getElementById('publicCountryGrid');
        const empty = doc.getElementById('publicEmpty');
        const count = doc.getElementById('publicResultCount');
        const list = filteredCountries();
        if (!grid || !empty) return;
        setLoading(false);
        grid.hidden = list.length === 0;
        empty.hidden = list.length !== 0;
        grid.classList.toggle('is-list', state.view === 'list');
        grid.innerHTML = list.map(card).join('');
        if (count) count.textContent = t('{count} ülke gösteriliyor', { count: fmt(list.length) });
        renderBasket();
        renderRecent();
        updateControls();
    }

    function renderRecent() {
        const target = doc.getElementById('publicRecent');
        if (!target) return;
        const countries = state.recent.map(id => state.countries.find(country => String(country.id) === String(id))).filter(Boolean).slice(0, 6);
        target.hidden = countries.length === 0;
        if (!countries.length) { target.innerHTML = ''; return; }
        target.innerHTML = `<div class="public-recent-title"><i class="fa-solid fa-clock-rotate-left"></i> ${t('Son incelenenler')}</div><div class="public-recent-list">${countries.map(country => `<button type="button" class="public-recent-item" data-action="open-country" data-country-id="${escapeHtml(country.id)}"><img src="${flagUrl(country, 'w40')}" alt="">${escapeHtml(country.name)}</button>`).join('')}</div>`;
    }

    function renderBasket() {
        const target = doc.getElementById('publicCompareBasket');
        if (!target) return;
        target.hidden = state.basket.length === 0;
        if (state.basket.length === 0) { target.innerHTML = ''; return; }
        const names = state.basket.map(id => state.countries.find(c => String(c.id) === id)?.name).filter(Boolean);
        target.innerHTML = `<span><i class="fa-solid fa-scale-balanced" style="margin-right:7px"></i><strong>${names.map(escapeHtml).join(' · ')}</strong><br><small style="color:#fbbf24">${state.basket.length < 2 ? t('Bir ülke daha seçerek karşılaştırmayı başlatın.') : t('Karşılaştırma sepeti hazır.')}</small></span>${state.basket.length >= 2 ? `<button type="button" data-action="compare-basket">${t('Karşılaştır')}</button>` : `<button type="button" data-action="clear-basket">${t('Temizle')}</button>`}`;
    }

    function updateControls() {
        const fav = doc.querySelector('[data-action="favorites"]');
        if (fav) { fav.classList.toggle('is-active', state.favoriteOnly); fav.setAttribute('aria-pressed', String(state.favoriteOnly)); fav.querySelector('i').className = `fa-${state.favoriteOnly ? 'solid' : 'regular'} fa-star`; }
        doc.querySelectorAll('[data-view]').forEach(button => { const active = button.dataset.view === state.view; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); });
        const publicSearch = doc.getElementById('publicSearch'); const inline = doc.getElementById('publicInlineSearch');
        if (publicSearch && publicSearch.value !== state.query) publicSearch.value = state.query;
        if (inline && inline.value !== state.query) inline.value = state.query;
    }

    function updateQuery(value) {
        state.query = String(value || '').trim();
        const legacy = doc.getElementById('searchInput');
        if (legacy && legacy.value !== value) legacy.value = value;
        renderCountries();
    }

    function openCountry(id) {
        const country = state.countries.find(item => String(item.id) === String(id));
        if (!country) return;
        if (typeof data.addRecent === 'function') state.recent = data.addRecent(country.id, 8, null, RECENT_KEY);
        else state.recent = [String(country.id), ...state.recent.filter(item => item !== String(country.id))].slice(0, 8);
        if (typeof root.showDetail === 'function') root.showDetail(country.id);
        renderRecent();
        if (root.innerWidth < 1024) openDrawer();
        else doc.getElementById('detailSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function openDrawer() {
        if (root.innerWidth >= 1024) return;
        doc.body.classList.add('public-detail-drawer-open');
        const backdrop = doc.getElementById('publicDrawerBackdrop');
        if (backdrop) backdrop.hidden = false;
        doc.querySelector('.public-drawer-close')?.focus({ preventScroll: true });
    }

    function closeDrawer() {
        doc.body.classList.remove('public-detail-drawer-open');
        const backdrop = doc.getElementById('publicDrawerBackdrop');
        if (backdrop) backdrop.hidden = true;
    }

    function toggleFavorite(id) {
        if (typeof data.toggleFavorite === 'function') state.favorites = data.toggleFavorite(id, null, FAVORITES_KEY);
        else state.favorites = state.favorites.includes(String(id)) ? state.favorites.filter(item => item !== String(id)) : [...state.favorites, String(id)];
        renderCountries();
    }

    function toggleBasket(id) {
        const value = String(id);
        state.basket = state.basket.includes(value) ? state.basket.filter(item => item !== value) : (state.basket.length >= 2 ? [state.basket[1], value] : [...state.basket, value]);
        renderCountries();
    }

    function compareBasket() {
        if (state.basket.length < 2) return;
        const [first, second] = state.basket;
        closeDrawer();
        if (typeof root.showDetail === 'function') root.showDetail(first);
        if (typeof root.startComparison === 'function') root.startComparison(second);
        doc.getElementById('detailSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function resetFilters() {
        state.query = ''; state.favoriteOnly = false; state.sort = 'rank';
        const select = doc.getElementById('publicSort'); if (select) select.value = state.sort;
        renderCountries();
    }

    function handleAction(event) {
        const actionEl = event.target.closest('[data-action], [data-view]');
        if (!actionEl) return;
        const action = actionEl.dataset.action;
        if (action === 'open-country') { event.preventDefault(); openCountry(actionEl.dataset.countryId); }
        if (action === 'favorite') { event.preventDefault(); event.stopPropagation(); toggleFavorite(actionEl.dataset.countryId); }
        if (action === 'basket') { event.preventDefault(); event.stopPropagation(); toggleBasket(actionEl.dataset.countryId); }
        if (action === 'favorites') { state.favoriteOnly = !state.favoriteOnly; renderCountries(); }
        if (action === 'clear-basket') { state.basket = []; renderCountries(); }
        if (action === 'compare-basket') compareBasket();
        if (action === 'reset') resetFilters();
        if (action === 'retry') loadCountries(true);
        if (action === 'simulate' && typeof root.openScenarioModal === 'function') root.openScenarioModal();
        if (action === 'map') doc.getElementById('globe-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (action === 'close-drawer') closeDrawer();
        if (actionEl.dataset.view) { state.view = actionEl.dataset.view; renderCountries(); }
    }

    function bindEvents() {
        doc.addEventListener('click', handleAction);
        root.addEventListener('ww:yearchange', applyYear);
        root.addEventListener('ww:langchange', () => { renderMetrics(); if (state.countries.length) renderCountries(); });
        doc.addEventListener('keydown', event => {
            const target = event.target.closest('[data-action="open-country"]');
            if (target && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openCountry(target.dataset.countryId); }
            if (event.key === 'Escape') {
                closeDrawer();
                if (typeof root.closeSpecModal === 'function' && !doc.getElementById('specModal')?.classList.contains('hidden')) root.closeSpecModal();
                if (typeof root.closeCompareModal === 'function' && !doc.getElementById('compareModal')?.classList.contains('hidden')) root.closeCompareModal();
                if (typeof root.closeAllianceModal === 'function' && !doc.getElementById('allianceModal')?.classList.contains('hidden')) root.closeAllianceModal();
            }
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); doc.getElementById('publicSearch')?.focus(); }
        });
        doc.getElementById('publicSearchForm')?.addEventListener('submit', event => { event.preventDefault(); doc.getElementById('publicInlineSearch')?.focus(); });
        doc.getElementById('publicSearch')?.addEventListener('input', event => updateQuery(event.target.value));
        doc.getElementById('publicInlineSearch')?.addEventListener('input', event => updateQuery(event.target.value));
        doc.getElementById('publicSort')?.addEventListener('change', event => { state.sort = event.target.value; renderCountries(); });
        doc.getElementById('publicDrawerBackdrop')?.addEventListener('click', closeDrawer);
        const legacySearch = doc.getElementById('searchInput');
        legacySearch?.addEventListener('input', event => { if (event.target.value !== state.query) updateQuery(event.target.value); });
    }

    async function loadCountries(force = false) {
        const error = doc.getElementById('publicError');
        const timeline = root.WwTimeline;
        const year = timeline.year;
        // Önbellekte yalnızca güncel yıl tutulur
        const cached = force || year !== timeline.BASE_YEAR ? [] : readCache();
        if (cached.length) { state.countries = cached; renderMetrics(); renderCountries(); }
        else setLoading(true);
        if (!root.WwApi?.getCountries) {
            showLoadError(new Error(t('Veri istemcisi hazır değil.')));
            return;
        }
        try {
            const list = await timeline.load(year, { force });
            if (timeline.year !== year) return; // yeni yıl ww:yearchange ile gelir
            if (!Array.isArray(list) || list.length === 0) throw new Error(t('Ülke verisi boş döndü.'));
            state.countries = list;
            if (year === timeline.BASE_YEAR) writeCache(list);
            if (error) error.hidden = true;
            renderMetrics(); renderCountries();
        } catch (err) {
            if (!state.countries.length) showLoadError(err);
            else ui.toast?.(t('Veriler güncellenemedi; önbellekteki görünüm gösteriliyor.'), { type: 'error' });
        }
    }

    function applyYear(event) {
        state.countries = event.detail.countries;
        const error = doc.getElementById('publicError');
        if (error) error.hidden = true;
        renderMetrics();
        renderCountries();
    }

    function showLoadError(error) {
        setLoading(false);
        const panel = doc.getElementById('publicError');
        const text = doc.getElementById('publicErrorText');
        if (panel) panel.hidden = false;
        if (text) text.textContent = error?.message || t('Bağlantınızı kontrol edip tekrar deneyin.');
    }

    // Silah puanı hesaplar (menziş, hız, aktif koruma, yerli geliştirme)
    function calculateWeaponScore(weapon) {
        if (!weapon) return 0;
        let score = 0;

        // Menzil puanı
        const range = Number(weapon.range?.match(/(\d+)/))?.[1] || 0;
        if (range > 200) score += 15;
        else if (range > 100) score += 12;
        else if (range > 50) score += 10;
        else if (range > 20) score += 8;
        else if (range > 0) score += 5;

        // Hız puanı
        const speed = weapon.speed?.toString() || '';
        if (speed.includes('Mach 6') || speed.includes('Mach 5')) score += 10;
        else if (speed.includes('Mach 4') || speed.includes('Mach 3')) score += 8;
        else if (speed.includes('Mach 2') || speed.includes('Mach')) score += 6;
        else if (speed.includes('km/s')) score += 5;

        // Kategori puanları
        const cat = weapon.category?.toLowerCase() || '';
        if (cat.includes('şifre') || cat.includes('füze')) score += 8;
        if (cat.includes('hava savunma') || cat.includes('sam')) score += 7;
        if (cat.includes('tank')) score += 6;
        if (cat.includes('uçak')) score += 5;

        // Yerli geliştirme bonusu
        const origin = weapon.origin?.toLowerCase() || '';
        if (origin.includes('türkiye') || origin.includes('türk')) score += 5;

        // Aktif koruma sistemi bonusu
        if (weapon.armament?.includes('APS') || weapon.armament?.includes('aktif')) score += 4;

        return Math.min(100, Math.max(0, score));
    }

    // Top 5 en iyi silahı önerir
    function getTopWeapons(country, limit = 5) {
        const weapons = root.WwApi?.getWeapons?.();
        if (!weapons || !Array.isArray(weapons)) return [];

        return weapons
            .map(w => ({
                ...w,
                score: calculateWeaponScore(w)
            }))
            .sort((a, b) => b.score - a.score)
            .slice(0, limit);
    }

    // Güç dengesi sınıflandırması
    function getForceBalanceClass(totalPower) {
        if (totalPower < 5000) return 'text-slate-400';
        if (totalPower < 15000) return 'text-amber-400';
        if (totalPower < 30000) return 'text-emerald-400';
        return 'text-rose-400';
    }

    // Paylaşılabilir karşılaştırma linki üretir
    function generateShareLink(countryId1, countryId2) {
        const base = window.location.origin + window.location.pathname;
        return `${base}?compare=${countryId1},${countryId2}`;
    }

    function observeMapLifecycle() {
        const globe = doc.getElementById('globe-section');
        if (!globe || !root.IntersectionObserver) return;
        const observer = new IntersectionObserver(entries => entries.forEach(entry => {
            const controls = root.worldGlobe?.controls?.();
            if (controls) controls.autoRotate = entry.isIntersecting;
        }), { threshold: 0.05 });
        observer.observe(globe);
        if (root.ResizeObserver) {
            const resize = new ResizeObserver(() => root.requestAnimationFrame(() => root.dispatchEvent(new Event('resize'))));
            resize.observe(globe);
        }
    }

    function start() {
        if (state.initialized) return;
        state.initialized = true;
        refreshPreferences();
        ensureShell();
        bindEvents();
        renderMetrics();
        loadCountries();
        observeMapLifecycle();
    }

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
    root.WwPublicApp = Object.freeze({ refresh: () => loadCountries(true), openCountry, closeDrawer, getState: () => ({ ...state }) });
})();
