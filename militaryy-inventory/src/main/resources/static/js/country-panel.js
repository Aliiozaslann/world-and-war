/* Ülke detayındaki güç özeti: puan halkası, dünya liderine göre kuvvet barları ve yıl değişimleri. */
(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const escapeHtml = value => root.WwUI ? root.WwUI.escapeHtml(value) : String(value ?? '');
    const format = value => Number(value || 0).toLocaleString('tr-TR');

    // Kategori ağırlıkları index.html'deki calculateForceScore ile aynıdır
    const DOMAINS = Object.freeze([
        { key: 'land', label: 'Kara', icon: 'fa-shield-halved', tab: 'land', weights: { activePersonnel: 1 / 10000, mainBattleTanks: 8, armoredVehicles: 1.5, selfPropelledArtillery: 4, rocketArtillery: 6 } },
        { key: 'air', label: 'Hava', icon: 'fa-jet-fighter', tab: 'air', weights: { fighterAircraft: 12, attackHelicopters: 7, ucavAndDrones: 2, transportAndTanker: 1 } },
        { key: 'naval', label: 'Deniz', icon: 'fa-ship', tab: 'naval', weights: { aircraftCarriers: 80, submarines: 15, destroyersAndFrigates: 8, corvettesAndPatrol: 3 } },
        { key: 'defense', label: 'Hava Savunma', icon: 'fa-satellite-dish', tab: 'airDefense', weights: { strategicLongRange: 12, mediumShortRange: 7, pointDefenseAndGun: 2 } },
        { key: 'drone', label: 'SİHA', icon: 'fa-plane-up', tab: 'air', weights: { ucavAndDrones: 1 } }
    ]);

    const CATEGORY_LABELS = Object.freeze({
        mainBattleTanks: 'Tank', armoredVehicles: 'Zırhlı', selfPropelledArtillery: 'Obüs', rocketArtillery: 'ÇNRA',
        fighterAircraft: 'Savaş uçağı', attackHelicopters: 'Helikopter', ucavAndDrones: 'SİHA', transportAndTanker: 'Nakliye/Tanker',
        aircraftCarriers: 'Uçak gemisi/Amfibi', submarines: 'Denizaltı', destroyersAndFrigates: 'Muhrip/Fırkateyn', corvettesAndPatrol: 'Korvet/Devriye',
        strategicLongRange: 'Uzun menzil HSS', mediumShortRange: 'Orta/Alçak HSS', pointDefenseAndGun: 'Nokta savunma'
    });

    const domainScore = (metrics, weights) => Object.entries(weights)
        .reduce((total, [name, weight]) => total + Number(metrics?.[name] || 0) * weight, 0);

    /** Her kuvvet için ülkenin lider ülkeye oranı (%) ve listedeki yeri. */
    function domainStandings(country, countries) {
        return DOMAINS.map(domain => {
            const own = domainScore(country.timeline?.metrics, domain.weights);
            let best = 0;
            let ahead = 0;
            countries.forEach(other => {
                const score = domainScore(other.timeline?.metrics, domain.weights);
                if (score > best) best = score;
                if (score > own) ahead += 1;
            });
            return { ...domain, percent: best > 0 ? (own / best) * 100 : 0, position: own > 0 ? ahead + 1 : null };
        });
    }

    function powerRing(country, countries) {
        const score = country.timeline.powerScore;
        const best = Math.max(...countries.map(other => other.timeline?.powerScore || 0), 1);
        const share = Math.max(0, Math.min(1, score / best));
        const length = 2 * Math.PI * 42;
        return `<div class="ww-ring" role="img" aria-label="Güç puanı ${format(score)}">
            <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="42" class="ww-ring-track"></circle>
                <circle cx="50" cy="50" r="42" class="ww-ring-value" stroke-dasharray="${(length * share).toFixed(1)} ${length.toFixed(1)}"></circle>
            </svg>
            <div class="ww-ring-text"><strong>${format(score)}</strong><span>Güç puanı</span></div>
        </div>`;
    }

    function events(title, icon, list, tone) {
        if (!list?.length) return '';
        const chips = list.map(event => `<button type="button" class="ww-chip is-${tone}" data-model="${escapeHtml(event.name)}" onclick="showSpecPopup(this.dataset.model)">
            <span class="ww-chip-cat">${CATEGORY_LABELS[event.category] || ''}</span><span>${escapeHtml(event.name)}</span><b>${tone === 'in' ? '+' : '−'}${format(event.count)}</b></button>`).join('');
        return `<div class="ww-events"><span class="ww-events-title is-${tone}"><i class="fa-solid ${icon}" aria-hidden="true"></i>${title}</span><div class="ww-chips">${chips}</div></div>`;
    }

    function overview(country, countries) {
        const timeline = country.timeline;
        if (!timeline) return '';
        const badge = root.WwTimeline.deltaBadge;
        const bars = domainStandings(country, countries).map(domain => `
            <button type="button" class="ww-domain" onclick="setTab('${domain.tab}')" aria-label="${domain.label}: lider ülkenin yüzde ${Math.round(domain.percent)} düzeyinde">
                <span class="ww-domain-head"><span><i class="fa-solid ${domain.icon}" aria-hidden="true"></i>${domain.label}</span><span class="ww-domain-rank">${domain.position ? `#${domain.position}` : '—'}</span></span>
                <span class="ww-domain-track"><span style="width:${Math.max(domain.percent > 0 ? 1.5 : 0, domain.percent).toFixed(1)}%"></span></span>
                <span class="ww-domain-value">%${domain.percent > 0 && domain.percent < 1 ? '<1' : Math.round(domain.percent)}</span>
            </button>`).join('');
        const previous = timeline.year - 1;
        const none = timeline.changes && !timeline.entered.length && !timeline.retired.length
            ? `<p class="ww-note">${previous} yılına göre envantere yeni giren veya tamamen çıkan sistem yok.</p>` : '';
        const basis = timeline.year === root.WwTimeline.BASE_YEAR ? ''
            : `<p class="ww-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${timeline.year < root.WwTimeline.BASE_YEAR
                ? 'Geçmiş yıl adetleri açık kaynaklara dayalı yaklaşık değerlerdir; ara yıllar enterpolasyonla hesaplanır.'
                : 'Projeksiyon, ilan edilmiş teslimat ve emeklilik planlarına dayalı tahmindir; kesin veri değildir.'}</p>`;
        return `<div class="ww-overview">
                <div class="ww-power">${powerRing(country, countries)}
                    <div class="ww-power-side">
                        <div><span class="ww-label">Sıralama</span><strong>#${country.rank}</strong>${badge(timeline.rankChange)}</div>
                        <div><span class="ww-label">Aktif personel</span><strong>${format(country.activePersonnel)}</strong>${badge(timeline.changes?.activePersonnel)}</div>
                        <div><span class="ww-label">Puan değişimi</span><strong>${timeline.powerScoreChange ? '' : timeline.changes ? 'Değişmedi' : '—'}</strong>${badge(timeline.powerScoreChange)}</div>
                    </div>
                </div>
                <div class="ww-domains"><span class="ww-label">Lider ülkeye göre kuvvet düzeyi · ${countries.length} ülke içindeki sıra</span>${bars}</div>
            </div>
            ${events(`${timeline.year} yılında envantere girenler`, 'fa-circle-plus', timeline.entered, 'in')}
            ${events(`${timeline.year} yılında envanterden çıkanlar`, 'fa-circle-minus', timeline.retired, 'out')}
            ${none}${basis}`;
    }

    root.WwCountryPanel = Object.freeze({ overview, domainStandings, CATEGORY_LABELS });
})();
