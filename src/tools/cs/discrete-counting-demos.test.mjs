import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangements, atLeastOne, falling, gathered, hits, product } from './lesson-demos/discrete/counting-math.ts';

const near = (x, y, tol = 1e-9) => assert.ok(Math.abs(x - y) <= tol, `${x} is not ${y}`);
const factorial = n => product(falling(n, n));

test('counting: lining up 3 of 5 gives 60 ways, 6 for each of the 10 groups', () => {
  assert.deepEqual([arrangements(5, 3).length, gathered(5, 3).length], [60, 10]);
  assert.deepEqual(falling(5, 3), [5, 4, 3]);
  for (let n = 3; n <= 5; n++) for (let r = 1; r <= 3; r++) {
    const ways = arrangements(n, r), groups = gathered(n, r);
    assert.equal(new Set(ways).size, ways.length);
    assert.equal(ways.length, product(falling(n, r)));
    assert.equal(groups.length, factorial(n) / factorial(r) / factorial(n - r));
    assert.ok(groups.every(group => group.ways.length === factorial(r)));
  }
});

test('counting: 100 draws at 1% miss altogether about 37% of the time, and the bars add up to 1', () => {
  near(atLeastOne(100, 0.01), 0.634, 5e-4);
  near(hits(100, 0.01, 3)[0], 0.366, 5e-4);
  near(atLeastOne(3, 0.5), 7 / 8);
  for (const p of [0.01, 0.03, 0.1]) for (const n of [1, 2, 3, 4, 10, 100, 300]) {
    const parts = hits(n, p, 3);
    assert.equal(parts.length, 5);
    assert.ok(parts.every(x => x >= 0));
    near(parts.reduce((a, b) => a + b, 0), 1);
    for (let k = 0; k <= Math.min(n, 3); k++) near(parts[k], product(falling(n, k)) / factorial(k) * p ** k * (1 - p) ** (n - k));
    for (let k = n + 1; k <= 3; k++) near(parts[k], 0);
  }
});
