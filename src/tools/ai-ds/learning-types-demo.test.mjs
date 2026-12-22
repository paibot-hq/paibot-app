import assert from 'node:assert/strict';
import test from 'node:test';
import { BOXES, CARDS, allCorrect, cardOrder, correctCount, hintFor, initialPlacement, isCorrect, place } from './lesson-demos/ml/learning-types-math.ts';

test('sort-cards: eight cards, two for each of the four boxes, in the spec\'s order', () => {
  assert.equal(CARDS.length, 8);
  assert.deepEqual(CARDS.map(c => c.kind), ['supervised', 'supervised', 'unsupervised', 'unsupervised', 'semi', 'semi', 'reinforcement', 'reinforcement']);
  for (const box of BOXES) assert.equal(CARDS.filter(c => c.kind === box.kind).length, 2);
  assert.ok(CARDS[0].text.ja.includes('家賃') && CARDS[6].text.ja.includes('囲碁'));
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
    for (const box of BOXES) assert.ok(!hint.includes(box.label.ja), `${hint} names ${box.label.ja}`);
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

const JA_RE = /[\u3040-\u30ff\u3400-\u9fff]/;
const KANA_RE = /[\u3040-\u30ff]/;

test('sort-cards: English and Chinese cards, boxes and hints (no Japanese; the hint still names no box)', () => {
  for (const box of BOXES) {
    assert.ok(!JA_RE.test(box.label.en), box.label.en);
    assert.ok(!KANA_RE.test(box.label.zh), box.label.zh);
  }
  for (const card of CARDS) {
    assert.ok(!JA_RE.test(card.text.en), card.text.en);
    assert.ok(!KANA_RE.test(card.text.zh), card.text.zh);
  }
  assert.ok(CARDS[4].text.en.includes('300') && CARDS[4].text.zh.includes('300'), 'the numbers are kept');
  for (let i = 0; i < CARDS.length; i++) {
    const en = hintFor(i, 'en'), zh = hintFor(i, 'zh');
    assert.ok(!JA_RE.test(en) && en.endsWith('?'), en);
    assert.ok(!KANA_RE.test(zh) && zh.endsWith('？'), zh);
    for (const box of BOXES) {
      assert.ok(!en.toLowerCase().includes(box.label.en.toLowerCase()), `${en} names ${box.label.en}`);
      assert.ok(!zh.includes(box.label.zh), `${zh} names ${box.label.zh}`);
    }
  }
  assert.equal(hintFor(0), hintFor(0, 'ja'), 'Japanese by default');
});
