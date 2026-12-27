const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync('src/main/resources/static/js/warrior-tour.js', 'utf8'), { window });
const { layout } = window.WwTour;

const VIEWS = { masaustu: { width: 1440, height: 900 }, dizustu: { width: 1280, height: 640 }, mobil: { width: 375, height: 812 }, kucukMobil: { width: 320, height: 568 }, yatayMobil: { width: 740, height: 360 } };
const cardFor = view => ({ width: Math.min(372, view.width - 24), height: 236 });

test('kart hiçbir hedefte ekrandan taşmaz ve çerçevenin üstüne binmez', () => {
    for (const [name, view] of Object.entries(VIEWS)) {
        const card = cardFor(view);
        for (let left = -40; left < view.width; left += 60) {
            for (let top = -40; top < view.height; top += 40) {
                for (const [width, height] of [[44, 40], [320, 220], [330, 700], [view.width, 90]]) {
                    const { hole, card: at } = layout({ left, top, width, height }, card, view);
                    const label = `${name} ${JSON.stringify({ left, top, width, height })}`;
                    assert.ok(at.left >= 12 && at.left + card.width <= view.width - 12, label);
                    assert.ok(at.top >= 12 && at.top + card.height <= view.height - 12, label);
                    if (!hole || !hole.height) continue;
                    assert.ok(hole.left >= 0 && hole.top >= 0 && hole.left + hole.width <= view.width && hole.top + hole.height <= view.height, label);
                    const apart = at.left >= hole.left + hole.width || at.left + card.width <= hole.left || at.top >= hole.top + hole.height || at.top + card.height <= hole.top;
                    assert.ok(apart, label);
                }
            }
        }
    }
});

test('kart hedefin boş kalan yanına yerleşir', () => {
    const view = VIEWS.masaustu, card = cardFor(view);
    const header = layout({ left: 900, top: 12, width: 160, height: 40 }, card, view);
    assert.ok(header.card.top > 52);
    const sidebar = layout({ left: 18, top: 130, width: 330, height: 750 }, card, view);
    assert.ok(sidebar.card.left > 348);
    const warrior = layout({ left: 1100, top: 700, width: 326, height: 188 }, card, view);
    assert.ok(warrior.card.left + card.width < 1100);
});

test('hedef yoksa ya da ekran dışındaysa kart ortada durur, çerçeve çizilmez', () => {
    const view = VIEWS.mobil, card = cardFor(view);
    for (const target of [null, { left: 0, top: 2000, width: 300, height: 100 }]) {
        const result = layout(target, card, view);
        assert.equal(result.hole, null);
        assert.equal(result.card.top, (view.height - card.height) / 2);
    }
});
