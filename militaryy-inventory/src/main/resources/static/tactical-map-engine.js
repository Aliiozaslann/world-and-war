/**
 * ============================================================================
 * WORLD AND WAR — GERÇEK COĞRAFİ HARİTA & CEPHE KONTROL SAVAŞ MOTORU
 * ============================================================================
 * - Tüm ülkelerin gerçek GeoJSON sınır ve kıyı poligonlarını çizer.
 * - Saldıran kazanırsa savunan ülkenin haritasından zafer oranına göre parça boyanır.
 * - Savunan deniz cephesinde kazanırsa gerçek kıyı şeridinden denize doğru hakimiyet sahası açılır.
 * - Gemiler yalnızca gerçek deniz piksellerinde, tank ve obüsler yalnızca karada konuşlanır.
 * - %100 deterministiktir (Math.random kullanılmaz).
 */
(function () {
    const GEOJSON_URL = 'https://raw.githubusercontent.com/vasturiano/globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson';
    const { t } = window.WwI18n;
    let cachedGeoFeatures = null;
    let geoFetchPromise = null;

    // GeoJSON ülke isimleri ve ISO kodları için eşleştirme tablosu
    const GEO_ALIAS_MAP = {
        'usa': { iso: 'US', names: ['united states of america', 'united states'] },
        'uk': { iso: 'GB', names: ['united kingdom'] },
        'turkey': { iso: 'TR', names: ['turkey', 'türkiye'] },
        'greece': { iso: 'GR', names: ['greece'] },
        'russia': { iso: 'RU', names: ['russia', 'russian federation'] },
        'france': { iso: 'FR', names: ['france'] },
        'norway': { iso: 'NO', names: ['norway'] },
        'south-korea': { iso: 'KR', names: ['south korea', 'korea, rep.'] },
        'north-korea': { iso: 'KP', names: ['north korea', 'dem. rep. korea'] },
        'czechia': { iso: 'CZ', names: ['czechia', 'czech republic'] },
        'uae': { iso: 'AE', names: ['united arab emirates'] },
        'saudi-arabia': { iso: 'SA', names: ['saudi arabia'] },
        'south-africa': { iso: 'ZA', names: ['south africa'] },
        'north-macedonia': { iso: 'MK', names: ['macedonia', 'north macedonia'] }
    };

    // Özel tanımlı cepheler için gerçek taarruz yön vektörleri (+x doğu, +y güney)
    const FRONT_DIRECTION_PRESETS = {
        'tr_med': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (DOĞU AKDENİZ)' },
        'tr_aegean': { vx: 1.0, vy: 0.0, label: 'BATIDAN (EGE DENİZİ)' },
        'tr_blacksea': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (KARADENİZ)' },
        'tr_thrace': { vx: 0.85, vy: 0.52, label: 'KUZEYBATIDAN (TRAKYA)' },
        'tr_east': { vx: -1.0, vy: 0.0, label: 'DOĞUDAN (DOĞU ANADOLU)' },
        'tr_south': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (GÜNEY SINIRI)' },
        'arm_tr': { vx: 1.0, vy: 0.0, label: 'BATIDAN (TÜRKİYE SINIRI)' },
        'arm_az': { vx: -0.92, vy: -0.38, label: 'DOĞUDAN (AZERBAYCAN SINIRI)' },
        'arm_ge': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (GÜRCİSTAN SINIRI)' },
        'arm_ir': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (İRAN SINIRI)' },
        'gr_aegean': { vx: -1.0, vy: 0.0, label: 'DOĞUDAN (EGE DENİZİ)' },
        'gr_med': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (AKDENİZ)' },
        'gr_evros': { vx: -0.88, vy: 0.46, label: 'KUZEYDOĞUDAN (MERİÇ HATTI)' },
        'gr_north': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (BALKAN SINIRI)' },
        'us_atlantic': { vx: -1.0, vy: 0.0, label: 'DOĞUDAN (ATLANTİK KIYISI)' },
        'us_pacific': { vx: 1.0, vy: 0.0, label: 'BATIDAN (PASİFİK KIYISI)' },
        'us_north': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (KANADA SINIRI)' },
        'us_south': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (MEKSİKA SINIRI)' },
        'ru_west': { vx: 1.0, vy: 0.0, label: 'BATIDAN (BATI OVASI)' },
        'ru_caucasus': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (KAFKASYA)' },
        'ru_blacksea': { vx: 0.35, vy: -0.93, label: 'GÜNEYBATIDAN (KARADENİZ)' },
        'ru_baltic': { vx: 0.85, vy: 0.52, label: 'KUZEYBATIDAN (BALTIK)' },
        'ir_gulf': { vx: 0.2, vy: -0.98, label: 'GÜNEYDEN (BASRA KÖRFEZİ)' },
        'ir_west': { vx: 1.0, vy: 0.0, label: 'BATIDAN (ZAGROS HATTI)' },
        'ir_east': { vx: -1.0, vy: 0.0, label: 'DOĞUDAN (DOĞU ÇÖL SINIRI)' },
        'il_med': { vx: 1.0, vy: 0.0, label: 'BATIDAN (AKDENİZ KIYISI)' },
        'il_north': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (GOLAN HATTI)' },
        'il_south': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (SİNA SINIRI)' },
        'ua_east': { vx: -1.0, vy: 0.0, label: 'DOĞUDAN (DONBAS HATTI)' },
        'ua_blacksea': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (KARADENİZ)' },
        'ua_west': { vx: 1.0, vy: 0.0, label: 'BATIDAN (KARPAT HATTI)' },
        'az_arm': { vx: 1.0, vy: 0.0, label: 'BATIDAN (ZENGEZUR HATTI)' },
        'az_ru': { vx: 0.0, vy: 1.0, label: 'KUZEYDEN (KAFKASYA)' },
        'az_ir': { vx: 0.0, vy: -1.0, label: 'GÜNEYDEN (ARAS HATTI)' }
    };

    // Deterministik konum dağıtıcı (her çalıştırmada birebir aynı sonuç)
    function detHash(seed) {
        const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
        return x - Math.floor(x);
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
    }

    // Harita verisini önce 3D küreden anında çek, yoksa GeoJSON indir
    function ensureGeoFeatures() {
        if (window.worldGlobe && typeof window.worldGlobe.polygonsData === 'function') {
            const loaded = window.worldGlobe.polygonsData();
            if (Array.isArray(loaded) && loaded.length > 0) {
                cachedGeoFeatures = loaded;
                return Promise.resolve(cachedGeoFeatures);
            }
        }
        if (cachedGeoFeatures && cachedGeoFeatures.length > 0) {
            return Promise.resolve(cachedGeoFeatures);
        }
        if (!geoFetchPromise) {
            geoFetchPromise = fetch(GEOJSON_URL)
                .then(res => res.json())
                .then(data => {
                    cachedGeoFeatures = Array.isArray(data?.features) ? data.features : [];
                    return cachedGeoFeatures;
                })
                .catch(err => {
                    console.warn('Coğrafi harita verisi yüklenemedi:', err);
                    cachedGeoFeatures = [];
                    return [];
                });
        }
        return geoFetchPromise;
    }

    // Sayfa açılır açılmaz haritayı önbelleğe hazırla
    ensureGeoFeatures();

    function findCountryFeature(country, features) {
        if (!country || !Array.isArray(features) || features.length === 0) return null;
        const idLower = String(country.id || '').toLowerCase().trim();
        const nameLower = String(country.name || '').toLowerCase().trim();
        const flagUpper = String(country.flagCode || '').toUpperCase().trim();
        const alias = GEO_ALIAS_MAP[idLower];

        // 1. ISO kodu eşleşmesi
        let match = features.find(f => {
            const p = f.properties || {};
            const iso = String(p.ISO_A2 || '').toUpperCase();
            const isoEh = String(p.ISO_A2_EH || '').toUpperCase();
            if (flagUpper && flagUpper !== '-99' && (iso === flagUpper || isoEh === flagUpper)) return true;
            if (alias?.iso && (iso === alias.iso || isoEh === alias.iso)) return true;
            return false;
        });
        if (match) return match;

        // 2. İsim ve takma ad eşleşmesi
        return features.find(f => {
            const p = f.properties || {};
            const fn = String(p.NAME || '').toLowerCase();
            const fa = String(p.ADMIN || '').toLowerCase();
            const fs = String(p.SOVEREIGNT || '').toLowerCase();
            if (fn === idLower || fa === idLower || fn === nameLower || fa === nameLower) return true;
            if (alias?.names && alias.names.some(n => fn === n || fa === n || fs === n)) return true;
            return false;
        }) || null;
    }

    function extractOuterRings(feature) {
        if (!feature || !feature.geometry) return [];
        const { type, coordinates } = feature.geometry;
        let rawRings = [];
        if (type === 'Polygon' && Array.isArray(coordinates?.[0])) {
            rawRings = [coordinates[0]];
        } else if (type === 'MultiPolygon' && Array.isArray(coordinates)) {
            rawRings = coordinates.map(poly => poly?.[0]).filter(Boolean);
        }
        return rawRings.filter(ring => {
            if (!Array.isArray(ring) || ring.length < 3) return false;
            let minLon = Infinity, maxLon = -Infinity;
            for (const pt of ring) {
                if (pt[0] < minLon) minLon = pt[0];
                if (pt[0] > maxLon) maxLon = pt[0];
            }
            return (maxLon - minLon) < 180;
        });
    }

    function computeRingBounds(ring) {
        let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
        for (const pt of ring) {
            if (pt[0] < minLon) minLon = pt[0];
            if (pt[0] > maxLon) maxLon = pt[0];
            if (pt[1] < minLat) minLat = pt[1];
            if (pt[1] > maxLat) maxLat = pt[1];
        }
        return {
            minLon, maxLon, minLat, maxLat,
            cx: (minLon + maxLon) / 2,
            cy: (minLat + maxLat) / 2,
            area: Math.max(0.01, (maxLon - minLon) * (maxLat - minLat))
        };
    }

    // Denizaşırı uzak adaların kamerayı bozmaması için ülkenin anakarasını odakla
    function getPrimaryRings(feature, country) {
        const rings = extractOuterRings(feature);
        if (rings.length <= 1) return rings;
        const withBounds = rings.map(ring => ({ ring, b: computeRingBounds(ring) }));
        const refCoord = (typeof COUNTRY_COORDS !== 'undefined' && country && COUNTRY_COORDS[country.id])
            ? COUNTRY_COORDS[country.id]
            : null;

        let anchor;
        if (refCoord) {
            withBounds.sort((a, b) => {
                const distA = Math.hypot(a.b.cy - refCoord[0], a.b.cx - refCoord[1]) - Math.log(a.b.area + 1) * 4;
                const distB = Math.hypot(b.b.cy - refCoord[0], b.b.cx - refCoord[1]) - Math.log(b.b.area + 1) * 4;
                return distA - distB;
            });
            anchor = withBounds[0];
        } else {
            withBounds.sort((a, b) => b.b.area - a.b.area);
            anchor = withBounds[0];
        }

        const anchorSpan = Math.max(anchor.b.maxLon - anchor.b.minLon, anchor.b.maxLat - anchor.b.minLat);
        const maxDist = Math.max(12, anchorSpan * 1.15);

        return withBounds
            .filter(item => {
                if (country?.id === 'russia' && item.b.cx < 0) return false;
                return Math.hypot(item.b.cx - anchor.b.cx, item.b.cy - anchor.b.cy) <= maxDist;
            })
            .map(item => item.ring);
    }

    // Nokta poligon içinde mi kontrolü (kara/deniz ayrımı için)
    function pointInRing(lon, lat, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0], yi = ring[i][1];
            const xj = ring[j][0], yj = ring[j][1];
            const intersect = ((yi > lat) !== (yj > lat)) &&
                (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-9) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function pointInRings(lon, lat, rings) {
        for (const ring of rings) {
            if (pointInRing(lon, lat, ring)) return true;
        }
        return false;
    }

    function computeAttackVector(c1, c2, frontObj, defBounds, nearbyLandRings) {
        if (frontObj && FRONT_DIRECTION_PRESETS[frontObj.id]) {
            const p = FRONT_DIRECTION_PRESETS[frontObj.id];
            const len = Math.hypot(p.vx, p.vy) || 1;
            return { vx: p.vx / len, vy: p.vy / len, label: t(p.label) };
        }

        const coordsMap = (typeof COUNTRY_COORDS !== 'undefined') ? COUNTRY_COORDS : {};
        const p1 = coordsMap[c1?.id];
        const p2 = coordsMap[c2?.id] || [defBounds.cy, defBounds.cx];

        let baseVx = 1, baseVy = 0;
        if (p1 && p2 && (p1[0] !== p2[0] || p1[1] !== p2[1])) {
            const dx = p2[1] - p1[1];
            const dy = -(p2[0] - p1[0]);
            const len = Math.hypot(dx, dy) || 1;
            baseVx = dx / len;
            baseVy = dy / len;
        }

        // Deniz cephesinde savunanın etrafındaki gerçek açık su yönünü bul
        if (frontObj?.isSea) {
            const radiusLon = Math.max(2.2, (defBounds.maxLon - defBounds.minLon) * 0.72);
            const radiusLat = Math.max(1.8, (defBounds.maxLat - defBounds.minLat) * 0.72);
            const candidates = [
                { name: 'GÜNEYDEN (DENİZ)', vx: 0, vy: -1 },
                { name: 'BATIDAN (DENİZ)', vx: 1, vy: 0 },
                { name: 'DOĞUDAN (DENİZ)', vx: -1, vy: 0 },
                { name: 'KUZEYDEN (DENİZ)', vx: 0, vy: 1 },
                { name: 'GÜNEYBATIDAN (DENİZ)', vx: 0.707, vy: -0.707 },
                { name: 'GÜNEYDOĞUDAN (DENİZ)', vx: -0.707, vy: -0.707 },
                { name: 'KUZEYBATIDAN (DENİZ)', vx: 0.707, vy: 0.707 },
                { name: 'KUZEYDOĞUDAN (DENİZ)', vx: -0.707, vy: 0.707 }
            ];

            let best = null, bestScore = -999;
            for (const cand of candidates) {
                const sampleLon = defBounds.cx - cand.vx * radiusLon;
                const sampleLat = defBounds.cy + cand.vy * radiusLat;
                if (!pointInRings(sampleLon, sampleLat, nearbyLandRings)) {
                    const align = cand.vx * baseVx + cand.vy * baseVy;
                    if (align > bestScore) { bestScore = align; best = cand; }
                }
            }
            if (best) return { vx: best.vx, vy: best.vy, label: t(best.name) };
        }
        return { vx: baseVx, vy: baseVy, label: t('{country} İSTİKAMETİ', { country: (c1?.name || t('SALDIRAN')).toUpperCase() }) };
    }

    function traceRingsPath(ctx, rings, project) {
        ctx.beginPath();
        for (const ring of rings) {
            if (!ring || ring.length < 3) continue;
            const first = project(ring[0][0], ring[0][1]);
            ctx.moveTo(first.x, first.y);
            for (let i = 1; i < ring.length; i++) {
                const pt = project(ring[i][0], ring[i][1]);
                ctx.lineTo(pt.x, pt.y);
            }
            ctx.closePath();
        }
    }

    function createTacticalPattern(ctx, strokeColor, spacing = 10) {
        const pCanvas = document.createElement('canvas');
        pCanvas.width = spacing;
        pCanvas.height = spacing;
        const pCtx = pCanvas.getContext('2d');
        pCtx.strokeStyle = strokeColor;
        pCtx.lineWidth = 1.5;
        pCtx.beginPath();
        pCtx.moveTo(0, spacing);
        pCtx.lineTo(spacing, 0);
        pCtx.stroke();
        return ctx.createPattern(pCanvas, 'repeat');
    }

    function traceFrontSweepHalfPlane(ctx, vx, vy, backProj, frontProj, centerPerp, halfPerpSpan, tick, waveAmp = 14) {
        const px = -vy, py = vx, steps = 40;
        ctx.beginPath();
        ctx.moveTo(vx * backProj + px * (centerPerp - halfPerpSpan), vy * backProj + py * (centerPerp - halfPerpSpan));
        for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const perp = (centerPerp - halfPerpSpan) + frac * (halfPerpSpan * 2);
            const wave = Math.sin(frac * Math.PI * 5 + tick * 0.04) * waveAmp
                + Math.cos(frac * Math.PI * 9 - tick * 0.025) * (waveAmp * 0.45);
            const curProj = frontProj + wave;
            ctx.lineTo(vx * curProj + px * perp, vy * curProj + py * perp);
        }
        ctx.lineTo(vx * backProj + px * (centerPerp + halfPerpSpan), vy * backProj + py * (centerPerp + halfPerpSpan));
        ctx.closePath();
    }

    function strokeFrontlineEdge(ctx, vx, vy, frontProj, centerPerp, halfPerpSpan, tick, color, waveAmp = 14) {
        const px = -vy, py = vx, steps = 40;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const perp = (centerPerp - halfPerpSpan) + frac * (halfPerpSpan * 2);
            const wave = Math.sin(frac * Math.PI * 5 + tick * 0.04) * waveAmp
                + Math.cos(frac * Math.PI * 9 - tick * 0.025) * (waveAmp * 0.45);
            const curProj = frontProj + wave;
            const x = vx * curProj + px * perp;
            const y = vy * curProj + py * perp;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.2;
        ctx.shadowColor = color;
        ctx.shadowBlur = 16;
        ctx.stroke();
        ctx.restore();
    }

    async function runGeographicBattleAnimation(c1, c2, f1, f2, evalResult) {
        if (typeof battleAnimFrame !== 'undefined' && battleAnimFrame) {
            cancelAnimationFrame(battleAnimFrame);
        }

        const canvas = document.getElementById('tacticalMapCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const features = await ensureGeoFeatures();

        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(600, rect.width || window.innerWidth);
        const h = Math.max(400, rect.height || (window.innerHeight - 130));
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const defFeature = findCountryFeature(c2, features);
        const attFeature = findCountryFeature(c1, features);
        const defRings = defFeature ? getPrimaryRings(defFeature, c2) : [];
        const attRings = attFeature ? getPrimaryRings(attFeature, c1) : [];

        let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
        if (defRings.length > 0) {
            for (const ring of defRings) {
                for (const pt of ring) {
                    if (pt[0] < minLon) minLon = pt[0];
                    if (pt[0] > maxLon) maxLon = pt[0];
                    if (pt[1] < minLat) minLat = pt[1];
                    if (pt[1] > maxLat) maxLat = pt[1];
                }
            }
        } else {
            const ref = (typeof COUNTRY_COORDS !== 'undefined' && COUNTRY_COORDS[c2.id]) || [39, 35];
            minLon = ref[1] - 4; maxLon = ref[1] + 4;
            minLat = ref[0] - 3; maxLat = ref[0] + 3;
        }

        const defBounds = {
            minLon, maxLon, minLat, maxLat,
            cx: (minLon + maxLon) / 2,
            cy: (minLat + maxLat) / 2,
            wLon: Math.max(1.5, maxLon - minLon),
            hLat: Math.max(1.2, maxLat - minLat)
        };

        const viewPadLon = Math.max(defBounds.wLon * 0.95, 6);
        const viewPadLat = Math.max(defBounds.hLat * 0.95, 5);
        const viewMinLon = defBounds.minLon - viewPadLon;
        const viewMaxLon = defBounds.maxLon + viewPadLon;
        const viewMinLat = Math.max(-82, defBounds.minLat - viewPadLat);
        const viewMaxLat = Math.min(82, defBounds.maxLat + viewPadLat);

        const neighborList = [];
        const allNearbyLandRings = [];

        for (const feat of features) {
            const rings = extractOuterRings(feat);
            const inViewRings = rings.filter(ring => {
                const b = computeRingBounds(ring);
                return b.maxLon >= viewMinLon && b.minLon <= viewMaxLon &&
                    b.maxLat >= viewMinLat && b.minLat <= viewMaxLat;
            });
            if (inViewRings.length > 0) {
                neighborList.push({
                    feature: feat,
                    rings: inViewRings,
                    isDef: feat === defFeature,
                    isAtt: feat === attFeature
                });
                for (const r of inViewRings) allNearbyLandRings.push(r);
            }
        }

        const frontObj = evalResult.frontObj || { name: t('Harekat Sahası'), isSea: false, terrain: 'plains' };
        const attackVec = computeAttackVector(c1, c2, frontObj, defBounds, allNearbyLandRings);

        const cosLat = Math.max(0.25, Math.cos(defBounds.cy * Math.PI / 180));
        const shiftFactor = frontObj.isSea ? 0.34 : 0.22;
        const camCenterLon = defBounds.cx - attackVec.vx * (defBounds.wLon * shiftFactor);
        const camCenterLat = defBounds.cy + attackVec.vy * (defBounds.hLat * shiftFactor);

        const paddedSpanLon = defBounds.wLon * (frontObj.isSea ? 2.15 : 1.95);
        const paddedSpanLat = defBounds.hLat * (frontObj.isSea ? 2.15 : 1.95);

        const scaleX = (w * 0.88) / (paddedSpanLon * cosLat);
        const scaleY = (h * 0.82) / paddedSpanLat;
        const scale = Math.min(scaleX, scaleY);

        const project = (lon, lat) => ({
            x: w * 0.5 + (lon - camCenterLon) * cosLat * scale,
            y: h * 0.5 - (lat - camCenterLat) * scale
        });
        const unproject = (x, y) => ({
            lon: camCenterLon + (x - w * 0.5) / (cosLat * scale),
            lat: camCenterLat - (y - h * 0.5) / scale
        });

        const measureProjectionSpan = (rings, vx, vy) => {
            let minP = Infinity, maxP = -Infinity, minPerp = Infinity, maxPerp = -Infinity;
            const px = -vy, py = vx;
            for (const ring of rings) {
                for (const pt of ring) {
                    const s = project(pt[0], pt[1]);
                    const pVal = s.x * vx + s.y * vy;
                    const qVal = s.x * px + s.y * py;
                    if (pVal < minP) minP = pVal;
                    if (pVal > maxP) maxP = pVal;
                    if (qVal < minPerp) minPerp = qVal;
                    if (qVal > maxPerp) maxPerp = qVal;
                }
            }
            if (!Number.isFinite(minP)) {
                return { minP: w * 0.3, maxP: w * 0.7, span: w * 0.4, centerPerp: h * 0.5, halfPerp: h * 0.4 };
            }
            return {
                minP, maxP,
                span: Math.max(40, maxP - minP),
                centerPerp: (minPerp + maxPerp) / 2,
                halfPerp: Math.max(180, (maxPerp - minPerp) * 0.85)
            };
        };

        const defSpan = measureProjectionSpan(defRings, attackVec.vx, attackVec.vy);
        const attVisibleOnScreen = !frontObj.isSea && attRings.length > 0 && attRings.some(ring =>
            ring.some(pt => {
                const s = project(pt[0], pt[1]);
                return s.x >= 0 && s.x <= w && s.y >= 0 && s.y <= h;
            })
        );
        const attSpan = attVisibleOnScreen ? measureProjectionSpan(attRings, -attackVec.vx, -attackVec.vy) : null;

        const crimsonHatch = createTacticalPattern(ctx, 'rgba(254, 205, 211, 0.28)', 10);
        const skyHatch = createTacticalPattern(ctx, 'rgba(186, 230, 253, 0.30)', 11);
        const seaWaveHatch = createTacticalPattern(ctx, 'rgba(56, 189, 248, 0.25)', 12);

        // Gerçek kara/deniz noktalarında deterministik birlik yerleştirme
        const findPointsInZone = (count, wantSea, preferAttackerSide, seedOffset) => {
            const pts = [];
            const px = -attackVec.vy, py = attackVec.vx;
            for (let attempt = 0; attempt < 280 && pts.length < count; attempt++) {
                const h1 = detHash(seedOffset + attempt * 3.17);
                const h2 = detHash(seedOffset + attempt * 7.41 + 19);
                let targetProj;
                if (wantSea) {
                    const distOut = preferAttackerSide ? (0.35 + h1 * 0.75) : (0.06 + h1 * 0.34);
                    targetProj = defSpan.minP - defSpan.span * distOut;
                } else {
                    targetProj = preferAttackerSide
                        ? (frontObj.isSea ? defSpan.minP + defSpan.span * (0.04 + h1 * 0.22) : defSpan.minP - defSpan.span * (0.08 + h1 * 0.38))
                        : defSpan.minP + defSpan.span * (0.20 + h1 * 0.65);
                }
                const targetPerp = defSpan.centerPerp + (h2 - 0.5) * defSpan.halfPerp * 1.45;
                const sx = attackVec.vx * targetProj + px * targetPerp;
                const sy = attackVec.vy * targetProj + py * targetPerp;
                if (sx < 36 || sx > w - 36 || sy < 52 || sy > h - 52) continue;

                const geo = unproject(sx, sy);
                const inAnyLand = pointInRings(geo.lon, geo.lat, allNearbyLandRings);
                const inDefLand = defRings.length > 0 ? pointInRings(geo.lon, geo.lat, defRings) : inAnyLand;

                if (wantSea && !inAnyLand) pts.push({ x: sx, y: sy });
                else if (!wantSea && !preferAttackerSide && inDefLand) pts.push({ x: sx, y: sy });
                else if (!wantSea && preferAttackerSide && inAnyLand) pts.push({ x: sx, y: sy });
            }
            return pts;
        };

        const units = [];
        const addUnits = (side, forces) => {
            const isAtt = (side === 1);
            const shipCount = frontObj.isSea ? Math.min(8, Math.max((forces.carriers + forces.frigates + forces.subs + forces.corvettes) > 0 ? 2 : 0, Math.ceil((forces.carriers + forces.frigates + forces.subs) / 6))) : 0;
            const tankCount = Math.min(9, Math.max(forces.tanks > 0 ? 2 : 0, Math.ceil(forces.tanks / 180)));
            const artCount = Math.min(5, Math.max((forces.artillery + forces.rockets) > 0 ? 2 : 0, Math.ceil((forces.artillery + forces.rockets) / 140)));
            const jetCount = Math.min(7, Math.max((forces.fighters + forces.drones) > 0 ? 2 : 0, Math.ceil((forces.fighters + forces.drones) / 80)));
            const samCount = Math.min(4, Math.max((forces.samLong + forces.samMid) > 0 ? 1 : 0, Math.ceil((forces.samLong + forces.samMid) / 40)));

            findPointsInZone(shipCount, true, isAtt, side * 101).forEach((pt, idx) => units.push({ side, kind: 'ship', x: pt.x, y: pt.y, baseX: pt.x, baseY: pt.y, phase: idx * 0.9 }));
            findPointsInZone(tankCount, false, isAtt, side * 211).forEach((pt, idx) => units.push({ side, kind: 'tank', x: pt.x, y: pt.y, baseX: pt.x, baseY: pt.y, phase: idx * 1.1 }));
            findPointsInZone(artCount, false, isAtt, side * 307).forEach((pt, idx) => units.push({ side, kind: 'artillery', x: pt.x, y: pt.y, baseX: pt.x, baseY: pt.y, phase: idx * 1.3 }));
            if (!isAtt) findPointsInZone(samCount, false, false, 419).forEach((pt, idx) => units.push({ side, kind: 'sam', x: pt.x, y: pt.y, baseX: pt.x, baseY: pt.y, phase: idx * 1.7 }));

            for (let i = 0; i < jetCount; i++) {
                const spread = ((i + 0.5) / Math.max(1, jetCount) - 0.5) * defSpan.halfPerp * 1.35;
                const startP = isAtt ? defSpan.minP - defSpan.span * 0.55 : defSpan.maxP - defSpan.span * 0.15;
                units.push({ side, kind: 'jet', perp: defSpan.centerPerp + spread, baseProj: startP, cycleOffset: (i * 0.17) % 1 });
            }
        };

        addUnits(1, f1);
        addUnits(2, f2);

        const projectiles = [];
        const explosions = [];
        const winProb1 = evalResult.winProb1;
        const winProb2 = evalResult.winProb2;
        const attackerWins = winProb1 >= winProb2;

        // Zafer oranına birebir bağlı hedef boyama oranı
        const targetCaptureRatio = attackerWins
            ? Math.min(0.86, 0.16 + ((winProb1 - 50) / 46) * 0.70)
            : Math.min(0.84, 0.18 + ((winProb2 - 50) / 46) * 0.66);

        const startTime = performance.now();
        const totalDurationMs = 12000;
        let tick = 0;

        const draw = (now) => {
            const overlayEl = document.getElementById('tacticalBattleOverlay');
            const resultEl = document.getElementById('tbResultModal');
            if (!overlayEl || overlayEl.classList.contains('hidden') || (resultEl && !resultEl.classList.contains('hidden'))) return;

            tick++;
            const elapsed = Math.max(0, (now || performance.now()) - startTime);
            const rawProgress = Math.min(1, elapsed / totalDurationMs);
            const smoothP = easeOutCubic(rawProgress);

            // 1. DENİZ / OKYANUS ZEMİNİ
            const seaGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
            seaGrad.addColorStop(0, frontObj.isSea ? '#0a2540' : '#071a2f');
            seaGrad.addColorStop(1, '#020814');
            ctx.fillStyle = seaGrad;
            ctx.fillRect(0, 0, w, h);

            // Koordinat Izgarası
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
            ctx.lineWidth = 1;
            const gridStepDeg = defBounds.wLon > 25 ? 10 : (defBounds.wLon > 8 ? 4 : 2);
            const startLon = Math.floor(viewMinLon / gridStepDeg) * gridStepDeg;
            const startLat = Math.floor(viewMinLat / gridStepDeg) * gridStepDeg;
            ctx.font = '10px ui-monospace, monospace';
            ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';

            for (let lon = startLon; lon <= viewMaxLon; lon += gridStepDeg) {
                const pt = project(lon, camCenterLat);
                if (pt.x >= 0 && pt.x <= w) {
                    ctx.beginPath(); ctx.moveTo(pt.x, 0); ctx.lineTo(pt.x, h); ctx.stroke();
                    ctx.fillText(`${Math.abs(lon)}°${lon >= 0 ? 'E' : 'W'}`, pt.x + 4, h - 8);
                }
            }
            for (let lat = startLat; lat <= viewMaxLat; lat += gridStepDeg) {
                const pt = project(camCenterLon, lat);
                if (pt.y >= 0 && pt.y <= h) {
                    ctx.beginPath(); ctx.moveTo(0, pt.y); ctx.lineTo(w, pt.y); ctx.stroke();
                    ctx.fillText(`${Math.abs(lat)}°${lat >= 0 ? 'N' : 'S'}`, 8, pt.y - 4);
                }
            }

            let liveMetricTitle = '';
            let liveMetricPct = 0;
            let liveMetricColor = '#fb7185';

            // 2. DENİZ HAKİMİYET SAHASI BOYAMASI (Kara poligonlarının altında çizilir -> kıyıya oturur)
            if (frontObj.isSea) {
                if (!attackerWins) {
                    const counterP = rawProgress < 0.16 ? 0 : easeOutCubic((rawProgress - 0.16) / 0.84);
                    const seaExpand = defSpan.span * 0.95 * targetCaptureRatio * counterP;
                    if (counterP > 0.01) {
                        ctx.save();
                        traceFrontSweepHalfPlane(ctx, -attackVec.vx, -attackVec.vy, -defSpan.maxP - 120, -(defSpan.minP - seaExpand), -defSpan.centerPerp, defSpan.halfPerp * 1.45, tick, 14);
                        ctx.fillStyle = 'rgba(14, 165, 233, 0.36)';
                        ctx.fill();
                        ctx.fillStyle = seaWaveHatch;
                        ctx.fill();
                        ctx.restore();
                        strokeFrontlineEdge(ctx, -attackVec.vx, -attackVec.vy, -(defSpan.minP - seaExpand), -defSpan.centerPerp, defSpan.halfPerp * 1.45, tick, '#38bdf8', 14);
                    }
                    liveMetricTitle = t('{country} DENİZ HAKİMİYETİ', { country: c2.name.toUpperCase() });
                    liveMetricPct = Math.round(targetCaptureRatio * 100 * counterP);
                    liveMetricColor = '#38bdf8';
                } else {
                    ctx.save();
                    traceFrontSweepHalfPlane(ctx, attackVec.vx, attackVec.vy, defSpan.minP - 900, defSpan.minP + defSpan.span * 0.04, defSpan.centerPerp, defSpan.halfPerp * 1.5, tick, 12);
                    ctx.fillStyle = `rgba(225, 29, 72, ${0.16 + 0.18 * smoothP})`;
                    ctx.fill();
                    ctx.restore();
                }
            }

            // 3. KOMŞU ÜLKELER VE SALDIRAN ÜLKE HARİTASI
            for (const n of neighborList) {
                if (n.isDef) continue;
                ctx.save();
                traceRingsPath(ctx, n.rings, project);
                ctx.fillStyle = n.isAtt ? '#3b1523' : '#111d30';
                ctx.fill();
                ctx.strokeStyle = n.isAtt ? 'rgba(251, 113, 133, 0.78)' : 'rgba(100, 116, 139, 0.35)';
                ctx.lineWidth = n.isAtt ? 2 : 1;
                ctx.stroke();
                ctx.restore();
            }

            // 4. SAVUNAN ÜLKE HARİTASI & GERÇEK SINIRLAR İÇİNDE RENK DEĞİŞİMİ
            if (defRings.length > 0) {
                ctx.save();
                traceRingsPath(ctx, defRings, project);
                ctx.fillStyle = '#0f3d62';
                ctx.fill();
                ctx.restore();

                if (attackerWins) {
                    const occupyDist = defSpan.span * targetCaptureRatio * smoothP;
                    const activeFrontProj = defSpan.minP + occupyDist;

                    ctx.save();
                    traceRingsPath(ctx, defRings, project);
                    ctx.clip();
                    traceFrontSweepHalfPlane(ctx, attackVec.vx, attackVec.vy, defSpan.minP - 500, activeFrontProj, defSpan.centerPerp, defSpan.halfPerp * 1.4, tick, 11);
                    ctx.fillStyle = 'rgba(225, 29, 72, 0.76)';
                    ctx.fill();
                    ctx.fillStyle = crimsonHatch;
                    ctx.fill();
                    strokeFrontlineEdge(ctx, attackVec.vx, attackVec.vy, activeFrontProj, defSpan.centerPerp, defSpan.halfPerp * 1.4, tick, '#fb7185', 11);
                    ctx.restore();

                    liveMetricTitle = t('{country} KARA KONTROLÜ', { country: c1.name.toUpperCase() });
                    liveMetricPct = Math.round(targetCaptureRatio * 100 * smoothP);
                    liveMetricColor = '#fb7185';
                } else if (!frontObj.isSea) {
                    const counterP = rawProgress < 0.20 ? 0 : easeOutCubic((rawProgress - 0.20) / 0.80);

                    if (rawProgress < 0.34) {
                        const skirmish = rawProgress < 0.17 ? (rawProgress / 0.17) : (1 - (rawProgress - 0.17) / 0.17);
                        const smallPush = defSpan.span * 0.08 * Math.max(0, skirmish);
                        if (smallPush > 1) {
                            ctx.save();
                            traceRingsPath(ctx, defRings, project);
                            ctx.clip();
                            traceFrontSweepHalfPlane(ctx, attackVec.vx, attackVec.vy, defSpan.minP - 300, defSpan.minP + smallPush, defSpan.centerPerp, defSpan.halfPerp * 1.4, tick, 8);
                            ctx.fillStyle = 'rgba(225, 29, 72, 0.58)';
                            ctx.fill();
                            ctx.restore();
                        }
                    }

                    if (attVisibleOnScreen && attSpan && counterP > 0.01) {
                        const counterDist = attSpan.span * targetCaptureRatio * 0.75 * counterP;
                        ctx.save();
                        traceRingsPath(ctx, attRings, project);
                        ctx.clip();
                        traceFrontSweepHalfPlane(ctx, -attackVec.vx, -attackVec.vy, attSpan.minP - 500, attSpan.minP + counterDist, attSpan.centerPerp, attSpan.halfPerp * 1.4, tick, 10);
                        ctx.fillStyle = 'rgba(14, 165, 233, 0.74)';
                        ctx.fill();
                        ctx.fillStyle = skyHatch;
                        ctx.fill();
                        strokeFrontlineEdge(ctx, -attackVec.vx, -attackVec.vy, attSpan.minP + counterDist, attSpan.centerPerp, attSpan.halfPerp * 1.4, tick, '#38bdf8', 10);
                        ctx.restore();
                    }

                    liveMetricTitle = t('{country} KARŞI TAARRUZ KONTROLÜ', { country: c2.name.toUpperCase() });
                    liveMetricPct = Math.round(targetCaptureRatio * 100 * counterP);
                    liveMetricColor = '#38bdf8';
                }

                // Savunan Ülke Dış Sınır Çizgisi
                ctx.save();
                traceRingsPath(ctx, defRings, project);
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 2.4;
                ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
                ctx.shadowBlur = 10;
                ctx.stroke();
                ctx.restore();
            }

            // 5. ÜLKE İSİM ETİKETLERİ
            const defCenterPt = project(defBounds.cx, defBounds.cy);
            ctx.save();
            ctx.font = '900 15px ui-sans-serif, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
            ctx.shadowColor = '#020617';
            ctx.shadowBlur = 8;
            ctx.fillText(c2.name.toUpperCase(), defCenterPt.x, defCenterPt.y);
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.fillStyle = '#38bdf8';
            ctx.fillText(t('SAVUNAN'), defCenterPt.x, defCenterPt.y + 14);
            ctx.restore();

            if (attVisibleOnScreen && attRings.length > 0) {
                const ab = computeRingBounds(attRings[0]);
                const attPt = project(ab.cx, ab.cy);
                ctx.save();
                ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#fda4af';
                ctx.shadowColor = '#020617';
                ctx.shadowBlur = 6;
                ctx.fillText(c1.name.toUpperCase(), attPt.x, attPt.y);
                ctx.font = 'bold 10px ui-monospace, monospace';
                ctx.fillStyle = '#fb7185';
                ctx.fillText(t('SALDIRAN'), attPt.x, attPt.y + 13);
                ctx.restore();
            }

            // 6. TAARRUZ YÖNÜ OKU
            const px = -attackVec.vy, py = attackVec.vx;
            const arrowOriginP = defSpan.minP - defSpan.span * 0.42;
            const clampedAx = Math.max(95, Math.min(w - 95, attackVec.vx * arrowOriginP + px * defSpan.centerPerp));
            const clampedAy = Math.max(70, Math.min(h - 90, attackVec.vy * arrowOriginP + py * defSpan.centerPerp));
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 113, 133, 0.8)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.moveTo(clampedAx, clampedAy);
            ctx.lineTo(clampedAx + attackVec.vx * 42, clampedAy + attackVec.vy * 42);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#fb7185';
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`⚔ ${c1.name.toUpperCase()} (${attackVec.label})`, clampedAx, clampedAy - 10);
            ctx.restore();

            // 7. BİRLİKLER, RADARLAR VE FÜZE / OBÜS ATIŞLARI
            units.forEach((u, idx) => {
                const isAtt = (u.side === 1);
                const color = isAtt ? '#fb7185' : '#38bdf8';

                if (u.kind === 'sam') {
                    const r = 10 + ((tick * 0.7 + idx * 14) % 34);
                    ctx.strokeStyle = `rgba(52, 211, 153, ${Math.max(0, 1 - r / 44) * 0.55})`;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, Math.PI * 2); ctx.stroke();
                    ctx.fillStyle = '#34d399';
                    ctx.beginPath(); ctx.arc(u.x, u.y, 4, 0, Math.PI * 2); ctx.fill();
                    return;
                }

                if (u.kind === 'jet') {
                    const flightT = (rawProgress * 3.5 + u.cycleOffset) % 1;
                    const dir = isAtt ? 1 : -1;
                    const curP = u.baseProj + dir * defSpan.span * 1.45 * flightT;
                    const jx = attackVec.vx * curP + px * u.perp;
                    const jy = attackVec.vy * curP + py * u.perp;
                    ctx.save();
                    ctx.translate(jx, jy);
                    ctx.rotate(Math.atan2(attackVec.vy * dir, attackVec.vx * dir));
                    ctx.fillStyle = color;
                    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-7, -6); ctx.lineTo(-4, 0); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
                    ctx.restore();
                    if ((tick + idx * 11) % 52 === 0) {
                        projectiles.push({ side: u.side, sx: jx, sy: jy, tx: jx + attackVec.vx * dir * 95, ty: jy + attackVec.vy * dir * 95, t: 0, speed: 0.055 });
                    }
                    return;
                }

                const pushDir = attackerWins ? (isAtt ? 1 : 0.3) : (isAtt ? -0.45 : -0.8);
                const drift = (u.kind === 'artillery') ? 0 : Math.sin(tick * 0.025 + u.phase) * 4 + smoothP * pushDir * 22;
                const ux = u.baseX + attackVec.vx * drift;
                const uy = u.baseY + attackVec.vy * drift;

                ctx.fillStyle = color;
                ctx.strokeStyle = '#020617';
                ctx.lineWidth = 1.4;
                if (u.kind === 'tank') {
                    ctx.fillRect(ux - 7, uy - 4.5, 14, 9);
                    ctx.strokeRect(ux - 7, uy - 4.5, 14, 9);
                } else if (u.kind === 'ship') {
                    ctx.beginPath();
                    ctx.moveTo(ux - 11, uy); ctx.lineTo(ux - 5, uy - 4.5); ctx.lineTo(ux + 9, uy - 4.5);
                    ctx.lineTo(ux + 13, uy); ctx.lineTo(ux + 9, uy + 4.5); ctx.lineTo(ux - 5, uy + 4.5);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                } else {
                    ctx.beginPath(); ctx.arc(ux, uy, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                }

                if ((tick + idx * 9) % 44 === 0) {
                    const fireDir = isAtt ? 1 : -1;
                    const dist = 70 + ((idx * 31) % 110);
                    const spread = (((idx * 17) % 80) - 40);
                    projectiles.push({ side: u.side, sx: ux, sy: uy, tx: ux + attackVec.vx * fireDir * dist + px * spread, ty: uy + attackVec.vy * fireDir * dist + py * spread, t: 0, speed: u.kind === 'artillery' ? 0.032 : 0.045 });
                }
            });

            for (let i = projectiles.length - 1; i >= 0; i--) {
                const p = projectiles[i];
                p.t += p.speed;
                const cx = p.sx + (p.tx - p.sx) * p.t;
                const cy = p.sy + (p.ty - p.sy) * p.t - Math.sin(p.t * Math.PI) * 38;
                ctx.strokeStyle = p.side === 1 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(56, 189, 248, 0.85)';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - (p.tx - p.sx) * 0.07, cy - (p.ty - p.sy) * 0.07 + 3); ctx.stroke();
                if (p.t >= 1) { explosions.push({ x: p.tx, y: p.ty, r: 2, alpha: 1 }); projectiles.splice(i, 1); }
            }

            for (let i = explosions.length - 1; i >= 0; i--) {
                const ex = explosions[i];
                ex.r += 1.05; ex.alpha -= 0.04;
                if (ex.alpha <= 0) { explosions.splice(i, 1); continue; }
                ctx.strokeStyle = `rgba(245, 158, 11, ${ex.alpha})`;
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2); ctx.stroke();
            }

            // 8. SAĞ ÜST CANLI HARİTA KONTROL HUD KARTI
            const hudW = 270, hudH = 82, hudX = w - hudW - 16, hudY = 14;
            ctx.save();
            ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
            ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') ctx.roundRect(hudX, hudY, hudW, hudH, 12);
            else ctx.rect(hudX, hudY, hudW, hudH);
            ctx.fill();
            ctx.stroke();

            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(frontObj.isSea ? `🌊 ${t('DENİZ & KIYI HARİTASI AKTİF')}` : `⛰️ ${t('GERÇEK SINIR HARİTASI AKTİF')}`, hudX + 12, hudY + 20);
            ctx.font = '900 11px ui-monospace, monospace';
            ctx.fillStyle = liveMetricColor;
            ctx.fillText(`${liveMetricTitle}: ${window.WwI18n.percent(liveMetricPct)}`, hudX + 12, hudY + 42);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(hudX + 12, hudY + 52, hudW - 24, 8);
            ctx.fillStyle = liveMetricColor;
            ctx.fillRect(hudX + 12, hudY + 52, ((hudW - 24) * Math.min(100, liveMetricPct)) / 100, 8);
            ctx.font = '9px ui-monospace, monospace';
            ctx.fillStyle = '#64748b';
            ctx.fillText(t('■ Tank  ◆ Gemi  ▸ Uçak  ● Obüs/SAM'), hudX + 12, hudY + 74);
            ctx.restore();

            battleAnimFrame = requestAnimationFrame(draw);
        };

        battleAnimFrame = requestAnimationFrame(draw);
    }

    // index.html içindeki eski animasyon fonksiyonunu gerçek harita motoruyla değiştir
    startTacticalCanvasAnimation = runGeographicBattleAnimation;
    window.startTacticalCanvasAnimation = runGeographicBattleAnimation;
    window.TacticalMapEngine = Object.freeze({
        start: runGeographicBattleAnimation,
        cancel: () => {
            if (typeof battleAnimFrame !== 'undefined' && battleAnimFrame) {
                cancelAnimationFrame(battleAnimFrame);
            }
        }
    });
})();