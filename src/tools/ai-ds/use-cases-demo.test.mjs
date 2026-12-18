import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MODELS, MODEL_CARDS, MODEL_TEXT, SHARING_AS_PLATFORM, TYPE_CARDS, TYPE_FIRST_ORDER, USE_TYPES, USE_TYPE_TEXT, modelNote, typeScores,
} from './lesson-demos/business/use-cases-math.ts';

test('type-sort: twelve cards, two of each type', () => {
  assert.equal(TYPE_CARDS.length, 12);
  for (const type of USE_TYPES) assert.equal(TYPE_CARDS.filter(c => c.answer === type).length, 2, type);
  assert.deepEqual([...TYPE_FIRST_ORDER].sort((x, y) => x - y), [...Array(12).keys()]);
  assert.equal(TYPE_CARDS[10].output.ja, '出力は作業そのもの（転記）');
  const all = Object.fromEntries(TYPE_CARDS.map((c, i) => [i, c.answer]));
  assert.ok(typeScores(all).every(row => row.right === 2 && row.total === 2));
  assert.equal(typeScores({ 0: '検知' })[0].right, 0);
});

test('model-sort: six cards, one of each model, and the note for sharing', () => {
  assert.deepEqual([...MODEL_CARDS.map(c => c.answer)].sort(), [...MODELS].sort());
  const sharing = MODEL_CARDS.find(c => c.answer === 'シェアリング');
  assert.equal(modelNote(sharing, 'プラットフォーム'), SHARING_AS_PLATFORM);
  assert.equal(modelNote(sharing, 'シェアリング'), null);
  assert.equal(modelNote(MODEL_CARDS[2], 'シェアリング'), null);
});

test('use-cases: the English and Chinese texts', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const sharing = MODEL_CARDS.find(c => c.answer === 'シェアリング');
  assert.equal(modelNote(sharing, 'プラットフォーム', 'ja'), SHARING_AS_PLATFORM);
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    const note = modelNote(sharing, 'プラットフォーム', lang);
    assert.ok(note && !bad.test(note), `${lang}: ${note}`);
    assert.equal(modelNote(sharing, 'シェアリング', lang), null);
    for (const card of [...TYPE_CARDS, ...MODEL_CARDS]) for (const text of [card.text[lang], card.output?.[lang] ?? card.data[lang]]) assert.ok(text && !bad.test(text), `${lang}: ${text}`);
    for (const type of USE_TYPES) assert.ok(!bad.test(USE_TYPE_TEXT[type][lang]), USE_TYPE_TEXT[type][lang]);
    for (const model of MODELS) assert.ok(!bad.test(MODEL_TEXT[model][lang]), MODEL_TEXT[model][lang]);
  }
  for (const type of USE_TYPES) assert.equal(USE_TYPE_TEXT[type].ja, type);
  for (const model of MODELS) assert.equal(MODEL_TEXT[model].ja, model);
});
