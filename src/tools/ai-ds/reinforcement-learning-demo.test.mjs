import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST_SEED, averageRuns, clampEpsilon, estimates, greedyArms, greedyChance, pull, pullMany, start, total } from './lesson-demos/ml/reinforcement-learning-math.ts';

test('bandit: before any pull every estimate is 0 and all three tie', () => {
  const b = start(1);
  assert.deepEqual(estimates(b), [0, 0, 0]);
  assert.deepEqual(greedyArms(b), [0, 1, 2]);
  assert.equal(greedyChance(0.1).toFixed(3), '0.933');
  assert.equal(greedyChance(0), 1);
  assert.equal(greedyChance(1).toFixed(3), '0.333');
});

test('bandit: a run is replayed by its seed, and its numbers add up', () => {
  const a = pullMany(start(5), 0.1, 200), b = pullMany(start(5), 0.1, 200);
  assert.deepEqual(a, b);
  assert.equal(a.cumulative.length, 200);
  assert.equal(a.counts.reduce((x, y) => x + y, 0), 200);
  assert.equal(a.sums.reduce((x, y) => x + y, 0), total(a));
  assert.equal(a.bestPulls, a.counts[2]);
  assert.notDeepEqual(pullMany(start(6), 0.1, 200), a, 'another seed, another run');
  const one = pull(start(5), 0.1);
  assert.equal(one.cumulative.length, 1);
});

test('bandit: ε = 0 only exploits (after the first ties), ε = 1 spreads evenly', () => {
  let b = start(3);
  for (let i = 0; i < 200; i++) {
    const next = pull(b, 0), arm = next.counts.findIndex((n, k) => n !== b.counts[k]);
    assert.ok(greedyArms(b).includes(arm), 'ε = 0 picks an arm with the largest estimate');
    b = next;
  }
  const all = pullMany(start(3), 1, 3000);
  for (const n of all.counts) assert.ok(n > 850 && n < 1150);
});

test('bandit: 100 runs of 200 pulls, near the spec\'s 20,000-run figures', () => {
  const a0 = averageRuns(0), a1 = averageRuns(0.1), a2 = averageRuns(1);
  assert.ok(Math.abs(a0.reward - 0.50) < 0.02 && Math.abs(a0.best - 0.43) < 0.03, JSON.stringify(a0));
  assert.ok(Math.abs(a1.reward - 0.55) < 0.02 && Math.abs(a1.best - 0.63) < 0.03, JSON.stringify(a1));
  assert.ok(Math.abs(a2.reward - 0.47) < 0.02 && Math.abs(a2.best - 0.33) < 0.03, JSON.stringify(a2));
  assert.deepEqual(averageRuns(0.1), a1, 'fixed seeds');
});

test('bandit: ε stays on its 0.05 grid', () => {
  assert.equal(clampEpsilon(0.1), 0.1);
  assert.equal(clampEpsilon(0.12), 0.1);
  assert.equal(clampEpsilon(-1), 0);
  assert.equal(clampEpsilon(2), 1);
});

test('bandit: the first run shows what the text says (ε = 0 stuck on a worse arm, ε = 0.1 ahead)', () => {
  assert.equal(FIRST_SEED, 4);
  const run = eps => pullMany(start(FIRST_SEED), eps, 200);
  const g = run(0), e = run(0.1), r = run(1);
  assert.deepEqual([total(g), total(e), total(r)], [62, 113, 94]);
  assert.equal(g.counts[0], 200, 'ε = 0 never pulls the best arm');
  assert.equal(e.counts[2], 182);
  // "別の乱数で" goes to seed 5, where ε = 0 is lucky this once.
  assert.ok(total(pullMany(start(FIRST_SEED + 1), 0, 200)) > total(pullMany(start(FIRST_SEED + 1), 0.1, 200)));
});
