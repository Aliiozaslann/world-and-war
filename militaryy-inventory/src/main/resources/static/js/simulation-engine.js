(() => {
    const root = typeof window !== 'undefined' ? window : globalThis;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const finiteNumber = value => Number.isFinite(Number(value)) ? Number(value) : 0;

    function canonicalize(value) {
        if (Array.isArray(value)) return value.map(canonicalize);
        if (value && typeof value === 'object') {
            return Object.keys(value).sort().reduce((result, key) => {
                result[key] = canonicalize(value[key]);
                return result;
            }, {});
        }
        if (typeof value === 'number' && !Number.isFinite(value)) return null;
        return value;
    }

    function deterministicSeed(input = {}) {
        const text = JSON.stringify(canonicalize(input)) || '';
        let hash = 2166136261;
        for (let i = 0; i < text.length; i += 1) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }

    function powerFrom(value) {
        if (Array.isArray(value)) return value.reduce((sum, item) => sum + powerFrom(item), 0);
        if (!value || typeof value !== 'object') return finiteNumber(value);
        const explicit = ['power', 'score', 'strength', 'militaryPower'].find(key => value[key] != null);
        if (explicit) return Math.max(0, finiteNumber(value[explicit]));
        return Object.values(value).reduce((sum, item) => sum + powerFrom(item), 0);
    }

    function evaluate(input = {}) {
        const source = input && typeof input === 'object' ? input : {};
        const attackerPower = Math.max(0, finiteNumber(source.attackerPower ?? source.attacker?.power ?? source.attacker));
        const defenderPower = Math.max(0, finiteNumber(source.defenderPower ?? source.defender?.power ?? source.defender));
        const total = attackerPower + defenderPower;
        const attackerChance = total === 0 ? 0.5 : clamp(attackerPower / total, 0.05, 0.95);
        const defenderChance = 1 - attackerChance;
        const seed = deterministicSeed({ ...source, attackerPower, defenderPower });
        return Object.freeze({ seed, attackerChance, defenderChance, attackerPower, defenderPower });
    }

    function deterministicSummary(input = {}) {
        const result = evaluate(input);
        const margin = Math.abs(result.attackerChance - result.defenderChance);
        const totalPower = result.attackerPower + result.defenderPower;
        const outcome = result.attackerPower === result.defenderPower
            ? 'draw' : (result.attackerPower > result.defenderPower ? 'attacker' : 'defender');
        const summary = {
            ...result,
            totalPower,
            margin,
            balance: 1 - margin,
            confidence: clamp(0.5 + margin / 2, 0.5, 0.95),
            outcome,
            winner: outcome === 'draw' ? null : outcome,
            decisive: margin >= 0.2,
            seed: result.seed
        };
        return Object.freeze(summary);
    }

    function summarizeForces(attacker, defender, options = {}) {
        const input = {
            ...options,
            attackerPower: powerFrom(attacker),
            defenderPower: powerFrom(defender)
        };
        return deterministicSummary(input);
    }

    function deterministicRoll(seed, index = 0) {
        let value = (finiteNumber(seed) + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
        value ^= value >>> 16;
        value = Math.imul(value, 0x45d9f3b);
        value ^= value >>> 16;
        return (value >>> 0) / 4294967296;
    }

    const api = Object.freeze({
        clamp, deterministicSeed, deterministicRoll, evaluate,
        deterministicSummary, summarize: deterministicSummary, summary: deterministicSummary,
        evaluateSummary: deterministicSummary, battleSummary: deterministicSummary,
        simulate: deterministicSummary, summarizeForces, summaryForces: summarizeForces, powerFrom
    });
    root.WwSimulation = api;
})();
