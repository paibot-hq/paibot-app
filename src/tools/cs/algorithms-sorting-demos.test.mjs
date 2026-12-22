import assert from 'node:assert/strict';
import test from 'node:test';
import { HANDS, METHODS, cardName, cardRun, isStable, numbers, race, sortCounting } from './lesson-demos/algorithms/sorting-math.ts';

const names = cards => cards.map(cardName).join(' ');

test('sorting: the seven cards end up in order, no card lost on the way', () => {
  for (const [hand, cards] of Object.entries(HANDS)) for (const method of ['selection', 'insertion', 'bubble']) {
    const states = cardRun(method, cards), last = states.at(-1), all = names([...cards].sort((a, b) => cardName(a) < cardName(b) ? -1 : 1));
    for (const s of states) {
      const there = [...s.cards.filter(Boolean), ...(s.held ? [s.held] : [])];
      assert.equal(names(there.sort((a, b) => cardName(a) < cardName(b) ? -1 : 1)), all);
      assert.equal(s.cards.filter(card => card === null).length, s.held ? 1 : 0);
      assert.ok(s.say.length > 0);
      for (const k of s.done) assert.equal(s.cards[k].value, last.cards[k].value, 'a card marked as in place stays there');
    }
    assert.ok(last.end && states.slice(0, -1).every(s => !s.end));
    assert.deepEqual(last.cards.map(card => card.value), [1, 2, 3, 5, 5, 7, 8], `${hand} ${method}`);
  }
});

test('sorting: what the lesson says of the cards', () => {
  const end = (method, hand) => cardRun(method, HANDS[hand]).at(-1);
  for (const hand of Object.keys(HANDS)) {
    assert.ok(isStable(end('insertion', hand).cards) && isStable(end('bubble', hand).cards));
    assert.equal(end('selection', hand).compared, 21);
    assert.equal(end('bubble', hand).compared, 21);
  }
  assert.ok(!isStable(end('selection', 'mixed').cards), 'selection sort puts 5b before 5a');
  assert.ok(end('insertion', 'nearly').compared < end('insertion', 'mixed').compared, 'only insertion sort gains from cards nearly in order');
  assert.equal(end('insertion', 'reversed').compared, 21);
});

test('sorting: the six sorts sort, and their comparisons are those of the lesson', () => {
  const seen = new Set(numbers(1024, 'mixed'));
  assert.equal(seen.size, 1024);
  for (const n of [1, 2, 3, 16, 100, 1024]) for (const order of ['mixed', 'sorted', 'reversed']) {
    const input = numbers(n, order), sorted = [...input].sort((a, b) => a - b), all = n * (n - 1) / 2;
    const count = (method, pivot) => {
      const run = sortCounting(method, input, pivot);
      assert.deepEqual(run.sorted, sorted, `${method} ${n} ${order}`);
      return run.compared;
    };
    assert.equal(count('selection'), all);
    assert.equal(count('bubble'), all);
    if (order === 'sorted') assert.equal(count('insertion'), n - 1);
    if (order === 'reversed') assert.equal(count('insertion'), all);
    if (order !== 'mixed') assert.equal(count('quick', 'first'), all, 'the first card as the pivot, on cards in order');
    if (n >= 100) assert.ok(count('quick', 'middle') < 2 * n * Math.log2(n));
    assert.ok(count('merge') <= n * Math.ceil(Math.log2(n)));
    assert.ok(count('heap') <= 2 * n * Math.ceil(Math.log2(n)) + 2 * n);
  }
  assert.deepEqual(race(16, 'mixed', 'first').map(row => row.id), METHODS.map(method => method.id));
});

test('sorting: the comparisons with the leftmost card as the pivot that the lesson counts', () => {
  const count = xs => sortCounting('quick', xs, 'first').compared;
  assert.equal(count([6, 9, 2, 8, 4, 7]), 8, 'the third worked example');
  assert.equal(count([8, 9, 7]), 2);
  for (const xs of [[1, 2, 3], [1, 3, 2], [3, 1, 2], [3, 2, 1]]) assert.equal(count(xs), 3);
  for (const xs of [[2, 1, 3], [2, 3, 1]]) assert.equal(count(xs), 2);
});
