import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from './lesson-demos/nn/optimizers-math.ts';

test('valley-race: the starting settings (η = 0.09, α = 0.5, 30 steps)', () => {
  const sgd = run('sgd', 0.09, 0.5, 30);
  assert.ok(Math.abs(sgd.path[1][1] / sgd.path[0][1] + 0.8) < 1e-12, 'w₂ × −0.8 a step');
  assert.ok(Math.abs(sgd.loss - 0.028) < 0.001);
  assert.ok(run('momentum', 0.09, 0.5, 30).loss < 1e-6);
  assert.equal(sgd.path.length, 31);
  assert.equal(run('sgd', 0.09, 0.5, 0).path.length, 1);
});

test('valley-race: the presets', () => {
  assert.ok(Math.abs(run('momentum', 0.09, 0.9, 30).loss - 0.64) < 0.01, 'α = 0.9 overshoots');
  const blow = run('sgd', 0.11, 0.5, 30);
  assert.equal(blow.diverged, 26);
  for (const p of blow.path) assert.ok(Math.abs(p[0]) <= 100 && Math.abs(p[1]) <= 100);
  for (const m of ['momentum', 'rmsprop', 'adam']) assert.equal(run(m, 0.11, 0.5, 100).diverged, null);
  for (const m of ['rmsprop', 'adam']) for (const eta of [0.005, 0.12]) assert.ok(Number.isFinite(run(m, eta, 0, 100).loss));
});
