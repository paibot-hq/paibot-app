import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { BEST, MEAN_RENT, ROOMS, errors, leastSquares, mse, predict, total } from './labs/rent-math.ts';

test('the eight rooms fit y = 0.2x + 2 exactly, and the flat line at the mean rent has errors adding up to 0', () => {
  const fit = leastSquares();
  assert.ok(close(fit.a, BEST.a) && close(fit.b, BEST.b), `least squares gives ${fit.a}, ${fit.b}`);
  assert.equal(ROOMS.length, 8);
  assert.ok(close(MEAN_RENT, 8.65));
  assert.ok(close(total(errors(0, MEAN_RENT)), 0));
  assert.ok(close(total(errors(BEST.a, BEST.b)), 0));
  assert.ok(close(mse(BEST.a, BEST.b), 0.1575));
  // No line on the demo's grid (a by 0.01, b by 0.05) does better than the best one.
  for (let a = -10; a <= 40; a++) for (let b = 0; b <= 200; b++) assert.ok(mse(a / 100, b / 20) >= mse(BEST.a, BEST.b) - 1e-12);
});

test('the quick checks give what the data gives', () => {
  const room40 = ROOMS.find(r => r.area === 40);
  checkAnswers(readWorkshop('rent'), {
    '1-1': `${predict(BEST.a, BEST.b, 30)}万円`,
    '1-3': predict(BEST.a, BEST.b, 40) - predict(BEST.a, BEST.b, 30),
    '2-1': predict(BEST.a, BEST.b, 25), '2-3': predict(0.25, 1, 40),
    '3-1': room40.rent - predict(BEST.a, BEST.b, 40), '3-2': 0.4 - 0.2 - 0.5, '3-3': (0.4 - 0.2 - 0.5) / 3,
    '4-1': 2 - 2, '4-2': (1 + 9) / 2, '4-3': 3 ** 2 / 1 ** 2,
    '5-1': String(BEST.a), '5-3': predict(BEST.a, BEST.b, 28),
  });
});
