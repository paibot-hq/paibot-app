import assert from 'node:assert/strict';
import test from 'node:test';
import { argmax, fitView, guide, guide1, softmaxT } from './lesson-demos/apps/multimodal-math.ts';

const close = (a, b, eps = 5e-4) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test('clip-zero-shot: probabilities', () => {
  const p = softmaxT([0.28, 0.24, 0.2], 0.02);
  close(p[0], 0.867);
  assert.equal(argmax(p), 0);
  const flat = softmaxT([0.28, 0.24, 0.2], 1);
  assert.ok(Math.max(...flat) - Math.min(...flat) < 0.03, 'τ = 1: about 1/3 each');
  for (const x of softmaxT([0.2, 0.2, 0.2], 0.01)) close(x, 1 / 3, 1e-12);
  const sharp = softmaxT([0.5, -0.2, -0.2], 0.01);
  assert.ok(sharp.every(Number.isFinite) && Math.abs(sharp.reduce((a, b) => a + b) - 1) < 1e-12, 'no overflow at τ = 0.01');
  assert.equal(argmax(softmaxT([0.24, 0.28, 0.2], 0.02)), 1, 'swapping the similarities swaps the answer');
});

test('cfg-guidance: ε̂ along the line', () => {
  close(guide1(0.2, 0.5, 3), 1.1, 1e-12);
  assert.deepEqual(guide([0.2, 0.1], [0.5, 0.4], 0), [0.2, 0.1]);
  const one = guide([0.2, 0.1], [0.5, 0.4], 1);
  close(one[0], 0.5, 1e-12); close(one[1], 0.4, 1e-12);
  close(guide1(0.1, 0.3, 4), 0.9, 1e-12);
  assert.deepEqual(guide([0.3, 0.3], [0.3, 0.3], 10), [0.3, 0.3], 'no direction: w does nothing');
  const v = fitView([[0.2, 0.1], [0.5, 0.4], guide([0.2, 0.1], [0.5, 0.4], 10)]);
  for (const [x, y] of [[0.2, 0.1], [3.2, 3.1]]) assert.ok(x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1);
  assert.ok(fitView([[0, 0], [0, 0], [0, 0]]).span >= 1, 'a minimum span when the points meet');
});
