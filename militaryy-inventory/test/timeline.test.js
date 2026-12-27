const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const load = (file, window = {}) => {
    for (const name of ['i18n.js', file]) {
        vm.runInNewContext(fs.readFileSync(`src/main/resources/static/js/${name}`, 'utf8'), { window, console, Intl, setTimeout, clearTimeout });
    }
    return window;
};

test('yıl dönemleri doğru rozetlenir', () => {
    const { WwTimeline } = load('timeline.js');
    assert.equal(WwTimeline.year, 2026);
    assert.equal(WwTimeline.eraOf(2010).label, 'TARİHSEL VERİ');
    assert.equal(WwTimeline.eraOf(2025).label, 'TARİHSEL VERİ');
    assert.equal(WwTimeline.eraOf(2026).label, 'GÜNCEL ENVANTER');
    assert.equal(WwTimeline.eraOf(2027).label, 'STRATEJİK PROJEKSİYON');
});

test('geçersiz yıl güncel yıla, aralık dışı yıl sınıra çekilir', () => {
    const { clampYear } = load('timeline.js').WwTimeline;
    assert.equal(clampYear('2018'), 2018);
    assert.equal(clampYear(1990), 2010);
    assert.equal(clampYear(2090), 2030);
    for (const value of [null, '', 'abc', undefined]) assert.equal(clampYear(value), 2026);
});

test('fark rozeti yön, işaret ve boş durumu gösterir', () => {
    const { deltaBadge } = load('timeline.js').WwTimeline;
    assert.match(deltaBadge(12), /is-up.*fa-arrow-up.*\+12</);
    assert.match(deltaBadge(-4), /is-down.*fa-arrow-down.*−4</);
    for (const value of [0, null, undefined, 'x']) assert.equal(deltaBadge(value), '');
});

test('yıl verisi bir kez istenir; hata önbelleğe alınmaz', async () => {
    const calls = [];
    let fail = true;
    const { WwTimeline } = load('timeline.js', { WwApi: { getCountries: async year => {
        calls.push(year);
        if (fail) throw new Error('ağ');
        return [{ id: 'turkey' }];
    } } });
    await assert.rejects(WwTimeline.load(2030), /ağ/);
    fail = false;
    await WwTimeline.load(2030);
    await WwTimeline.load(2030);
    assert.deepEqual(calls, [2030, 2030]);
});

test('kuvvet barları lidere oranı ve sırayı verir', () => {
    const { WwCountryPanel } = load('country-panel.js');
    const country = (id, drones) => ({ id, timeline: { metrics: { ucavAndDrones: drones } } });
    const list = [country('a', 200), country('b', 50), country('c', 0)];
    const drone = item => WwCountryPanel.domainStandings(item, list).find(domain => domain.key === 'drone');
    assert.deepEqual([drone(list[0]).percent, drone(list[0]).position], [100, 1]);
    assert.deepEqual([drone(list[1]).percent, drone(list[1]).position], [25, 2]);
    assert.deepEqual([drone(list[2]).percent, drone(list[2]).position], [0, null]);
});
