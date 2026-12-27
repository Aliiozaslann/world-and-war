const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const STATIC = 'src/main/resources/static/';
const read = file => fs.readFileSync(STATIC + file, 'utf8');

function load(lang) {
    const window = { localStorage: { getItem: () => lang, setItem() {} } };
    vm.runInNewContext(read('js/i18n.js'), { window, console, Intl });
    return window.WwI18n;
}
const en = load('en');
const tr = load('tr');

test('Türkçede kaynak metin, İngilizcede karşılığı döner; bilinmeyen metin değişmez', () => {
    assert.equal(tr.t('TARİHSEL VERİ'), 'TARİHSEL VERİ');
    assert.equal(en.t('TARİHSEL VERİ'), 'HISTORICAL DATA');
    assert.equal(en.t('GÜNCEL ENVANTER'), 'CURRENT INVENTORY');
    assert.equal(en.t('STRATEJİK PROJEKSİYON'), 'STRATEGIC PROJECTION');
    assert.equal(en.t('Aktif Çatışma'), 'Active Conflict');
    assert.equal(en.t('Hangi ülke daha güçlü? Bana sor.'), 'Which country is stronger? Ask me.');
    assert.equal(en.t('GÜNEYDEN (KARADENİZ)'), 'FROM THE SOUTH (BLACK SEA)');
    assert.equal(en.t('Veritabanındaki kayıt'), 'Veritabanındaki kayıt');
    assert.equal(en.t('constructor'), 'constructor');
});

test('yer tutucular, yüzde ve yerel ayar dile uyar', () => {
    assert.equal(tr.t('Sayfa {page}', { page: 3 }), 'Sayfa 3');
    assert.equal(en.t('Sayfa {page}', { page: 0 }), 'Page 0');
    assert.equal(tr.percent(50), '%50');
    assert.equal(en.percent(50), '50%');
    assert.equal(en.locale, 'en-US');
    assert.equal(load('de').lang, 'tr');
});

test('tag metni ve parametreleri HTML için kaçırır', () => {
    assert.equal(en.tag('Sayfa {page}', { page: '<b>' }), '<span data-i18n="Sayfa {page}" data-i18n-args="{&quot;page&quot;:&quot;&lt;b&gt;&quot;}">Page &lt;b&gt;</span>');
    assert.equal(en.tag(''), '');
});

const SCRIPTS = fs.readdirSync(`${STATIC}js`).filter(name => !/^(admin-|i18n)/.test(name)).map(name => `js/${name}`).concat('tactical-map-engine.js', 'index.html', 'news.html');

test('betiklerdeki her t() ve tag() metninin çevirisi vardır', () => {
    const missing = [];
    for (const file of SCRIPTS) {
        for (const [, , quote, text] of read(file).matchAll(/(?<![\w$.])(t|tag)\(\s*(['"])((?:\\.|(?!\2).)*)\2/g)) {
            const key = text.replace(/\\(.)/g, '$1');
            if (key && !en.has(key)) missing.push(`${file}: ${key}`);
        }
    }
    assert.deepEqual(missing, []);
});

test('sayfalardaki sabit Türkçe metinlerin çevirisi vardır', () => {
    const missing = [];
    for (const file of ['index.html', 'news.html']) {
        const html = read(file).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '<x>');
        const texts = [...html.matchAll(/>([^<>]+)</g), ...html.matchAll(/\s(?:placeholder|title|aria-label|alt)="([^"]+)"/g)];
        for (const [, raw] of texts) {
            const text = raw.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
            if (/\p{L}{2}/u.test(text) && !en.has(text)) missing.push(`${file}: ${text}`);
        }
    }
    // Her iki dilde aynı kalanlar
    const SAME = ['World and War', 'Dil / Language', 'English', 'Türkçe', 'TR', 'EN'];
    assert.deepEqual(missing.filter(entry => !SAME.includes(entry.replace(/^[^:]+: /, ''))), []);
});
