import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATTACKS, ATTACK_ORDER, PARITY_PRESETS, rateFractions, ratioWords, shownRatio, SCENES, START, closeness, isMatch, isValid, range, rates, ratio, setCount,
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

test('parity-ratio: fractions beside the rates, and words from the shown ratio', () => {
  const [, sameRate] = PARITY_PRESETS;
  const fa = rateFractions(sameRate.a), fb = rateFractions(sameRate.b);
  assert.deepEqual([fa.fpr, fb.fpr], [[2, 60], [16, 60]]);
  assert.deepEqual([fa.pass, fa.tpr], [[30, 100], [28, 40]]);
  // the fractions are the rates
  for (const p of PARITY_PRESETS) for (const g of [p.a, p.b]) {
    const r = rates(g), fr = rateFractions(g);
    for (const k of ['pass', 'tpr', 'fpr']) if (r[k] !== null) assert.equal(r[k], fr[k][0] / fr[k][1]);
  }
  // 16/60 over 2/60 is 8 exactly, which the fractions show (0.27 / 0.03 would be 9)
  assert.equal(ratio(rates(sameRate.a).fpr, rates(sameRate.b).fpr), 8);
  // the same shown "0.80" gets the same words: 35/44 = 0.795… and 40/50 = 0.8
  const r1 = ratio(44 / 100, 35 / 100), r2_ = ratio(50 / 100, 40 / 100);
  assert.equal(shownRatio(r1), 0.8);
  assert.equal(shownRatio(r2_), 0.8);
  assert.equal(ratioWords(r1), '1からやや離れている');
  assert.equal(ratioWords(r2_), '1からやや離れている');
  assert.equal(ratioWords(0.895), 'ほぼ1（そろっている）'); // shown as 0.90, so its words are those of 0.90
  assert.equal(ratioWords(1.25), '1からやや離れている');
  assert.equal(ratioWords(0.5), '1から大きく離れている');
  assert.equal(ratioWords(1), 'ほぼ1（そろっている）');
});

test('attack-match: the names are not shown in the scenes\' order', () => {
  assert.deepEqual([...ATTACK_ORDER].sort(), ATTACKS.map(a => a.id).sort());
  SCENES.forEach((s, i) => assert.notEqual(ATTACK_ORDER[i], s.answer, `${s.id}: the name beside it is not its answer`));
});

// English and Chinese: no Japanese left, the numbers kept.
import { attackText, keyNames, presetLabel, sceneText } from './lesson-demos/ethics/fairness-safety-math.ts';
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('parity-ratio and attack-match in English and Chinese', () => {
  assert.equal(ratioWords(0.895), ratioWords(0.895, 'ja'));
  assert.equal(presetLabel(0), '冒頭の例');
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const texts = [
      ...Object.values(keyNames(lang)),
      ...[0.5, 0.8, 0.895, 1, 1.25].map(r => ratioWords(r, lang)),
      ...PARITY_PRESETS.map((_, i) => presetLabel(i, lang)),
      ...ATTACKS.flatMap(a => Object.values(attackText(a.id, lang))),
      ...SCENES.map(s => sceneText(s.id, lang)),
    ];
    for (const text of texts) { assert.ok(text, `${lang}: every text there`); assert.doesNotMatch(text, bad, `${lang}: ${text}`); }
    // the same words for the same shown ratio, three kinds of words
    assert.equal(ratioWords(ratio(44 / 100, 35 / 100), lang), ratioWords(0.8, lang));
    assert.equal(new Set([0.5, 0.8, 1].map(r => ratioWords(r, lang))).size, 3);
  }
  assert.match(ratioWords(1, 'zh'), /1/);
  assert.equal(attackText('poisoning').stage, '学習時');
});
