// The numbers behind eval/regression-metrics's residuals demo (./regression-metrics.tsx), apart so that the tests can
// check them (../../regression-metrics-demo.test.mjs). An error is (actual − predicted).

export const ERR_MIN = -10, ERR_MAX = 10;
export const clampErr = (e: number) => Math.max(ERR_MIN, Math.min(ERR_MAX, Math.round(e)));

export function metrics(errors: readonly number[]) {
  const n = errors.length;
  if (!n) return { mean: 0, mae: 0, mse: 0, rmse: 0, gap: 0 };
  const mean = errors.reduce((s, e) => s + e, 0) / n;
  const mae = errors.reduce((s, e) => s + Math.abs(e), 0) / n;
  const mse = errors.reduce((s, e) => s + e * e, 0) / n;
  const rmse = Math.sqrt(mse);
  // RMSE ≥ MAE always; a rounding error must not show as a negative gap.
  return { mean, mae, mse, rmse, gap: Math.max(0, rmse - mae) };
}

// The 5th error's slider runs 0..10 and shows a negative error at 0, so its − / ＋ buttons step the error itself by 1, like
// the −1 / +1 buttons: − on −3 gives −4, not 0. `asked` is what the stepper asked for from the shown value max(0, e).
export function fifthByButton(e: number, asked: number) {
  const shown = Math.max(0, e);
  const d = asked > shown ? 1 : asked < shown ? -1 : shown === 0 ? -1 : 1;
  return clampErr(e + d);
}
