import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATTACKS, PARITY_PRESETS, SCENES, START, closeness, isMatch, isValid, range, rates, ratio, setCount,
} from './lesson-demos/ethics/fairness-safety-math.ts';

const r2 = x => Math.round(x * 100) / 100;

test('parity-ratio: the presets', () => {
  const [first, sameRate, baseRate] = PARITY_PRESETS;
  for (const p of PARITY_PRESETS) assert.ok(isValid(p.a) && isValid(p.b), `${p.label}: counts in range`);
  assert.deepEqual(first, { label: '冒頭の例', ...START });
  const a = rates(first.a), b = rates(first.b);
  assert.equal(r2(ratio(a.pass, b.pass)), 0.5);
  assert.equal(r2(a.pass - b.pass), 0.15);
  assert.equal(r2(ratio(rates(sameRate.a).pass, rates(sameRate.b).pass)), 1);
  assert.equal(r2(ratio(rates(sameRate.a).tpr, rates(sameRate.b).tpr)), 0.5);
  const ba = rates(baseRate.a), bb = rates(baseRate.b);
  assert.deepEqual([ba.tpr, bb.tpr, r2(ba.fpr), r2(bb.fpr)], [0.8, 0.8, 0.1, 0.1]);
  assert.deepEqual([ba.pass, bb.pass, r2(ratio(ba.pass, bb.pass))], [0.45, 0.24, 0.53]);
});

test('parity-ratio: cutting counts to their ranges', () => {
  const g = { n: 100, q: 40, p: 30, tp: 24 };
  const smaller = setCount(g, 'n', 20);
  assert.deepEqual(smaller.group, { n: 20, q: 20, p: 20, tp: 20 });
  assert.deepEqual(smaller.cut.map(c => c.key), ['q', 'p', 'tp']);
  assert.ok(isValid(smaller.group));
  // the unsuited who pass cannot outnumber the unsuited: n 100, q 90, p 30 → tp ≥ 20
  const many = setCount(g, 'q', 90);
  assert.deepEqual(range(many.group, 'tp'), [20, 30]);
  assert.equal(many.group.tp, 24);
  const raised = setCount({ n: 100, q: 40, p: 30, tp: 0 }, 'q', 90);
  assert.equal(raised.group.tp, 20);
  assert.deepEqual(setCount(g, 'tp', 99).group.tp, 30, 'tp at most min(q, p)');
  assert.equal(setCount(g, 'n', 5).group.n, 10);
  assert.equal(setCount(g, 'p', Number.NaN).group.p, 30, 'NaN changes nothing');
});

test('parity-ratio: undefined rates and ratios', () => {
  assert.equal(rates({ n: 50, q: 0, p: 10, tp: 0 }).tpr, null);
  assert.equal(rates({ n: 50, q: 50, p: 10, tp: 10 }).fpr, null);
  assert.equal(ratio(0, 0.5), null, 'A at 0');
  assert.equal(ratio(null, 0.5), null);
  assert.equal(ratio(0.5, 0), 0);
  assert.equal(closeness(0), 0);
  assert.equal(closeness(2), 0.5);
  assert.equal(closeness(1), 1);
});

test('attack-match: one attack for each scene', () => {
  assert.deepEqual(SCENES.map(s => s.answer).sort(), ATTACKS.map(a => a.id).sort());
  assert.ok(isMatch('s1', 'adversarial'));
  assert.ok(!isMatch('s1', 'poisoning'));
  assert.deepEqual(ATTACKS.filter(a => a.stage === '学習時').map(a => a.id), ['poisoning']);
});
