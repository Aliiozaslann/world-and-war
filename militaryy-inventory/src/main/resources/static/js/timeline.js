/* Zaman çizelgesi: seçili yılın tek kaynağı. Ülke listesini yıla göre yükler, üstteki
   zaman kontrol barını yönetir ve değişikliği "ww:yearchange" olayıyla duyurur. */
(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const MIN_YEAR = 2010;
    const BASE_YEAR = 2026;
    const MAX_YEAR = 2030;
    const DEBOUNCE_MS = 140;
    const { t } = root.WwI18n;

    const ERAS = Object.freeze({
        past: Object.freeze({ key: 'past', label: 'TARİHSEL VERİ', icon: 'fa-clock-rotate-left' }),
        current: Object.freeze({ key: 'current', label: 'GÜNCEL ENVANTER', icon: 'fa-satellite-dish' }),
        future: Object.freeze({ key: 'future', label: 'STRATEJİK PROJEKSİYON', icon: 'fa-chart-line' })
    });

    const eraOf = year => year < BASE_YEAR ? ERAS.past : year === BASE_YEAR ? ERAS.current : ERAS.future;

    /** Geçersiz değerde güncel yıla, aralık dışında en yakın sınıra döner. */
    function clampYear(value) {
        const year = value === null || value === '' ? NaN : Math.round(Number(value));
        if (!Number.isFinite(year)) return BASE_YEAR;
        return Math.min(MAX_YEAR, Math.max(MIN_YEAR, year));
    }

    const formatDelta = value => `${value > 0 ? '+' : '−'}${Math.abs(value).toLocaleString(root.WwI18n.locale)}`;

    /** Önceki yıla göre fark rozeti; değişim yoksa boş metin. */
    function deltaBadge(value, unit = '') {
        const change = Number(value);
        if (!Number.isFinite(change) || change === 0) return '';
        const up = change > 0;
        const text = `${formatDelta(change)}${unit}`;
        return `<span class="ww-delta ${up ? 'is-up' : 'is-down'}" title="${t('Bir önceki yıla göre {change}', { change: text })}"><i class="fa-solid ${up ? 'fa-arrow-up' : 'fa-arrow-down'}" aria-hidden="true"></i>${text}</span>`;
    }

    const cache = new Map();
    let selectedYear = BASE_YEAR; // barda görünen
    let loadedYear = BASE_YEAR;   // ekrandaki verinin yılı
    let debounceTimer = null;
    let bar = null;

    function load(year, { force = false } = {}) {
        const target = clampYear(year);
        if (force) cache.delete(target);
        if (!cache.has(target)) {
            const request = root.WwApi.getCountries(target).then(list => {
                if (!Array.isArray(list)) throw new Error(t('Ülke verisi alınamadı.'));
                return list;
            });
            request.catch(() => cache.delete(target));
            cache.set(target, request);
        }
        return cache.get(target);
    }

    function syncUrl(year) {
        try {
            const url = new URL(root.location.href);
            if (year === BASE_YEAR) url.searchParams.delete('year');
            else url.searchParams.set('year', String(year));
            root.history.replaceState(root.history.state, '', url);
        } catch (_) { /* adres çubuğu güncellenemese de seçim geçerlidir */ }
    }

    async function apply(year) {
        bar?.setAttribute('aria-busy', 'true');
        try {
            const countries = await load(year);
            if (year !== selectedYear) return; // kullanıcı bu arada başka yıl seçti
            loadedYear = year;
            syncUrl(year);
            root.dispatchEvent(new CustomEvent('ww:yearchange', { detail: { year, countries } }));
        } catch (error) {
            if (year !== selectedYear) return;
            selectedYear = loadedYear;
            renderBar();
            root.WwUI?.toast?.(t('{year} envanteri yüklenemedi: {error}', { year, error: error.message }), { type: 'error' });
        } finally {
            if (year === selectedYear || selectedYear === loadedYear) bar?.setAttribute('aria-busy', 'false');
        }
    }

    function setYear(value) {
        const year = clampYear(value);
        if (year === selectedYear) return;
        selectedYear = year;
        renderBar();
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => apply(year), DEBOUNCE_MS);
    }

    function renderBar() {
        if (!bar) return;
        const era = eraOf(selectedYear);
        bar.dataset.era = era.key;
        bar.querySelector('[data-time-year]').textContent = selectedYear;
        const badge = bar.querySelector('[data-time-badge]');
        badge.innerHTML = `<i class="fa-solid ${era.icon}" aria-hidden="true"></i><span>${t(era.label)}</span>`;
        const slider = bar.querySelector('input[type="range"]');
        slider.value = selectedYear;
        slider.setAttribute('aria-valuetext', `${selectedYear}, ${t(era.label).toLocaleLowerCase(root.WwI18n.locale)}`);
        slider.style.setProperty('--fill', `${((selectedYear - MIN_YEAR) / (MAX_YEAR - MIN_YEAR)) * 100}%`);
        bar.querySelector('[data-time-step="-1"]').disabled = selectedYear === MIN_YEAR;
        bar.querySelector('[data-time-step="1"]').disabled = selectedYear === MAX_YEAR;
        bar.querySelectorAll('[data-time-jump]').forEach(button => {
            const active = Number(button.dataset.timeJump) === selectedYear;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
        });
    }

    function trackHeaderHeight() {
        const header = bar.closest('header');
        if (!header) return;
        const update = () => root.document.documentElement.style.setProperty('--ww-header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
        update();
        if (root.ResizeObserver) new ResizeObserver(update).observe(header);
        else root.addEventListener('resize', update);
    }

    function start() {
        bar = root.document.getElementById('timeControlBar');
        if (!bar) return;
        bar.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.dataset.timeStep) setYear(selectedYear + Number(button.dataset.timeStep));
            else if (button.dataset.timeJump) setYear(button.dataset.timeJump);
        });
        bar.querySelector('input[type="range"]').addEventListener('input', event => setYear(event.target.value));
        renderBar();
        root.addEventListener('ww:langchange', renderBar);
        trackHeaderHeight();
        const active = bar.querySelector('.is-active');
        const strip = active?.parentElement;
        if (strip) strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    }

    if (root.document) {
        selectedYear = loadedYear = clampYear(new URLSearchParams(root.location.search).get('year'));
        if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
        else start();
    }

    root.WwTimeline = Object.freeze({
        MIN_YEAR, BASE_YEAR, MAX_YEAR,
        eraOf, clampYear, deltaBadge, load, setYear,
        get year() { return selectedYear; }
    });
})();
