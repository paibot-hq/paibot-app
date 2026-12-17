import assert from 'node:assert/strict';
import test from 'node:test';
import { seededOrder } from './lesson-demos/ethics/privacy-law-math.ts';
import { LEVEL_CARDS, LEVEL_SEED, SPAM_ONLY, firstMismatch, levelOf, rightLevel } from './lesson-demos/history/what-is-ai-math.ts';

test('level-sorter: each card\'s level', () => {
  assert.deepEqual(LEVEL_CARDS.map(rightLevel), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(SPAM_ONLY.map(id => rightLevel(LEVEL_CARDS.find(c => c.id === id))), [2, 3, 4]);
  assert.equal(levelOf({ learns: false, rules: true }), 2);
  assert.equal(levelOf({ learns: true, features: false }), 3);
});

test('level-sorter: the first question answered wrongly', () => {
  const washer = LEVEL_CARDS.find(c => c.id === 'washer');
  assert.equal(firstMismatch(washer, { learns: false, rules: false }), null);
  assert.match(firstMismatch(washer, { learns: true, features: true }), /^Q1 が違います。このカードはデータから学びません/);
  assert.match(firstMismatch(washer, { learns: false, rules: true }), /^Q2 が違います/);
  const rent = LEVEL_CARDS.find(c => c.id === 'rent');
  assert.match(firstMismatch(rent, { learns: true, features: true }), /^Q3 が違います。このカードの特徴量は人が選んでいます/);
  assert.match(firstMismatch(rent, { learns: false, rules: true }), /^Q1 が違います。このカードはデータから学びます/);
  for (const c of LEVEL_CARDS) {
    assert.equal(firstMismatch(c, c.truth), null);
    assert.match(c.reason, new RegExp(`レベル${rightLevel(c)}です。$`));
  }
});
const runs = list => list.slice(1).filter((x, i) => x === list[i]).length;

test('level-sorter: the first deal does not give the levels away', () => {
  const order = seededOrder(LEVEL_CARDS, LEVEL_SEED);
  assert.deepEqual(order.map(c => c.id).sort(), LEVEL_CARDS.map(c => c.id).sort());
  assert.equal(runs(order.map(rightLevel)), 0, 'no level twice in a row');
  assert.notDeepEqual(order.filter(c => SPAM_ONLY.includes(c.id)).map(rightLevel), [2, 3, 4], 'the spam cards not in level order');
  assert.deepEqual(seededOrder(LEVEL_CARDS, LEVEL_SEED).map(c => c.id), order.map(c => c.id), 'the same order every time (server and browser)');
});
