import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { COLUMNS, COMPONENTS, PAIR, PAIR_MATRIX, PLACES, SHOPS, SPREADS, TOTAL, apply, column, covariance, covarianceMatrix, eigen, mean, shadows, variance } from './labs/summary-math.ts';

const shop = name => SHOPS.find(s => s.name === name);

test('the cafes: every column has mean 6 and variance 5, 味 and 接客 have covariance 4', () => {
  COLUMNS.forEach((_, i) => { assert.equal(mean(column(i)), 6); assert.equal(variance(column(i)), 5); });
  assert.deepEqual(covarianceMatrix([column(0), column(1)]), PAIR_MATRIX.map(row => [...row]));
  assert.ok(close(covariance(column(0), column(3)), 0), '味 and 駅の近さ do not move together');
  assert.ok(covariance(column(3), column(4)) > 4.8);
  assert.ok(close(mean(shop('C').scores), 6.8) && close(mean(shop('G').scores), 6.8));
  assert.deepEqual(SPREADS.map(s => variance(s.values)), [5, 0.25, 12.5]);
  assert.ok(SPREADS.every(s => mean(s.values) === 6));
});

test('the direction that scatters most is 45°, the eigenvector', () => {
  const at = degrees => mean(shadows(degrees).map(t => t * t));
  assert.ok(close(at(0), 5) && close(at(45), 9) && close(at(90), 5) && close(at(135), 1));
  for (let d = 0; d <= 180; d += 5) assert.ok(at(d) <= 9 + 1e-9 && at(d) >= 1 - 1e-9);
  assert.deepEqual(apply([1, 1]), [9, 9]);
  assert.deepEqual(eigen(PAIR_MATRIX).map(c => Math.round(c.value * 1e9) / 1e9), [9, 1]);
  assert.equal(PAIR.length, 8);
});

test('five columns on two axes', () => {
  const matrix = covarianceMatrix(COLUMNS.map((_, i) => column(i)));
  for (const { value, vector } of COMPONENTS) {
    assert.ok(close(vector.reduce((s, x) => s + x * x, 0), 1));
    matrix.forEach((row, i) => assert.ok(close(row.reduce((s, x, j) => s + x * vector[j], 0), value * vector[i], 1e-9)));
  }
  assert.ok(close(TOTAL, 25));
  assert.deepEqual(COMPONENTS.map(c => c.value.toFixed(1)), ['12.8', '9.9', '1.2', '1.0', '0.1']);
  const [first, second] = COMPONENTS.map(c => c.vector);
  assert.ok(first.slice(0, 3).every(x => close(x, 0.57, 0.01)) && first.slice(3).every(x => Math.abs(x) < 0.09));
  assert.ok(second.slice(3).every(x => close(x, 0.70, 0.01)) && second.slice(0, 3).every(x => Math.abs(x) < 0.12));
  const [, , c, , , , g] = PLACES;
  assert.ok(g[0] > 5 && g[1] < -4 && Math.abs(c[1]) < 1, 'G: good but hard to reach');
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('summary'), {
    '1-1': 8 * 5, '1-2': mean(shop('G').scores), '2-1': 8 - 6, '2-2': variance([4, 8]),
    '3-1': (shop('G').scores[0] - 6) * (shop('G').scores[1] - 6), '3-2': 32 / 8,
    '4-2': apply([1, -1])[0], '4-3': 100 * 9 / 10,
    '5-1': `約${Math.round(100 * (COMPONENTS[0].value + COMPONENTS[1].value) / TOTAL)}%`,
  });
});
