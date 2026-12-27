const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, console, Intl };
vm.runInNewContext(
  fs.readFileSync('src/main/resources/static/js/data-utils.js', 'utf8'),
  context
);

const data = context.window.WwDataUtils;
const countries = [
  { id: 'beta', name: 'Beta', rank: 2, activePersonnel: 20, landForces: { mainBattleTanks: { tank: 3 } } },
  { id: 'alpha', name: 'Alpha', rank: 1, activePersonnel: 10, landForces: { mainBattleTanks: { tank: 8 } } }
];

test('ülkeleri arar ve sıralama sonucunda girdiyi değiştirmez', () => {
  assert.deepEqual(data.filterCountries(countries, 'alp').map(country => country.id), ['alpha']);
  assert.deepEqual(data.sortCountries(countries, 'rank', 'asc').map(country => country.id), ['alpha', 'beta']);
  assert.deepEqual(countries.map(country => country.id), ['beta', 'alpha']);
});

test('ülke metriklerini ve toplamları deterministik hesaplar', () => {
  assert.equal(data.getCountryMetrics(countries[0]).tanks, 3);
  assert.equal(data.aggregateMetrics(countries).tanks, 11);
  assert.equal(data.aggregateMetrics(countries).personnel, 30);
});

test('favoriler ve son ziyaretler storage ile güvenli şekilde güncellenir', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.deepEqual(Array.from(data.toggleFavorite('alpha', storage)), ['alpha']);
  assert.equal(data.isFavorite('alpha', storage), true);
  assert.deepEqual(Array.from(data.toggleFavorite('alpha', storage)), []);
  assert.deepEqual(Array.from(data.addRecent('alpha', 2, storage)), ['alpha']);
  assert.deepEqual(Array.from(data.addRecent('beta', 2, storage)), ['beta', 'alpha']);
  assert.deepEqual(Array.from(data.addRecent('gamma', 2, storage)), ['gamma', 'beta']);
});
