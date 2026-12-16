import assert from 'node:assert/strict';
import test from 'node:test';
import { SIMPSON_INITIAL, duration, sampleSize, simpson } from './lesson-demos/business/analysis-design-math.ts';

test('simpson: the reversal and when it goes away', () => {
  const { a, b } = SIMPSON_INITIAL;
  const s = simpson(a, b);
  assert.deepEqual([s.a.nPc, s.a.nSp, s.b.nPc, s.b.nSp], [2000, 2000, 3600, 400]);
  assert.equal(s.a.overall.toFixed(2), '4.00');
  assert.equal(s.b.overall.toFixed(2), '5.10');
  assert.equal(s.bAsA.toFixed(2), '3.50');
  assert.equal(s.reversed, true);
  assert.equal(simpson({ ...a, pcPct: 50 }, { ...b, pcPct: 50 }).reversed, false, 'the same mix: no reversal');
  // A layer without visitors is left out of the judgement.
  const noSp = simpson({ ...a, pcPct: 100 }, b);
  assert.equal(noSp.layers[1].has, false);
  assert.equal(noSp.reversed, false);
  // A tie in a layer is not a win.
  assert.equal(simpson({ ...a, cvrSp: 1.5 }, b).reversed, false);
});

test('ab-sample-size: the visitors per group', () => {
  assert.equal(sampleSize(0.05, 0.06, 5, 80), 8146);
  const half = sampleSize(0.05, 0.055, 5, 80);
  assert.equal((half / 8146).toFixed(2), '3.83');
  assert.ok(sampleSize(0.05, 0.06, 1, 90) > 8146);
  assert.equal(sampleSize(0.05, 0.05, 5, 80), null);
  assert.equal(sampleSize(0.06, 0.05, 5, 80), null);
  const d = duration(8146, 2000);
  assert.equal(d.days.toFixed(3), '8.146');
  assert.equal(d.weeks, 2);
  assert.equal(duration(8146, 0), null);
  assert.equal(duration(7000, 2000).weeks, 1, 'exactly 7 days is one week');
});
