(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;
    const DEFAULT_FAVORITES_KEY = 'ww:favorites';
    const DEFAULT_RECENT_KEY = 'ww:recent-countries';
    const METRIC_GROUPS = Object.freeze({
        tanks: ['landForces', 'mainBattleTanks'],
        armored: ['landForces', 'armoredVehicles'],
        artillery: ['landForces', 'selfPropelledArtillery'],
        rockets: ['landForces', 'rocketArtillery'],
        fighters: ['airForces', 'fighterAircraft'],
        attackHelis: ['airForces', 'attackHelicopters'],
        drones: ['airForces', 'ucavAndDrones'],
        transports: ['airForces', 'transportAndTanker'],
        carriers: ['navalForces', 'aircraftCarriers'],
        subs: ['navalForces', 'submarines'],
        frigates: ['navalForces', 'destroyersAndFrigates'],
        corvettes: ['navalForces', 'corvettesAndPatrol'],
        samLong: ['airDefense', 'strategicLongRange'],
        samMid: ['airDefense', 'mediumShortRange'],
        samPoint: ['airDefense', 'pointDefenseAndGun']
    });

    const toNumber = value => {
        const number = typeof value === 'string' ? Number(value.replace(/[,\s]/g, '')) : Number(value);
        return Number.isFinite(number) ? number : 0;
    };

    function sumValues(value) {
        if (Array.isArray(value)) return value.reduce((sum, item) => sum + sumValues(item), 0);
        if (value && typeof value === 'object') return Object.values(value).reduce((sum, item) => sum + sumValues(item), 0);
        return toNumber(value);
    }

    function getNested(object, path) {
        return path.reduce((value, key) => value == null ? undefined : value[key], object);
    }

    function getCountryMetrics(country = {}) {
        const metrics = {
            personnel: toNumber(country.activePersonnel ?? country.personnel),
            tanks: 0, armored: 0, artillery: 0, rockets: 0,
            fighters: 0, attackHelis: 0, drones: 0, transports: 0,
            carriers: 0, subs: 0, frigates: 0, corvettes: 0,
            samLong: 0, samMid: 0, samPoint: 0
        };
        Object.entries(METRIC_GROUPS).forEach(([name, path]) => {
            metrics[name] = sumValues(getNested(country, path));
        });
        metrics.airDefense = metrics.samLong + metrics.samMid + metrics.samPoint;
        metrics.landEquipment = metrics.tanks + metrics.armored + metrics.artillery + metrics.rockets;
        metrics.airEquipment = metrics.fighters + metrics.attackHelis + metrics.drones + metrics.transports;
        metrics.navalEquipment = metrics.carriers + metrics.subs + metrics.frigates + metrics.corvettes;
        metrics.totalEquipment = metrics.landEquipment + metrics.airEquipment + metrics.navalEquipment + metrics.airDefense;
        metrics.total = metrics.personnel + metrics.totalEquipment;
        return Object.freeze(metrics);
    }

    function normalizeQuery(query) {
        return String(query == null ? '' : query).trim().toLocaleLowerCase();
    }

    function filterCountries(countries, queryOrOptions = '') {
        const list = Array.isArray(countries) ? countries : [];
        const options = typeof queryOrOptions === 'object' && queryOrOptions !== null
            ? queryOrOptions : { query: queryOrOptions };
        const query = normalizeQuery(options.query ?? options.search ?? '');
        const minRank = options.minRank == null ? -Infinity : toNumber(options.minRank);
        const maxRank = options.maxRank == null ? Infinity : toNumber(options.maxRank);
        const favorites = new Set((options.favorites || []).map(String));
        const fields = options.fields || ['name', 'id', 'flagCode'];
        return list.filter(country => {
            if (!country || toNumber(country.rank) < minRank || toNumber(country.rank) > maxRank) return false;
            if (options.favoriteOnly && !favorites.has(String(country.id))) return false;
            if (!query) return true;
            return fields.some(field => normalizeQuery(country[field]).includes(query));
        });
    }

    function sortCountries(countries, sortOrOptions = 'rank', direction = 'asc') {
        const list = (Array.isArray(countries) ? countries : []).map((country, index) => ({ country, index }));
        const options = typeof sortOrOptions === 'object' && sortOrOptions !== null
            ? sortOrOptions : { by: sortOrOptions, direction };
        const by = options.by || options.sortBy || 'rank';
        const multiplier = String(options.direction || 'asc').toLowerCase() === 'desc' ? -1 : 1;
        const value = country => {
            if (by === 'metrics' || by === 'totalEquipment' || by === 'personnel') {
                const metrics = getCountryMetrics(country);
                return by === 'metrics' ? metrics.totalEquipment : metrics[by];
            }
            return country?.[by];
        };
        return list.sort((left, right) => {
            const a = value(left.country); const b = value(right.country);
            const aNumber = Number(a); const bNumber = Number(b);
            let comparison;
            if (Number.isFinite(aNumber) && Number.isFinite(bNumber) && (a !== '' || b !== '')) comparison = aNumber - bNumber;
            else comparison = String(a ?? '').localeCompare(String(b ?? ''), undefined, { sensitivity: 'base' });
            return (comparison * multiplier) || (left.index - right.index);
        }).map(item => item.country);
    }

    function aggregateMetrics(countries) {
        const result = {};
        (Array.isArray(countries) ? countries : []).forEach(country => {
            const metrics = getCountryMetrics(country);
            Object.keys(metrics).forEach(key => { result[key] = (result[key] || 0) + metrics[key]; });
        });
        return Object.freeze(result);
    }

    function storageFor(storage) {
        if (storage) return storage;
        try { return root.localStorage; } catch (_) { return null; }
    }

    function readIds(storage, key) {
        const source = storageFor(storage);
        if (!source) return [];
        try {
            const value = JSON.parse(source.getItem(key) || '[]');
            return Array.isArray(value) ? [...new Set(value.map(String))] : [];
        } catch (_) { return []; }
    }

    function writeIds(storage, key, ids) {
        const source = storageFor(storage);
        const normalized = [...new Set((ids || []).map(String))];
        if (source) {
            try { source.setItem(key, JSON.stringify(normalized)); } catch (_) { /* storage may be unavailable */ }
        }
        return normalized;
    }

    function getFavorites(storage, key = DEFAULT_FAVORITES_KEY) {
        return Array.isArray(storage) ? [...new Set(storage.map(String))] : readIds(storage, key);
    }

    function isFavorite(id, storage, key = DEFAULT_FAVORITES_KEY) {
        return getFavorites(storage, key).includes(String(id));
    }

    function toggleFavorite(id, storage, key = DEFAULT_FAVORITES_KEY) {
        const value = String(id);
        const favorites = getFavorites(storage, key);
        const index = favorites.indexOf(value);
        if (index >= 0) favorites.splice(index, 1);
        else favorites.push(value);
        return Array.isArray(storage) ? favorites : writeIds(storage, key, favorites);
    }

    function getRecent(storage, key = DEFAULT_RECENT_KEY) {
        return Array.isArray(storage) ? [...new Set(storage.map(String))] : readIds(storage, key);
    }

    function addRecent(id, limitOrStorage = 8, storageOrKey, maybeKey) {
        let limit = 8; let storage = null; let key = DEFAULT_RECENT_KEY;
        if (typeof limitOrStorage === 'number') {
            limit = Math.max(1, Math.floor(limitOrStorage));
            storage = storageOrKey;
            key = maybeKey || DEFAULT_RECENT_KEY;
        } else if (typeof storageOrKey === 'number') {
            storage = limitOrStorage;
            limit = Math.max(1, Math.floor(storageOrKey));
            key = maybeKey || DEFAULT_RECENT_KEY;
        } else {
            storage = limitOrStorage;
            key = storageOrKey || DEFAULT_RECENT_KEY;
        }
        const value = String(id);
        const recent = getRecent(storage, key).filter(item => item !== value);
        recent.unshift(value);
        const result = recent.slice(0, limit);
        return Array.isArray(storage) ? result : writeIds(storage, key, result);
    }

    // Silah puanı hesaplar
    function calculateWeaponScore(weapon) {
        if (!weapon) return 0;
        let score = 0;

        const range = Number(weapon.range?.match(/(\d+)/))?.[1] || 0;
        if (range > 200) score += 15;
        else if (range > 100) score += 12;
        else if (range > 50) score += 10;
        else if (range > 20) score += 8;
        else if (range > 0) score += 5;

        const speed = weapon.speed?.toString() || '';
        if (speed.includes('Mach 6') || speed.includes('Mach 5')) score += 10;
        else if (speed.includes('Mach 4') || speed.includes('Mach 3')) score += 8;
        else if (speed.includes('Mach 2') || speed.includes('Mach')) score += 6;
        else if (speed.includes('km/s')) score += 5;

        const cat = weapon.category?.toLowerCase() || '';
        if (cat.includes('şifre') || cat.includes('füze')) score += 8;
        if (cat.includes('hava savunma') || cat.includes('sam')) score += 7;
        if (cat.includes('tank')) score += 6;
        if (cat.includes('uçak')) score += 5;

        const origin = weapon.origin?.toLowerCase() || '';
        if (origin.includes('türkiye') || origin.includes('türk')) score += 5;

        if (weapon.armament?.includes('APS') || weapon.armament?.includes('aktif')) score += 4;

        return Math.min(100, Math.max(0, score));
    }

    // En iyi silahları döndür
    function getTopWeapons(list, limit = 5) {
        if (!list || !Array.isArray(list)) return [];
        return list
            .map(w => ({ ...w, score: calculateWeaponScore(w) }))
            .sort((a, b) => b.score - a.score)
            .slice(0, limit);
    }

    // Güç dengesi sınıfı
    function getForceBalanceClass(totalPower) {
        if (totalPower < 5000) return 'text-slate-400';
        if (totalPower < 15000) return 'text-amber-400';
        if (totalPower < 30000) return 'text-emerald-400';
        return 'text-rose-400';
    }

    // Paylaşılabilir link üretir
    function generateShareLink(countryId1, countryId2) {
        try {
            const base = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
            return `${base}?compare=${countryId1},${countryId2}`;
        } catch { return null; }
    }

    const api = Object.freeze({
        sumValues, getCountryMetrics, calculateCountryMetrics: getCountryMetrics, getMetrics: getCountryMetrics,
        filterCountries, filter: filterCountries, sortCountries, sort: sortCountries, aggregateMetrics,
        getFavorites, isFavorite, toggleFavorite,
        getRecent, addRecent, addRecentCountry: addRecent,
        calculateWeaponScore, getTopWeapons, getForceBalanceClass, generateShareLink,
        DEFAULT_FAVORITES_KEY, DEFAULT_RECENT_KEY
    });
    root.WwData = api;
    root.WwDataUtils = api;
})();
