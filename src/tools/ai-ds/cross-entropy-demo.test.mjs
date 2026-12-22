import assert from 'node:assert/strict';
import test from 'node:test';
import { LADDER, SCENES, ce, ent, js, kl, natText, qText, setOne, termsText } from './lesson-demos/info/cross-entropy-math.ts';

const near = (a, b, tol = 0.005) => Math.abs(a - b) < tol;

test('forecast-bars: the numbers the lesson quotes', () => {
  const { p, A } = SCENES.weather;
  assert.ok(near(ce(p, A), 1.59), 'H(p, q_A) ≈ 1.59');
  assert.ok(near(ent(p), 1.03), 'H(p) ≈ 1.03');
  assert.ok(near(kl(p, A), 0.56) && near(kl(A, p), 0.38), 'KL(p‖q_A) ≈ 0.56, KL(q_A‖p) ≈ 0.38');
  assert.ok(near(ce(p, A) - ent(p), kl(p, A), 1e-12), 'H(p,q) = H(p) + KL');
  assert.equal(kl(p, p), 0);
  assert.ok(near(ce(p, p), ent(p), 1e-12));
});

test('forecast-bars: zeros and infinities', () => {
  const { p } = SCENES.weather;
  assert.equal(ce(p, [0.5, 0.5, 0]), Infinity, 'q = 0 where p > 0');
  assert.equal(kl(p, [0.5, 0.5, 0]), Infinity);
  assert.ok(Number.isFinite(kl([0.5, 0.5, 0], p)), 'p = 0 terms vanish');
  const word = SCENES.word.p;
  assert.equal(ent(word), 0, 'one-hot: H(p) = 0');
  assert.ok(near(ce(word, SCENES.word.A), -Math.log(0.02), 1e-12), 'one-hot: only −ln q(correct) is left');
  assert.equal(kl([0.9, 0.02, 0.08], word), Infinity, 'KL(q‖p) when q puts mass where p = 0');
  for (const q of [[1, 0, 0], [0, 0, 1], [0.5, 0.3, 0.2]]) {
    const j = js(SCENES.weather.p, q);
    assert.ok(Number.isFinite(j) && j >= 0 && j <= Math.LN2 + 1e-12, 'JS is finite and ≤ ln 2');
  }
  assert.ok(near(js([1, 0, 0], [0, 0, 1]), Math.LN2, 1e-12), 'disjoint supports: JS = ln 2');
});

test('forecast-bars: one bar moved, the rest keep their ratio and the sum stays 1', () => {
  const q = setOne([0.9, 0.08, 0.02], 0, 0.5);
  assert.ok(near(q[0], 0.5, 1e-12) && near(q[1] / q[2], 4, 1e-9) && near(q.reduce((a, b) => a + b), 1, 1e-12));
  const all = setOne([1, 0, 0], 0, 0.4);
  assert.deepEqual(all.map(x => Math.round(x * 1e9) / 1e9), [0.4, 0.3, 0.3], 'the others were 0: shared equally');
  assert.deepEqual(setOne([0.2, 0.3, 0.5], 1, 7), [0, 1, 0], 'clamped to 1');
  assert.ok(setOne([0.2, 0.3, 0.5], 1, NaN).every(Number.isFinite), 'no NaN');
});

test('forecast-bars: how q and the sums read', () => {
  assert.equal(qText(0.4), '0.40');
  assert.equal(qText(0.005), '0.005');
  assert.equal(qText(0.995), '0.995');
  assert.equal(qText(0.0004), '0.0004');
  assert.equal(qText(1e-7), '0.000001 未満');
  assert.equal(qText(0), '0.00');
  assert.equal(termsText(SCENES.weather.p, [0.4, 0.3, 0.3]), '= 0.5×(−ln 0.40) + 0.3×(−ln 0.30) + 0.2×(−ln 0.30)');
  assert.equal(termsText(SCENES.word.p, SCENES.word.A), '= 1.0×(−ln 0.02)　（p = 0 の項は 0）');
  assert.equal(natText(Infinity), '∞');
  assert.equal(natText(-0.0001), '0.00');
});

test('halving-ladder: ln 2 more each row', () => {
  const L = LADDER.map(([, q]) => -Math.log(q));
  assert.deepEqual(L.map(x => x.toFixed(2)), ['0.00', '0.69', '1.39', '2.08', '2.77']);
});

test('the text helpers and scenes in English and Chinese: no Japanese, the same numbers', () => {
  const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/, KANA = /[\u3040-\u30ff]/;
  assert.equal(qText(1e-7, 'ja'), '0.000001 未満');
  assert.equal(termsText(SCENES.word.p, SCENES.word.A, 'ja'), termsText(SCENES.word.p, SCENES.word.A));
  for (const lang of ['en', 'zh']) {
    const no = lang === 'en' ? JAPANESE : KANA;
    assert.ok(!no.test(qText(1e-7, lang)) && qText(1e-7, lang).includes('0.000001'));
    assert.equal(qText(0.005, lang), '0.005');
    assert.equal(termsText(SCENES.weather.p, [0.4, 0.3, 0.3], lang), '= 0.5×(−ln 0.40) + 0.3×(−ln 0.30) + 0.2×(−ln 0.30)');
    const word = termsText(SCENES.word.p, SCENES.word.A, lang);
    assert.ok(word.startsWith('= 1.0×(−ln 0.02)') && /p = 0/.test(word) && !no.test(word), word);
    for (const s of Object.values(SCENES)) {
      for (const text of [s.name[lang], ...s.labels[lang], s.note[lang]]) assert.ok(!no.test(text), text);
      assert.equal(s.labels[lang].length, 3);
    }
  }
});
