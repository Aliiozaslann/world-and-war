const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {}, console };
vm.runInNewContext(
  fs.readFileSync('src/main/resources/static/js/simulation-engine.js', 'utf8'),
  context
);

const simulation = context.window.WwSimulation;

test('aynı simülasyon girdisi aynı seed ve oranları üretir', () => {
  const input = { attackerPower: 500, defenderPower: 350, terrain: 'plain', days: 7 };
  assert.deepEqual(simulation.evaluate(input), simulation.evaluate(input));
});

test('sıfır güçte sonuç geçerli ve dengelidir', () => {
  const result = simulation.evaluate({ attackerPower: 0, defenderPower: 0 });
  assert.equal(result.attackerChance, 0.5);
  assert.equal(result.defenderChance, 0.5);
});

test('güç oranları 0 ile 1 arasında sınırlandırılır', () => {
  const result = simulation.evaluate({ attackerPower: 100000, defenderPower: 0 });
  assert.ok(Math.abs(result.attackerChance - 0.95) < Number.EPSILON);
  assert.ok(Math.abs(result.defenderChance - 0.05) < Number.EPSILON);
});
