import assert from 'node:assert/strict';
import test from 'node:test';

// Text shown in English has no Japanese (kana or kanji); text shown in Chinese has no kana.
const JA_IN_EN = /[\u3040-\u30ff\u3400-\u9fff]/, KANA = /[\u3040-\u30ff]/;
const checkText = (text, where) => {
  assert.ok(text.en && !JA_IN_EN.test(text.en), `${where}: en "${text.en}"`);
  assert.ok(text.zh && !KANA.test(text.zh), `${where}: zh "${text.zh}"`);
};
import { METHOD_LABEL, fit, minmaxLeakChange, quantile, scaler, stdPop, transform } from './lesson-demos/data/preprocessing-math.ts';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);

test('scaler: the training values 20, 35, 50, 65, 80', () => {
  const minmax = scaler(80, 86, 'minmax', false);
  assert.deepEqual(minmax.scaled, [0, 0.25, 0.5, 0.75, 1]);
  near(minmax.newScaled, 1.1); // outside the training range: above 1
  assert.equal(minmax.inRange, false);
  near(scaler(80, 95, 'minmax', false).newScaled, 1.25, 1e-12); // the lesson's check: (95 − 20)/60
  const standard = scaler(80, 86, 'standard', false);
  near(standard.fit.mean, 50);
  near(standard.fit.sd, Math.sqrt(450)); // divided by n
  near(standard.newScaled, 36 / Math.sqrt(450));
  const robust = scaler(80, 86, 'robust', false);
  assert.deepEqual([robust.fit.q1, robust.fit.median, robust.fit.q3], [35, 50, 65]);
  near(robust.newScaled, 1.2);
});

test('scaler: an outlier squeezes min-max, and a leak changes the yardstick', () => {
  const outlier = scaler(400, 86, 'minmax', false);
  assert.ok(outlier.scaled.slice(0, 4).every(x => x < 0.12), 'the other four near 0');
  assert.equal(outlier.inRange, true);
  for (const x of [0, 50, 86, 120]) {
    const leaked = scaler(80, x, 'minmax', true);
    assert.ok(leaked.newScaled >= 0 && leaked.newScaled <= 1, `${x} fits 0-1 once it is in the fit`);
  }
  near(scaler(80, 86, 'robust', true).fit.median, 57.5); // six values
  near(quantile([20, 35, 50, 65, 80, 86], 0.25), 38.75); // linear interpolation
  // Every value the same: no spread, no NaN.
  assert.equal(transform(fit([5, 5, 5], 'standard'), 7), 0);
  assert.equal(stdPop([]), 0);
});

test('scaler: the leak moves min-max only for a new value outside the training range', () => {
  assert.deepEqual(minmaxLeakChange(80, 50), { minFrom: 20, minTo: 20, maxFrom: 80, maxTo: 80, changed: false });
  assert.deepEqual(minmaxLeakChange(80, 86), { minFrom: 20, minTo: 20, maxFrom: 80, maxTo: 86, changed: true });
  assert.deepEqual(minmaxLeakChange(80, 5), { minFrom: 20, minTo: 5, maxFrom: 80, maxTo: 80, changed: true });
  near(scaler(80, 50, 'minmax', true).newScaled, 0.5); // same scale as without the leak
  near(scaler(80, 86, 'minmax', true).newScaled, 1);
});

test('scaler: the method names in English and Chinese', () => {
  for (const m of ['minmax', 'standard', 'robust']) checkText(METHOD_LABEL[m], m);
});
