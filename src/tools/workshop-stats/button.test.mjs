import assert from 'node:assert/strict';
import test from 'node:test';
import { SHOP, difference, effect, experiment, pValue, power, shuffle, significant, watch } from './labs/button-math.ts';
import { checkAnswers, close, readStats } from './checks.mjs';
import { seeded } from './labs/random.ts';

const TWICE = { na: 2000, a: 200, nb: 2000, b: 250 }, HUGE = { na: 100000, a: 10000, nb: 100000, b: 10300 };
const share = (times, seed, hit) => { const random = seeded(seed); let n = 0; for (let i = 0; i < times; i++) if (hit(random)) n++; return n / times; };

test('p-values: 8.9%, 1.4% and 2.7%, and the shuffle comes to the same', () => {
  assert.ok(close(pValue(SHOP), 0.0893, 0.0001) && close(pValue(TWICE), 0.0141, 0.0001) && close(pValue(HUGE), 0.0268, 0.0001));
  assert.ok(pValue({ ...SHOP, b: 128 }) > 0.05 && pValue({ ...SHOP, b: 129 }) < 0.05, 'from 129 on');
  assert.ok(close(pValue({ ...SHOP, b: 100 }), 1));
  assert.ok(close(share(6000, 3, random => Math.abs(shuffle(random)) >= 25), pValue(SHOP), 0.012));
  // A small case worked by hand: 3 of 4 against 1 of 4, (16 + 16 + 1 + 1) / 70.
  assert.ok(close(pValue({ na: 4, a: 1, nb: 4, b: 3 }), 34 / 70));
});

test('the differences and their intervals', () => {
  assert.ok(close(100 * difference(SHOP), 2.5));
  for (const [trial, from, to] of [[SHOP, -0.3, 5.3], [TWICE, 0.5, 4.5], [HUGE, 0.03, 0.57]]) {
    const e = effect(trial);
    assert.ok(close(100 * e.from, from, 0.05) && close(100 * e.to, to, 0.05), `${e.from} ${e.to}`);
  }
});

test('mistakes: about 5% false alarms, what is missed, and what looking every day does', () => {
  assert.ok(close(share(4000, 9, random => significant(experiment(random, 1000, 0.1, 0.1))), 0.05, 0.012));
  for (const [n, better, p] of [[1000, 0.125, 0.42], [2000, 0.125, 0.71], [4000, 0.125, 0.94], [8000, 0.11, 0.54]]) assert.ok(close(power(n, 0.1, better), p, 0.006), `${n}`);
  assert.ok(close(share(1500, 4, random => significant(experiment(random, 1000, 0.1, 0.125))), power(1000, 0.1, 0.125), 0.04));
  assert.ok(close(share(3000, 2, random => watch(random).some(z => Math.abs(z) > 1.96)), 0.22, 0.03));
  assert.ok(close(share(3000, 2, random => Math.abs(watch(random).at(-1)) > 1.96), 0.05, 0.015));
});

test('the quick checks give what the sums give', () => {
  assert.ok(effect(HUGE).from > 0, 'the interval of the example of 100,000 leaves 0 out');
  checkAnswers(readStats('button'), { '1-3': 100 * difference({ na: 500, a: 40, nb: 500, b: 55 }), '2-2': 100 * 90 / 1000, '2-3': 44 + 45, '4-1': 60 * 0.05 });
});
