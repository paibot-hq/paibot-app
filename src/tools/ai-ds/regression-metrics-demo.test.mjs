import assert from 'node:assert/strict';
import test from 'node:test';
import { clampErr, metrics } from './lesson-demos/eval/regression-metrics-math.ts';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ≈ ${b}`);

test('residuals: the presets', () => {
  const even = metrics([1, -1, 1, -1, 1]);
  near(even.mae, 1); near(even.rmse, 1); near(even.gap, 0); near(even.mean, 0.2);
  const big = metrics([1, -1, 1, -1, 9]);
  near(big.mae, 2.6); near(big.mse, 17); near(big.rmse, Math.sqrt(17)); assert.equal(big.rmse.toFixed(2), '4.12');
  const cancel = metrics([3, -3, 0, 0, 0]);
  near(cancel.mean, 0); near(cancel.mae, 1.2); assert.equal(cancel.rmse.toFixed(2), '1.90');
  assert.deepEqual(metrics([0, 0, 0, 0, 0]), { mean: 0, mae: 0, mse: 0, rmse: 0, gap: 0 });
  assert.deepEqual(metrics([]), { mean: 0, mae: 0, mse: 0, rmse: 0, gap: 0 });
});

test('residuals: RMSE ≥ MAE, and errors stay within −10 to 10', () => {
  for (let t = 0; t < 200; t++) {
    const e = Array.from({ length: 5 }, (_, i) => ((t * 7 + i * 13) % 21) - 10);
    const m = metrics(e);
    assert.ok(m.rmse >= m.mae - 1e-12 && m.gap >= 0);
  }
  assert.equal(clampErr(11), 10); assert.equal(clampErr(-12), -10); assert.equal(clampErr(3.4), 3);
});

test('residuals: the 5th error stepper buttons step the error by 1, also when it is negative (shown at 0)', async () => {
  const { fifthByButton } = await import('./lesson-demos/eval/regression-metrics-math.ts');
  assert.equal(fifthByButton(-3, 0), -4, '− on −3 (shown 0, asks 0) goes down, not up to 0');
  assert.equal(fifthByButton(-3, 1), -2, '＋ on −3 (shown 0, asks 1) goes up by 1');
  assert.equal(fifthByButton(0, 0), -1, '− on 0');
  assert.equal(fifthByButton(0, 1), 1);
  assert.equal(fifthByButton(5, 4), 4);
  assert.equal(fifthByButton(5, 6), 6);
  assert.equal(fifthByButton(10, 10), 10, '＋ at the top stays');
  assert.equal(fifthByButton(-10, 0), -10, '− at the bottom stays');
});
