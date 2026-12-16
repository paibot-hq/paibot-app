import assert from 'node:assert/strict';
import test from 'node:test';
import { OPEN_INITIAL, OPEN_PRESETS, SORT_CARDS, SORT_FIRST_ORDER, allCorrect, countCorrect, openDataMissing } from './lesson-demos/data/data-types-math.ts';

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
