import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMINOES, GAP_AFTER, RECEIPTS, breaking, implies, mustTurn, oddSum, reach } from './lesson-demos/discrete/proofs-math.ts';

test('proofs: only "used" and "not a member" can break the rule, as the lesson says', () => {
  assert.deepEqual([[true, true], [true, false], [false, true], [false, false]].map(([p, q]) => implies(p, q)), [true, false, true, true]);
  assert.deepEqual(mustTurn, ['used', 'guest']);
  const back = Object.fromEntries(RECEIPTS.map(receipt => [receipt.text, breaking(receipt)]));
  assert.deepEqual(back, { '使った': '会員でない', '使っていない': null, '会員': null, '会員でない': '使った' });
  // The contrapositive is true exactly when the rule is; the converse is not.
  const cases = [[true, true], [true, false], [false, true], [false, false]];
  assert.ok(cases.every(([p, q]) => implies(p, q) === implies(!q, !p)));
  assert.ok(cases.some(([p, q]) => implies(p, q) !== implies(q, p)));
});

test('proofs: the dominoes fall as far as the two parts of the proof reach, over the sums of the odd numbers', () => {
  assert.deepEqual([reach(true, false), reach(true, true), reach(false, false), reach(false, true)], [DOMINOES, GAP_AFTER, 0, 0]);
  for (let n = 1; n <= DOMINOES; n++) {
    assert.equal(oddSum(n).reduce((a, b) => a + b, 0), n * n);
    assert.equal(oddSum(n).at(-1), 2 * n - 1);
  }
  // The lesson's formula that gives a prime forty times, then not.
  const prime = m => { for (let d = 2; d * d <= m; d++) if (m % d === 0) return false; return m > 1; };
  assert.ok(Array.from({ length: 40 }, (_, n) => n * n + n + 41).every(prime));
  assert.equal(40 * 40 + 40 + 41, 41 * 41);
});
