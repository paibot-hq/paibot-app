import assert from 'node:assert/strict';
import test from 'node:test';
import { LOGITS, PROMPT, TOKENS, WORDS, argmax, clampLength, cosine, cosineMatrix, oneHot, pct, sampleIndex, softmaxT } from './lesson-demos/apps/nlp-math.ts';

const v = word => WORDS.find(w => w.word.ja === word).v;

test('word-vectors: the starting cosine similarities', () => {
  const want = [['犬', '猫', '0.98'], ['犬', '車', '0.00'], ['犬', '走る', '0.76'], ['猫', '走る', '0.88'], ['車', '走る', '0.65'], ['猫', '車', '0.22']];
  for (const [a, b, value] of want) assert.equal(cosine(v(a), v(b)).toFixed(2), value, `${a}–${b}`);
  assert.deepEqual(cosineMatrix(WORDS.map(w => w.v)).map((row, i) => row[i].toFixed(2)), ['1.00', '1.00', '1.00', '1.00']);
});

test('word-vectors: doubling a length keeps the cosine; one-hot gives 0 for every pair', () => {
  const a = v('犬'), b = v('走る');
  assert.ok(Math.abs(cosine([a[0] * 2, a[1] * 2], b) - cosine(a, b)) < 1e-12);
  const hot = oneHot(4);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const dot = hot[i].reduce((s, x, k) => s + x * hot[j][k], 0);
    assert.equal(dot, i === j ? 1 : 0);
  }
});

test('word-vectors: a dragged tip stays 0.5 to 4 from the origin', () => {
  assert.deepEqual(clampLength([0, 0]), [0.5, 0]);
  const short = clampLength([0.1, 0.1]);
  assert.ok(Math.abs(Math.hypot(...short) - 0.5) < 1e-9);
  const long = clampLength([6, 8]);
  assert.ok(Math.abs(Math.hypot(...long) - 4) < 1e-9);
  assert.deepEqual(clampLength([1.23, -2.34]), [1.2, -2.3]);
  assert.equal(cosine([0, 0], [1, 0]), 0, 'no NaN for the zero vector');
});

test('next-token-temperature: softmax with a temperature', () => {
  const p1 = softmaxT(LOGITS, 1);
  assert.deepEqual(p1.map(x => (x * 100).toFixed(1)), ['56.3', '20.7', '12.6', '7.6', '2.8']);
  const cold = softmaxT(LOGITS, 0.1);
  assert.ok(cold[0] > 0.9999, 'T = 0.1: 暑い is almost 100%');
  assert.equal(pct(cold[0]), '> 99.9%');
  assert.equal(pct(cold[4]), '< 0.1%');
  const hot = softmaxT(LOGITS, 3);
  assert.deepEqual(hot.map(x => (x * 100).toFixed(1)), ['31.2', '22.4', '18.9', '16.0', '11.5']);
  for (const t of [0.1, 0.5, 1, 2, 3]) {
    const p = softmaxT(LOGITS, t);
    assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-12);
    for (let i = 1; i < p.length; i++) assert.ok(p[i] < p[i - 1], 'the order never changes');
  }
  assert.ok(softmaxT([1000, 0], 0.1).every(Number.isFinite), 'no overflow');
  assert.deepEqual(softmaxT([], 1), []);
});

test('next-token-temperature: greedy and sampling', () => {
  assert.equal(argmax(softmaxT(LOGITS, 2)), 0);
  const p = [0.5, 0.3, 0.2];
  assert.equal(sampleIndex(p, 0), 0);
  assert.equal(sampleIndex(p, 0.49), 0);
  assert.equal(sampleIndex(p, 0.5), 1);
  assert.equal(sampleIndex(p, 0.85), 2);
  assert.equal(sampleIndex(p, 0.9999999), 2);
});

test('the words in English and Chinese: no Japanese, one per word or logit', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    assert.equal(TOKENS[lang].length, LOGITS.length);
    for (const text of [...TOKENS[lang], PROMPT[lang], ...WORDS.map(w => w.word[lang])]) assert.ok(text && !bad.test(text), `${lang}: ${text}`);
  }
  assert.deepEqual(TOKENS.ja, ['暑い', '寒い', '眠い', '楽しい', '静か']);
  assert.equal(PROMPT.ja, '今日はとても');
});
