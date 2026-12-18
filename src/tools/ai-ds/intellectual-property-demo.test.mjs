import assert from 'node:assert/strict';
import test from 'node:test';
import { LEARNING_START, OUTPUT_START, learningVerdicts, outputVerdict } from './lesson-demos/ethics/intellectual-property-math.ts';

test('stage-check: learning', () => {
  assert.deepEqual(learningVerdicts(LEARNING_START).map(v => v.text), ['原則として許諾不要（第30条の4）']);
  assert.deepEqual(learningVerdicts({ ...LEARNING_START, mimic: true }).map(v => v.rule), ['mixed']);
  assert.deepEqual(learningVerdicts({ ...LEARNING_START, database: true }).map(v => v.rule), ['harm']);
  assert.deepEqual(learningVerdicts({ analysis: true, mimic: true, database: true }).map(v => v.rule), ['mixed', 'harm']);
  const off = learningVerdicts({ analysis: false, mimic: true, database: true });
  assert.equal(off.length, 1);
  assert.match(off[0].text, /第47条の5/);
});

test('stage-check: all 18 choices of the selling stage', () => {
  assert.equal(outputVerdict(OUTPUT_START).rule, 'd', 'the start: like in expression, unknown to the user, in the data');
  const seen = {};
  for (const similarity of ['expression', 'style', 'none']) for (const knew of [true, false]) for (const inData of ['yes', 'no', 'unknown']) {
    const v = outputVerdict({ similarity, knew, inData });
    seen[v.rule] = (seen[v.rule] ?? 0) + 1;
    if (similarity === 'none') assert.equal(v.rule, 'a');
    else if (similarity === 'style') assert.equal(v.rule, 'b');
    else if (knew) assert.equal(v.rule, 'c');
    else assert.equal(v.rule, { yes: 'd', no: 'e', unknown: 'f' }[inData]);
  }
  assert.deepEqual(seen, { a: 6, b: 6, c: 3, d: 1, e: 1, f: 1 });
});

test('stage-check: the lesson\'s word, クリエイター', () => {
  const v = learningVerdicts({ analysis: true, mimic: true, database: false });
  assert.match(v[0].ground, /特定のクリエイターの作品だけで追加学習/);
  assert.doesNotMatch(v[0].ground, /作家/);
  // with the first box off, the other two change nothing
  const off = learningVerdicts({ analysis: false, mimic: false, database: false });
  for (const mimic of [false, true]) for (const database of [false, true]) assert.deepEqual(learningVerdicts({ analysis: false, mimic, database }), off);
});

// English and Chinese: no Japanese left, the same rules, the article numbers kept.
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('stage-check in English and Chinese', () => {
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const all = [];
    for (const analysis of [true, false]) for (const mimic of [true, false]) for (const database of [true, false]) {
      const c = { analysis, mimic, database };
      assert.deepEqual(learningVerdicts(c, lang).map(v => [v.rule, v.tone]), learningVerdicts(c).map(v => [v.rule, v.tone]));
      all.push(...learningVerdicts(c, lang));
    }
    for (const similarity of ['expression', 'style', 'none']) for (const knew of [true, false]) for (const inData of ['yes', 'no', 'unknown']) {
      const c = { similarity, knew, inData };
      assert.equal(outputVerdict(c, lang).rule, outputVerdict(c).rule);
      all.push(outputVerdict(c, lang));
    }
    for (const v of all) for (const text of [v.text, v.ground]) { assert.ok(text); assert.doesNotMatch(text, bad, `${lang}: ${text}`); }
    assert.match(learningVerdicts(LEARNING_START, lang)[0].text, /30/);
    assert.match(learningVerdicts({ analysis: false, mimic: false, database: false }, lang)[0].text, /47/);
  }
});
