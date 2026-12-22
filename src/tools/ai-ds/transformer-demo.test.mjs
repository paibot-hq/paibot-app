import assert from 'node:assert/strict';
import test from 'node:test';
import { SCORES, WORDS, bump, maskRow, masked, softmax, weights } from './lesson-demos/arch/transformer-math.ts';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test('causal-mask: every row sums to 1, masked cells weigh 0', () => {
  for (const on of [false, true]) {
    const w = weights(SCORES, on);
    for (const [i, row] of w.entries()) {
      assert.ok(near(row.reduce((a, b) => a + b), 1));
      row.forEach((v, j) => { if (masked(i, j, on)) assert.equal(v, 0); });
    }
  }
  const w = weights(SCORES, true);
  assert.deepEqual(w[0], [1, 0, 0, 0, 0], 'row 1 sees only itself');
  assert.equal(w[1].filter(v => v > 0).length, 2, 'the lesson\'s check: the 2nd word weighs 2 words');
  assert.deepEqual(w[2].map(v => v.toFixed(2)), ['0.09', '0.24', '0.67', '0.00', '0.00']);
  assert.deepEqual(maskRow(SCORES[2], 2, true), [0, 1, 2, -Infinity, -Infinity]);
});

test('causal-mask: no NaN, the score steps', () => {
  assert.deepEqual(softmax([-Infinity, -Infinity]), [0, 0]);
  assert.ok(softmax([1000, 999]).every(Number.isFinite));
  assert.equal(bump(3, 1), 3);
  assert.equal(bump(-3, -1), -3);
  assert.equal(bump(0, 1), 0.5);
});

test('causal-mask: the sentence in each language, one word a column', () => {
  assert.deepEqual(WORDS.ja, ['猫', 'が', '魚', 'を', '食べた']);
  for (const lang of ['ja', 'en', 'zh']) {
    assert.equal(WORDS[lang].length, SCORES.length);
    assert.equal(new Set(WORDS[lang]).size, 5, `${lang}: no word twice`);
  }
  assert.ok(WORDS.en.every(w => !/[\u3040-\u30ff\u3400-\u9fff]/.test(w)));
  assert.ok(WORDS.zh.every(w => !/[\u3040-\u30ff]/.test(w)));
});
