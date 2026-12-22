import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLANK, FS_CHOICES, chirpHz, ctcCollapse, ctcWrongOrder, labelTuple, mergeRepeats, nextSymbol, spectrogramTiles, stft, toSamples,
} from './lesson-demos/apps/speech-math.ts';

const E = BLANK;

test('stft-frames: the starting numbers (16000 Hz, 25 ms, 10 ms)', () => {
  const s = stft(16000, 25, 10);
  assert.deepEqual([s.n, s.s, s.frames, s.df, s.span, s.gap], [400, 160, 98, 40, 0.025, false]);
});

test('stft-frames: samples drop the fraction; the lesson\'s quick checks', () => {
  assert.equal(toSamples(25, 44100), 1102);
  assert.equal(toSamples(5, 44100), 220);
  assert.equal(stft(8000, 50, 20, 8000).frames, 48, 'L = 8000, N = 400, S = 160');
  assert.equal(16000 / 512, 31.25);
});

test('stft-frames: every choice gives frames, a finite step and a tile of area 1', () => {
  for (const fs of FS_CHOICES) for (let win = 5; win <= 100; win += 5) for (let hop = 5; hop <= 50; hop += 5) {
    const s = stft(fs, win, hop);
    assert.ok(s.frames >= 1 && Number.isFinite(s.df));
    assert.ok((s.frames - 1) * s.s + s.n <= fs, 'no frame runs past the end');
    assert.ok(s.frames * s.s + s.n > fs, 'and no more fit');
    assert.ok(Math.abs(s.span * s.df - 1) < 1e-12);
    assert.equal(s.gap, hop > win);
  }
  assert.equal(stft(8000, 100, 10, 100).frames, 0, 'a window longer than the sound: no frame');
});

test('stft-frames: the spectrogram tiles', () => {
  const t = spectrogramTiles(16000, 400);
  assert.equal(t.cols, 40);
  assert.equal(t.rows, 200);
  assert.equal(t.clickCol, 20);
  assert.equal(t.tone.length, 40);
  for (let k = 1; k < t.tone.length; k++) assert.ok(t.tone[k] >= t.tone[k - 1], 'the tone rises');
  for (const fs of FS_CHOICES) assert.ok(chirpHz(1) < fs / 2);
  const wide = spectrogramTiles(44100, toSamples(100, 44100));
  assert.ok(wide.tone.every(r => r >= 0 && r < wide.rows));
});

test('ctc-collapse: the starting frames, and the other order', () => {
  const start = ['b', 'b', E, 'b', 'a', 'a', E, 'a'];
  assert.deepEqual(mergeRepeats(start), ['b', E, 'b', 'a', E, 'a']);
  assert.deepEqual(ctcCollapse(start), ['b', 'b', 'a', 'a']);
  assert.deepEqual(ctcWrongOrder(start), ['b', 'a']);
  assert.deepEqual(ctcCollapse(['a', 'a', E, 'b']), ['a', 'b']);
  assert.deepEqual(ctcCollapse(['a', E, 'a', 'a']), ['a', 'a']);
  assert.deepEqual(ctcWrongOrder(['a', E, 'a']), ['a']);
});

test('ctc-collapse: presets and taps', () => {
  assert.equal(ctcCollapse(['h', 'h', 'e', E, 'l', 'l', E, 'l', 'o', 'o']).join(''), 'hello');
  assert.deepEqual(ctcCollapse([E, E, E]), []);
  assert.deepEqual(ctcCollapse([]), []);
  const letters = ['a', 'b', 'c'];
  assert.deepEqual([E, 'a', 'b', 'c'].map(x => nextSymbol(x, letters)), ['a', 'b', 'c', E]);
  assert.equal(nextSymbol('z', letters), E);
});

test('ctc-collapse: the label sequence in words, in each language', () => {
  assert.equal(labelTuple(['b', 'a']), '(b, a)');
  assert.equal(labelTuple([]), '空の列');
  for (const lang of ['en', 'zh']) {
    assert.equal(labelTuple(['b', 'a', 'a'], lang), '(b, a, a)');
    const empty = labelTuple([], lang);
    assert.ok(empty && !/[\u3040-\u30ff]/.test(empty), `${lang}: ${empty}`);
    if (lang === 'en') assert.ok(!/[\u3400-\u9fff]/.test(empty));
  }
});
