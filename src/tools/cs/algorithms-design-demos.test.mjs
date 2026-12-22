import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COINS, attacks, coinTable, coinsOf, greedyCoins, queenBoards, queenRun } from './lesson-demos/algorithms/design-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/design.json', import.meta.url), 'utf8'));
const sum = xs => xs.reduce((a, b) => a + b, 0);

test('design: the table finds the fewest coins, and the largest coin first can lose', () => {
  for (const { id, coins } of COINS) {
    const table = coinTable(coins, 20);
    // The fewest, by brute force: how far each number of coins reaches.
    const fewest = Array(21).fill(Infinity);
    let reach = new Set([0]);
    for (let k = 0; k <= 20; k++) {
      for (const a of reach) if (a <= 20) fewest[a] = Math.min(fewest[a], k);
      reach = new Set([...reach].flatMap(a => coins.map(c => a + c)).filter(a => a <= 20));
    }
    for (let a = 0; a <= 20; a++) {
      assert.equal(table[a].fewest, fewest[a]);
      assert.equal(sum(coinsOf(table, a)), a);
      assert.equal(coinsOf(table, a).length, fewest[a]);
      assert.equal(sum(greedyCoins(coins, a)), a);
      if (id === 'japan') assert.equal(greedyCoins(coins, a).length, fewest[a]);
    }
  }
  assert.deepEqual(greedyCoins([1, 7, 10], 14), [10, 1, 1, 1, 1]);
  assert.deepEqual(coinsOf(coinTable([1, 7, 10], 14), 14), [7, 7]);
});

test('design: the queens never take each other, and the counts of the lesson', () => {
  for (const n of [4, 5, 6]) {
    const states = queenRun(n), { placed, event } = states.at(-1);
    assert.equal(event, 'done');
    assert.equal(placed.length, n);
    for (const s of states) if (s.event !== 'clash') s.placed.forEach((c, i) => s.placed.slice(0, i).forEach((d, k) => assert.ok(!attacks(k + 1, d, i + 1, c))));
    for (const s of states) if (s.event === 'clash') assert.ok(attacks(s.with, s.placed[s.with - 1], s.row, s.column));
  }
  const four = queenRun(4).at(-1), eight = queenBoards(8), text = lesson.steps[5].paragraphs[2];
  assert.deepEqual(four.placed, [2, 4, 1, 3]);
  assert.equal(queenRun(4).filter(s => s.event === 'back').length, 4);
  assert.match(text, new RegExp(`全部で${4 ** 4}通り`));
  assert.match(text, new RegExp(`${four.tried}回試しただけ`));
  assert.equal(8 ** 8, 16_777_216);
  assert.match(text, new RegExp(`${eight.solutions}通りの答え.*${eight.boards.toLocaleString('ja-JP')}個`));
});
