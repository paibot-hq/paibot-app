import assert from 'node:assert/strict';
import test from 'node:test';
import { bilinear, gradCam, integratedGradients, where } from './lesson-demos/apps/explainability-math.ts';

const A1 = [[0, 1, 2], [0, 2, 3], [0, 1, 1]], A2 = [[2, 1, 0], [3, 1, 0], [1, 0, 0]];
const cat = [[[0.2, 0.3, 0.4], [0.2, 0.3, 0.4], [0.2, 0.3, 0.4]], [[-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1]]];
const dog = [[[-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2]], [[0.5, 0.4, 0.3], [0.5, 0.4, 0.3], [0.5, 0.4, 0.3]]];

test('grad-cam-grid: the spec\'s cat and dog', () => {
  const c = gradCam([A1, A2], cat);
  assert.deepEqual(c.alphas, [0.3, -0.1]);
  assert.deepEqual(c.sum, [[-0.2, 0.2, 0.6], [-0.3, 0.5, 0.9], [-0.1, 0.3, 0.3]]);
  assert.equal(c.max, 0.9);
  assert.deepEqual(c.at, [1, 2], 'right middle');
  assert.deepEqual(c.cam[1], [0, 0.5, 0.9]);
  const d = gradCam([A1, A2], dog);
  assert.deepEqual(d.alphas, [-0.2, 0.4]);
  assert.equal(d.max, 1.2);
  assert.deepEqual(d.at, [1, 0], 'left middle');
  assert.equal(d.nothing, false);
  const none = gradCam([A1, A2], [cat[1], cat[1]]);
  assert.ok(none.nothing && none.at === null, 'all ≤ 0: nothing pushes the class up');
  assert.equal(bilinear(c.cam, 2, 1), 0.9);
  assert.ok(Math.abs(bilinear(c.cam, 1.5, 1) - 0.7) < 1e-9);
  assert.equal(bilinear(c.cam, -5, 9), c.cam[2][0], 'held flat outside');
});

test('ig-saturation: the spec\'s numbers', () => {
  const start = integratedGradients(20, 10);
  assert.equal(start.gradient, 0);
  assert.equal(start.approx, 0.8);
  assert.equal(start.exact, 1);
  assert.equal(integratedGradients(20, 50).approx, 0.96);
  assert.equal(integratedGradients(20, 3).approx, 0.666667);
  assert.equal(integratedGradients(20, 4).approx, 0.5);
  for (let x10 = 0; x10 <= 30; x10++) for (let m = 1; m <= 50; m++) {
    const ig = integratedGradients(x10, m);
    assert.equal(ig.points.length, m);
    assert.ok(Math.abs(ig.diff) <= ig.bound + 1e-9, `|diff| ≤ x/m at x = ${x10 / 10}, m = ${m}`);
  }
  const low = integratedGradients(5, 7);
  assert.equal(low.gradient, 1);
  assert.equal(low.approx, 0.5, 'x < 1: IG = gradient × input');
  assert.equal(low.gradTimesInput, 0.5);
  assert.equal(integratedGradients(10, 10).gradient, 0, 'x = 1 counts as 0');
  assert.equal(integratedGradients(0, 10).approx, 0);
  assert.equal(integratedGradients(20, 1).approx, 0, 'm = 1: gradient × input');
});

test('grad-cam-grid: where a cell is, in words, in each language', () => {
  assert.equal(where([1, 2]), '右中央');
  assert.equal(where([1, 1]), '中央');
  assert.equal(where([0, 1]), '中央上');
  assert.equal(where([1, 2], 'en'), 'the middle right');
  assert.equal(where([1, 2], 'zh'), '右侧中间');
  for (const lang of ['en', 'zh']) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const text = where([i, j], lang);
    assert.ok(text && !/[\u3040-\u30ff]/.test(text), `${lang}: ${text}`);
    if (lang === 'en') assert.ok(!/[\u3400-\u9fff]/.test(text), text);
  }
});
