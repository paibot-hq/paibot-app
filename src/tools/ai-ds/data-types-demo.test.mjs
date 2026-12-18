import assert from 'node:assert/strict';
import test from 'node:test';

// Text shown in English has no Japanese (kana or kanji); text shown in Chinese has no kana.
const JA_IN_EN = /[\u3040-\u30ff\u3400-\u9fff]/, KANA = /[\u3040-\u30ff]/;
const checkText = (text, where) => {
  assert.ok(text.en && !JA_IN_EN.test(text.en), `${where}: en "${text.en}"`);
  assert.ok(text.zh && !KANA.test(text.zh), `${where}: zh "${text.zh}"`);
};
import { KINDS, KIND_COUNT_LABEL, KIND_HINT, KIND_LABEL, OPEN_INITIAL, OPEN_PRESETS, SORT_CARDS, SORT_FIRST_ORDER, allCorrect, countCorrect, openDataMissing } from './lesson-demos/data/data-types-math.ts';

test('sort-cards: three structured, three unstructured, two semi-structured', () => {
  assert.equal(SORT_CARDS.length, 8);
  assert.deepEqual(SORT_CARDS.map(card => card.kind),
    ['structured', 'structured', 'structured', 'unstructured', 'unstructured', 'unstructured', 'semi', 'semi']);
  assert.deepEqual(countCorrect({}), { structured: 0, semi: 0, unstructured: 0 }, 'nothing sorted at first');
  const right = Object.fromEntries(SORT_CARDS.map(card => [card.id, card.kind]));
  assert.deepEqual(countCorrect(right), { structured: 3, semi: 2, unstructured: 3 });
  assert.ok(allCorrect(right));
  // A card in the wrong box is not counted.
  assert.deepEqual(countCorrect({ ...right, photo: 'structured' }), { structured: 3, semi: 2, unstructured: 2 });
  assert.equal(allCorrect({ ...right, photo: 'structured' }), false);
  // Shown in a fixed mixed order: every card once, never two of one box side by side.
  assert.deepEqual([...SORT_FIRST_ORDER].sort((x, y) => x - y), [...Array(8).keys()]);
  const kinds = SORT_FIRST_ORDER.map(i => SORT_CARDS[i].kind);
  assert.ok(kinds.every((k, i) => i === 0 || k !== kinds[i - 1]));
});

test('open-data-check: all three conditions are needed', () => {
  assert.deepEqual(openDataMissing(OPEN_INITIAL), ['営利目的の二次利用ができない', '機械判読に適さない']);
  const missing = OPEN_PRESETS.map(preset => openDataMissing(preset.state));
  assert.deepEqual(missing, [[], ['無償ではない'], ['機械判読に適さない'], ['営利目的の二次利用ができない']]);
});

test('open-data-check: the missing conditions in English and Chinese', () => {
  for (const lang of ['en', 'zh']) {
    const missing = OPEN_PRESETS.map(preset => openDataMissing(preset.state, lang));
    assert.deepEqual(missing.map(m => m.length), [0, 1, 1, 1], `${lang}: the same conditions are missing`);
    const all = openDataMissing({ reuse: 'nonprofit', format: 'pdf', fee: 'paid' }, lang);
    assert.equal(all.length, 3);
    for (const text of all) assert.ok(!(lang === 'en' ? JA_IN_EN : KANA).test(text), `${lang}: ${text}`);
  }
  assert.deepEqual(openDataMissing(OPEN_INITIAL, 'en'), ['No secondary use for commercial purposes', 'Not suitable for machine reading']);
});

test('sort-cards and open-data-check: every word shown is in English and Chinese too', () => {
  for (const kind of KINDS) for (const table of [KIND_LABEL, KIND_COUNT_LABEL, KIND_HINT]) checkText(table[kind], kind);
  for (const card of SORT_CARDS) { checkText(card.label, card.id); checkText(card.why, card.id); }
  for (const preset of OPEN_PRESETS) checkText(preset.label, preset.label.ja);
});
