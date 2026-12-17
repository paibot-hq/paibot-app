import assert from 'node:assert/strict';
import test from 'node:test';
import { BOXES, CARDS, allCorrect, cardOrder, correctCount, hintFor, initialPlacement, isCorrect, place } from './lesson-demos/ml/learning-types-math.ts';

test('sort-cards: eight cards, two for each of the four boxes, in the spec\'s order', () => {
  assert.equal(CARDS.length, 8);
  assert.deepEqual(CARDS.map(c => c.kind), ['supervised', 'supervised', 'unsupervised', 'unsupervised', 'semi', 'semi', 'reinforcement', 'reinforcement']);
  for (const box of BOXES) assert.equal(CARDS.filter(c => c.kind === box.kind).length, 2);
  assert.ok(CARDS[0].text.includes('家賃') && CARDS[6].text.includes('囲碁'));
});

test('sort-cards: placing, moving, and all correct', () => {
  let p = initialPlacement();
  assert.ok(p.every(x => x === null));
  assert.equal(correctCount(p), 0);
  p = place(p, 0, 'unsupervised');
  assert.equal(isCorrect(0, 'unsupervised'), false);
  assert.equal(correctCount(p), 0);
  p = place(p, 0, 'supervised');
  assert.equal(correctCount(p), 1, 'a card moved to another box');
  assert.equal(place(p, 99, 'semi'), p, 'no such card: unchanged');
  for (let i = 0; i < CARDS.length; i++) p = place(p, i, CARDS[i].kind);
  assert.ok(allCorrect(p));
});

test('sort-cards: a hint never names the right box', () => {
  for (let i = 0; i < CARDS.length; i++) {
    const hint = hintFor(i);
    assert.ok(hint.endsWith('？'));
    for (const box of BOXES) assert.ok(!hint.includes(box.label), `${hint} names ${box.label}`);
  }
});

test('sort-cards: the cards are shown in a fixed shuffle, never two of a kind side by side', () => {
  assert.deepEqual(cardOrder(0), [4, 0, 7, 3, 6, 1, 2, 5], 'the same order on the server and in the browser');
  assert.deepEqual(cardOrder(0), cardOrder(0));
  for (let round = 0; round < 20; round++) {
    const order = cardOrder(round);
    assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
    for (let k = 1; k < order.length; k++) assert.notEqual(CARDS[order[k]].kind, CARDS[order[k - 1]].kind);
  }
  assert.notDeepEqual(cardOrder(1), cardOrder(0), '"やり直す" deals another order');
});
