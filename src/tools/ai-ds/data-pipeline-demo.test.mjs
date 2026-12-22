import assert from 'node:assert/strict';
import test from 'node:test';
import { RULES, SCENES, START_ORDER, STEP_LABEL, checkOrder, classify, move, tickName, zScore } from './lesson-demos/practice/data-pipeline-math.ts';

const orders = list => list.length <= 1 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest]));

test('pipeline-order: the first order breaks rules 1 and 2; 2 of the 120 orders pass', () => {
  assert.deepEqual(checkOrder(START_ORDER), [RULES[0], RULES[1]]);
  const all = orders(['split', 'stats', 'oversample', 'train', 'eval']);
  assert.equal(all.length, 120);
  const ok = all.filter(o => checkOrder(o).length === 0).map(o => o.join(' '));
  assert.deepEqual(ok.sort(), ['split oversample stats train eval', 'split stats oversample train eval']);
  assert.deepEqual(checkOrder(['split', 'train', 'stats', 'oversample', 'eval']), [RULES[3]]);
  assert.deepEqual(checkOrder(['eval', 'split', 'stats', 'oversample', 'train']), [RULES[2]]);
  assert.deepEqual(move(START_ORDER, 0, -1), START_ORDER, 'the first stays first');
  assert.deepEqual(move(START_ORDER, 2, -1).slice(0, 3), ['stats', 'split', 'oversample']);
  assert.equal(zScore(65, 50, 10), 1.5);
  assert.equal(zScore(65, 50, 0), 0, 'no NaN');
});

test('feature-timeline: the last card red at 前日15時, the last two at 月初', () => {
  const [visits, churn] = SCENES;
  const a = classify(visits, visits.predictAt);
  assert.deepEqual(a.features.map(x => x.usable), [true, true, true, false]);
  assert.equal(a.late, false);
  const b = classify(churn, churn.predictAt);
  assert.deepEqual(b.features.map(x => x.usable), [true, true, true, false, false]);
  const later = classify(visits, 4);
  assert.equal(later.leaks, 0);
  assert.equal(later.late, true, 'fewer red cards, but too late to predict');
  assert.equal(classify(visits, 99).usable, 4, 'clamped to the last tick');
  // The first tick holds a feature in both scenes, so some feature is always usable.
  for (const s of SCENES) assert.ok(classify(s, 0).usable > 0);
});

test('data-pipeline: the rules, steps and ticks in English and Chinese (no Japanese)', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const all = ['split', 'train', 'stats', 'oversample', 'eval'];
  const bad = [START_ORDER, ['eval', 'split', 'stats', 'oversample', 'train'], ['split', 'train', 'stats', 'oversample', 'eval']];
  for (const order of bad) {
    assert.equal(checkOrder(order, 'en').length, checkOrder(order).length, 'the same rules broken');
    for (const x of checkOrder(order, 'en')) assert.doesNotMatch(x, cjk, x);
    for (const x of checkOrder(order, 'zh')) assert.doesNotMatch(x, kana, x);
  }
  assert.deepEqual(checkOrder(START_ORDER), [RULES[0], RULES[1]], 'Japanese by default');
  for (const s of all) { assert.doesNotMatch(STEP_LABEL.en[s], cjk); assert.doesNotMatch(STEP_LABEL.zh[s], kana); assert.equal(STEP_LABEL.ja[s].length > 0, true); }
  for (const scene of SCENES) {
    for (let k = 0; k < scene.ticks.length; k++) {
      assert.doesNotMatch(tickName(scene, k, 'en'), cjk);
      assert.doesNotMatch(tickName(scene, k, 'zh'), kana);
    }
    for (const x of scene.features) { assert.doesNotMatch(x.label.en, cjk); assert.doesNotMatch(x.label.zh, kana); }
    assert.doesNotMatch(scene.title.en, cjk);
    assert.doesNotMatch(scene.title.zh, kana);
  }
  const [visits] = SCENES;
  assert.equal(tickName(visits, 2), '前日15時', 'Japanese as before');
  assert.equal(tickName(visits, 2, 'en'), 'Day before, 15:00');
  assert.equal(tickName(visits, 2, 'zh'), '前一天 15 点');
  assert.match(tickName(visits, 3, 'en'), /12:00/);
  assert.match(SCENES[0].features[0].label.en, /4/);
  assert.match(SCENES[0].features[0].label.zh, /4/);
});
