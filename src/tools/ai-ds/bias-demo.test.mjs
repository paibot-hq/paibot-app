import assert from 'node:assert/strict';
import test from 'node:test';

// Text shown in English has no Japanese (kana or kanji); text shown in Chinese has no kana.
const JA_IN_EN = /[\u3040-\u30ff\u3400-\u9fff]/, KANA = /[\u3040-\u30ff]/;
const checkText = (text, where) => {
  assert.ok(text.en && !JA_IN_EN.test(text.en), `${where}: en "${text.en}"`);
  assert.ok(text.zh && !KANA.test(text.zh), `${where}: zh "${text.zh}"`);
};
import { BIAS_FIRST_ORDER, BIAS_KINDS, BIAS_KIND_LABEL, BIAS_SCENES, binomial, rng, shuffled, survey } from './lesson-demos/data/bias-math.ts';

test('survey-sim: the bias stays however many answer', () => {
  const first = survey(80, 1000, false, 1);
  assert.ok(Math.abs(first.expected - 64) < 1e-9 && Math.abs(first.bias - 12) < 1e-9, '+12 points at first');
  assert.equal(first.estimates.length, 20);
  assert.deepEqual(survey(80, 1000, false, 1).estimates, first.estimates, 'a seed draws the same surveys');
  const spread = xs => Math.max(...xs) - Math.min(...xs);
  const big = survey(80, 100000, false, 1);
  assert.ok(spread(big.estimates) < 1.5 && spread(survey(80, 100, false, 1).estimates) > 5, 'more answers, less spread');
  assert.ok(Math.abs(big.estimates.reduce((s, x) => s + x, 0) / 20 - 64) < 0.5, 'but still around 64%');
  assert.ok(Math.abs(survey(40, 1000, false, 3).bias) < 1e-9, 'the population mix: no bias');
  assert.ok(Math.abs(survey(50, 1000, false, 3).expected - 55) < 1e-9, 'half and half: 55%');
  const weighted = survey(80, 1000, true, 1);
  assert.ok(weighted.weighted && Math.abs(weighted.expected - 52) < 1e-9);
  assert.ok(Math.abs(weighted.estimates.reduce((s, x) => s + x, 0) / 20 - 52) < 2);
  for (const pct of [0, 100]) {
    const one = survey(pct, 100, true, 1);
    assert.equal(one.weighted, false, `${pct}%: one layer only, no weighting`);
    assert.ok(one.estimates.every(Number.isFinite));
  }
  const small = survey(5, 100, true, 1);
  assert.deepEqual([small.nYoung, small.nOld, small.small], [5, 95, true]);
  assert.ok(small.estimates.every(Number.isFinite));
});

test('binomial draws stay in 0..n', () => {
  const random = rng(9);
  for (const n of [0, 1, 50, 5000, 100000]) for (const p of [0, 0.4, 0.7, 1]) {
    const k = binomial(n, p, random);
    assert.ok(Number.isInteger(k) && k >= 0 && k <= n);
  }
});

test('bias-sort: eight scenes, one of each kind', () => {
  assert.equal(BIAS_SCENES.length, 8);
  assert.deepEqual([...BIAS_SCENES.map(s => s.answer)].sort(), [...BIAS_KINDS].sort());
  assert.deepEqual([...shuffled(8, rng(4))].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...BIAS_FIRST_ORDER].sort((x, y) => x - y), [...Array(8).keys()], 'the first round shows each scene once');
  const answers = BIAS_FIRST_ORDER.map(i => BIAS_KINDS.indexOf(BIAS_SCENES[i].answer));
  assert.ok(answers.every((a, k) => k === 0 || a !== answers[k - 1] + 1), 'never the button right after the last answer');
  assert.ok(answers.some((a, k) => a !== k), 'not the buttons\' order');
});

test('bias-sort: every word shown is in English and Chinese too', () => {
  for (const kind of BIAS_KINDS) { checkText(BIAS_KIND_LABEL[kind], kind); assert.equal(BIAS_KIND_LABEL[kind].ja, kind); }
  for (const scene of BIAS_SCENES) { checkText(scene.text, scene.answer); checkText(scene.why, scene.answer); }
});
