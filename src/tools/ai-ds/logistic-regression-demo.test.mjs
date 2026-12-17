import assert from 'node:assert/strict';
import test from 'node:test';
import { canShift, clampT, fromLog, softmax, toLog, topClasses } from './lesson-demos/ml/logistic-regression-math.ts';

const r3 = p => p.map(x => x.toFixed(3));

test('softmax-temp: the spec\'s values', () => {
  const z = [2, 0.5, -1];
  assert.deepEqual(r3(softmax(z, 1)), ['0.786', '0.175', '0.039']);
  assert.deepEqual(r3(softmax(z, 0.5)), ['0.950', '0.047', '0.002']);
  assert.deepEqual(r3(softmax(z, 5)), ['0.437', '0.324', '0.240']);
});

test('softmax-temp: the sum is 1, and adding 2 to every logit changes nothing', () => {
  for (const T of [0.2, 0.5, 1, 3.3, 10]) {
    const p = softmax([2, 0.5, -1], T), q = softmax([4, 2.5, 1], T);
    assert.equal(p.reduce((a, b) => a + b, 0).toFixed(3), '1.000');
    p.forEach((x, i) => assert.ok(Math.abs(x - q[i]) < 1e-12));
  }
  const extreme = softmax([4, -4, -4], 0.2);
  assert.ok(extreme.every(Number.isFinite) && Math.abs(extreme[0] - 1) < 1e-15);
  assert.equal(canShift([2, 0.5, -1], 2), true);
  assert.equal(canShift([2.5, 0, 0], 2), false, 'past 4');
});

test('softmax-temp: ties and the temperature scale', () => {
  assert.deepEqual(topClasses([1, 1, 0]), [0, 1]);
  const p = softmax([1, 1, 0], 0.7);
  assert.equal(p[0], p[1]);
  assert.equal(clampT(0), 0.2);
  assert.equal(clampT(99), 10);
  assert.ok(Math.abs(fromLog(toLog(5)) - 5) < 1e-12);
  assert.ok(Math.abs(fromLog(toLog(0.2)) - 0.2) < 1e-12 && fromLog(toLog(0.2)) >= 0.2);
  assert.ok(fromLog(-5) >= 0.2 && fromLog(5) <= 10);
});
