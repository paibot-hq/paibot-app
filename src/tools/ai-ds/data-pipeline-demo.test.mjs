import assert from 'node:assert/strict';
import test from 'node:test';
import { RULES, SCENES, START_ORDER, checkOrder, classify, move, zScore } from './lesson-demos/practice/data-pipeline-math.ts';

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
