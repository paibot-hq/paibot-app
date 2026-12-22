import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, Phi, accuracyAlarm, accuracyPct, inputAlarm, inputShift, noDropNote, shiftedDown } from './lesson-demos/practice/operations-math.ts';

// Expected values from python3 (math.erf): 1 − |Φ(c−μ) − Φ(−μ)| − (1 − Φ(3−μ)).
test('drift-monitor: the presets\' accuracies', () => {
  assert.deepEqual(PRESETS.map(p => accuracyPct(p.mu, p.c)), [99.9, 84.1, 71.1, 82.7]);
  assert.equal(accuracyPct(-1, 0).toFixed(1), '100.0');
  assert.equal(accuracyPct(0.5, 0.6), 76.3, 'rounds as the exact value 76.25000036 does');
  assert.deepEqual(PRESETS.map(p => accuracyAlarm(p.mu, p.c)), [false, true, true, true]);
  assert.ok(Math.abs(Phi(1) - 0.8413447460685429) < 1e-13);
});

test('drift-monitor: the input alarm at |μ| ≥ 0.5, in tenths', () => {
  assert.equal(inputAlarm(0.4), false);
  assert.equal(inputAlarm(0.5), true);
  assert.equal(inputAlarm(0.1 * 5), true);
  assert.equal(inputAlarm(-0.5), true);
  assert.equal(inputAlarm(0), false);
  assert.equal(shiftedDown(-1), true);
  assert.equal(shiftedDown(-0.4), false);
  for (let m = -20; m <= 20; m++) for (let c = -15; c <= 15; c++) assert.ok(Number.isFinite(accuracyPct(m / 10, c / 10)));
});

test('drift-monitor: a small shift is told apart, and the note only where the accuracy did not fall', () => {
  assert.deepEqual([0, 0.1, 0.4, -0.4, 0.5, -2].map(inputShift), ['none', 'small', 'small', 'small', 'alarm', 'alarm']);
  assert.equal(noDropNote(-1, 0), true, 'μ = −1, c = 0: 100.0%');
  assert.equal(accuracyPct(-1, -1), 65.9);
  assert.equal(noDropNote(-1, -1), false, 'not beside a large fall');
  assert.equal(noDropNote(-0.4, 0), false, 'no alarm, no note');
  for (let m = -20; m <= -5; m++) assert.equal(noDropNote(m / 10, 0), true, 'every downward shift with c = 0');
});

test('drift-monitor: the presets\' labels in English and Chinese (no Japanese)', () => {
  for (const p of PRESETS) {
    assert.doesNotMatch(p.label.en, /[\u3040-\u30ff\u3400-\u9fff]/);
    assert.doesNotMatch(p.label.zh, /[\u3040-\u30ff]/);
  }
  assert.deepEqual(PRESETS.map(p => p.label.ja), ['学習時のまま', 'データドリフト', 'コンセプトドリフト', '両方']);
});
