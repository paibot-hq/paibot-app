import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALPHA_BAR, HEART, beta, boxMuller, clipEps, diffusionCoefs, grey, noisy, normals, reparamGrad, reparamZ,
} from './lesson-demos/apps/generative-models-math.ts';

test('reparam: z = μ + σε and its gradients', () => {
  assert.equal(reparamZ(1, 0.5, -0.8).toFixed(2), '0.60');
  assert.equal(reparamZ(2, 0.5, 1.2).toFixed(2), '2.60', 'the quick check');
  assert.deepEqual(reparamGrad(-0.8), { dMu: 1, dSigma: -0.8 });
  assert.equal(clipEps(3.7), 2.5);
  assert.equal(clipEps(-9), -2.5);
  assert.equal(clipEps(NaN), 0);
  assert.equal(reparamZ(3, 2, 5), 8, 'the largest z stays on the −8..8 line');
  assert.equal(reparamZ(-3, 2, -5), -8);
  assert.ok(Number.isFinite(boxMuller(0, 0.3)));
});

test('reparam: drawn noise is standard normal-ish and the same for a seed', () => {
  const xs = normals(1, 20000), mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
  assert.ok(Math.abs(mean) < 0.03 && Math.abs(sd - 1) < 0.03, `${mean} ${sd}`);
  assert.deepEqual(normals(7, 64), normals(7, 64));
  assert.notDeepEqual(normals(7, 64), normals(8, 64));
});

test('diffusion-noise: the linear schedule', () => {
  assert.equal(beta(1), 0.0001);
  assert.ok(Math.abs(beta(1000) - 0.02) < 1e-15);
  assert.equal(ALPHA_BAR.length, 1001);
  assert.equal(ALPHA_BAR[0], 1);
  const at = t => diffusionCoefs(t).signal.toFixed(3);
  assert.deepEqual([at(0), at(100), at(500), at(1000)], ['1.000', '0.947', '0.280', '0.006']);
  for (let t = 0; t <= 1000; t += 10) {
    const c = diffusionCoefs(t);
    assert.ok(Math.abs(c.signal ** 2 + c.noise ** 2 - 1) < 1e-12);
  }
  assert.equal(diffusionCoefs(0).noise, 0);
});

test('diffusion-noise: the heart, x_t and its greys', () => {
  assert.equal(HEART.length, 64);
  assert.ok(HEART.every(x => x === 1 || x === -1));
  const eps = normals(7, 64);
  assert.deepEqual(noisy(HEART, eps, 0), HEART, 't = 0 is the picture itself');
  assert.deepEqual([grey(-3), grey(-1), grey(0), grey(1), grey(4), grey(NaN)], [0, 0, 128, 255, 255, 128]);
});
