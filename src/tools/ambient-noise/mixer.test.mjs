import assert from 'node:assert/strict';
import test from 'node:test';
import { fft, LEVELS, makeLoop, PEAK, SOUNDS } from '../../lib/ambient/synth.ts';
import { bands, clean, GROUPS, PRESETS, PRESET_NAMES, presetOf } from './mixer.ts';

const RATE = 44100, LENGTH = 2 ** 16;
const loops = Object.fromEntries(SOUNDS.map(sound => [sound, makeLoop(sound, RATE, LENGTH)]));
// The strength in decibels between two frequencies, per hertz.
function strength(side, low, high) {
  const re = Float32Array.from(side), im = new Float32Array(side.length);
  fft(re, im);
  let power = 0, count = 0;
  for (let k = Math.ceil((low * LENGTH) / RATE); k < (high * LENGTH) / RATE; k++) { power += re[k] ** 2 + im[k] ** 2; count++; }
  return 10 * Math.log10(power / count);
}

test('every sound is made: finite, at its level, without strong peaks, and different in the two ears', () => {
  for (const sound of SOUNDS) {
    const { left, right } = loops[sound];
    let power = 0, peak = 0, apart = 0;
    for (let i = 0; i < LENGTH; i++) { power += left[i] ** 2 + right[i] ** 2; peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i])); apart += Math.abs(left[i] - right[i]); }
    const level = Math.sqrt(power / LENGTH / 2);
    assert.ok(Number.isFinite(level) && level > LEVELS[sound] * 0.7 && level < LEVELS[sound] * 1.05, `${sound}: level ${level}`);
    assert.ok(peak <= LEVELS[sound] * PEAK * 1.0001, `${sound}: peak ${peak}`);
    assert.ok(apart > 0, sound);
  }
});

test('the loops join up: the step over the end is like any other', () => {
  for (const sound of ['white', 'pink', 'brown', 'rain', 'waves', 'stream', 'wind', 'aircon', 'cabin']) {
    const { left } = loops[sound];
    let step = 0;
    for (let i = 1; i < LENGTH; i++) step += (left[i] - left[i - 1]) ** 2;
    assert.ok(Math.abs(left[0] - left[LENGTH - 1]) < 5 * Math.sqrt(step / LENGTH), sound);
  }
});

test('white noise is level, pink falls 3 dB and brown 6 dB an octave', () => {
  for (const [sound, fall] of [['white', 0], ['pink', 3.01], ['brown', 6.02]]) {
    const { left } = loops[sound], octaves = 4;
    const measured = (strength(left, 250, 500) - strength(left, 250 * 2 ** octaves, 500 * 2 ** octaves)) / octaves;
    assert.ok(Math.abs(measured - fall) < 0.4, `${sound}: ${measured.toFixed(2)} dB an octave`);
  }
});

test('the same seed gives the same sound', () => {
  assert.deepEqual(makeLoop('fire', RATE, 2 ** 13, 3).left, makeLoop('fire', RATE, 2 ** 13, 3).left);
});

test('the bands of the graph: a level spectrum stays level', () => {
  const values = bands(new Float32Array(4096).fill(-60), RATE, 72);
  assert.equal(values.length, 72);
  for (const value of values) assert.ok(Math.abs(value + 60) < 0.01);
});

test('every sound has one place in the mixer; mixes are recognised, and what was saved is cleaned', () => {
  assert.deepEqual(GROUPS.flatMap(g => g.sounds).sort(), [...SOUNDS].sort());
  for (const name of PRESET_NAMES) assert.equal(presetOf(PRESETS[name]), name);
  assert.equal(presetOf({ rain: 0.1 }), null);
  assert.deepEqual(clean({ rain: 2, waves: -1, brown: 'loud', nothing: 1, pink: 0.5 }), { rain: 1, pink: 0.5 });
  assert.deepEqual(clean(null), {});
});
