import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readStats } from './checks.mjs';
import { BAGS, BAG_SEED, EXAMPLE, MAIL, after, answers, bagOdds, groups, pickBag, ratio, toShare, wholeOdds } from './labs/positive-math.ts';
import { seeded } from './labs/random.ts';

test('a thousand people tested: 9 of 108', () => {
  const g = groups(EXAMPLE);
  for (const [kind, n] of Object.entries({ ill: 10, well: 990, hit: 9, miss: 1, alarm: 99, clear: 891 })) assert.ok(close(g[kind], n), kind);
  assert.ok(close(answers(EXAMPLE).ifPositive, 9 / 108) && close(answers(EXAMPLE).ifNegative, 0.999, 0.0005));
  assert.ok(close(answers(EXAMPLE).ifPositive / EXAMPLE.prior, 8.3, 0.05));
});

test('how common it is changes the answer', () => {
  for (const [prior, p] of [[0.1, 0.5], [0.2, 0.69], [0.3, 0.79]]) assert.ok(close(answers({ ...EXAMPLE, prior }).ifPositive, p, 0.005), `${prior}`);
});

test('multiplying the odds gives what counting gives', () => {
  assert.ok(close(ratio(EXAMPLE, true), 9) && close(ratio(EXAMPLE, false), 1 / 9));
  assert.ok(close(toShare(after(EXAMPLE, [true])), 9 / 108));
  // Two positives counted: 8.1 of the ill, 9.9 of the well.
  assert.ok(close(toShare(after(EXAMPLE, [true, true])), 8.1 / 18) && close(toShare(after(EXAMPLE, [true, true, true])), 0.88, 0.005));
  assert.ok(close(toShare(after(EXAMPLE, [true, false])), EXAMPLE.prior));
  assert.ok(close(bagOdds([true]), 2) && close(bagOdds([false]), 1 / 3));
});

test('the bags: whole odds, and a first game that goes back and forth', () => {
  assert.deepEqual([[], [true], [true, true], [true, true, true], [true, false], [false]].map(wholeOdds), [[1, 99], [1, 11], [9, 11], [81, 11], [1, 99], [1, 891]]);
  const random = seeded(BAG_SEED), bag = pickBag(random), draws = Array.from({ length: 8 }, () => random() < BAGS[bag]);
  assert.ok(draws.includes(true) && draws.includes(false) && draws[0] !== draws[1]);
});

test('the quick checks give what the sums give', () => {
  const mail = groups(MAIL), town = groups({ ...EXAMPLE, prior: 0.2 });
  assert.ok(close(town.hit, 180) && close(town.alarm, 80) && close(answers({ ...MAIL, wrong: 0.1 }).ifPositive, 0.6));
  assert.ok(close(mail.hit, 120) && close(mail.alarm, 40) && close(answers(MAIL).ifPositive, 0.75));
  assert.ok(close(answers({ prior: 0.001, found: 0.99, wrong: 0.02 }).ifPositive, 0.047, 0.0005), 'most warnings are false');
  checkAnswers(readStats('positive'), {
    '1-1': groups({ ...EXAMPLE, wrong: 0.2 }).alarm, '1-2': 100 * 50 / 200, '3-1': town.hit + town.alarm, '3-2': groups(EXAMPLE).clear,
    '4-1': 100 * toShare(1 / 4), '4-2': 100 * toShare(after(EXAMPLE, [true, true])), '4-3': 0.8 / 0.2,
    '5-1': 100 * toShare(bagOdds([true, true])), '5-2': groups({ ...MAIL, wrong: 0.1 }).alarm,
  });
});
