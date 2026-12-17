import assert from 'node:assert/strict';
import test from 'node:test';
import { FEATURES, angleDiff, circleDistance, clockPoint, leakScore, rawDiff } from './lesson-demos/data/features-math.ts';

test('clock-encoding: 23 and 0 are close on the circle', () => {
  assert.equal(rawDiff(23, 0), 23);
  assert.equal(angleDiff(23, 0), 15);
  assert.equal(circleDistance(23, 0).toFixed(3), '0.261');
  assert.equal(circleDistance(8, 9).toFixed(3), '0.261');
  assert.equal(circleDistance(0, 12).toFixed(3), '2.000');
  assert.equal(angleDiff(0, 12), 180);
  assert.equal(circleDistance(5, 5), 0);
  // The formula is the distance between the (sin, cos) points.
  const [s1, c1] = clockPoint(23), [s2, c2] = clockPoint(0);
  assert.ok(Math.abs(Math.hypot(s1 - s2, c1 - c2) - circleDistance(23, 0)) < 1e-12);
});

test('leak-check: the made-up accuracies', () => {
  const all = Object.fromEntries(FEATURES.map(x => [x.id, true]));
  assert.deepEqual(leakScore(all), { count: 7, leak: true, valid: 99, prod: 65 });
  const noLeak = { ...all, days: false, reason: false, next: false };
  assert.deepEqual(leakScore(noLeak), { count: 4, leak: false, valid: 65, prod: 65 });
  assert.deepEqual(leakScore({ ...noLeak, uses: false }), { count: 3, leak: false, valid: 62, prod: 62 });
  assert.deepEqual(leakScore({ ...all, uses: false, asks: false }), { count: 5, leak: true, valid: 93, prod: 59 });
  assert.deepEqual(leakScore({ next: true }), { count: 1, leak: true, valid: 87, prod: 53 });
  assert.equal(leakScore({}), null, 'no feature: no bars');
  assert.equal(FEATURES.filter(x => x.leak).length, 3);
});
