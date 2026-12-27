const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
for (const name of ['i18n.js', 'arms-deals.js']) vm.runInNewContext(fs.readFileSync(`src/main/resources/static/js/${name}`, 'utf8'), { window, console, Intl });
const { dealsFor, formatUsd } = window.WwArmsDeals;

const deals = [
    { id: 1, direction: 'EXPORT', dealDate: '2026-05-01' },
    { id: 2, direction: 'IMPORT', dealDate: '2026-03-01' },
    { id: 3, direction: 'DOMESTIC', dealDate: '2025-02-01' },
    { id: 4, direction: 'IMPORT', dealDate: '2024-01-01' }
];
const ids = (...args) => Array.from(dealsFor(deals, ...args), deal => deal.id);

test('sekmeler alım ve ihracatı ayırır; yerli tedarik alım sayılır', () => {
    assert.deepEqual(ids('all'), [1, 2, 3, 4]);
    assert.deepEqual(ids('imports'), [2, 3, 4]);
    assert.deepEqual(ids('exports'), [1]);
});

test('seçili yıldan sonraki sözleşmeler sona alınır', () => {
    assert.deepEqual(ids('all', 2025), [3, 4, 1, 2]);
    assert.deepEqual(ids('all', 2010), [1, 2, 3, 4]);
});

test('tutarlar okunur biçimde yazılır', () => {
    assert.equal(formatUsd(10700000000), '$10,7 milyar');
    assert.equal(formatUsd(265000000), '$265 milyon');
    assert.equal(formatUsd(null), 'Açıklanmadı');
});
