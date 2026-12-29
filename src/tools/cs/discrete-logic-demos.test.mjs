import assert from 'node:assert/strict';
import test from 'node:test';
import { GRAY, LAYOUTS, PHOTOS, SPLIT, WHOLE, bitAt, lettersOf, simplest } from './lesson-demos/discrete/logic-math.ts';

test('logic: negating the whole is negating each part, with "or" and "and" exchanged', () => {
  const kept = condition => PHOTOS.filter(condition.keeps).map(photo => photo.name);
  assert.deepEqual(kept(WHOLE[0]), ['どちらもいない']);
  assert.deepEqual(kept(WHOLE[0]), kept(SPLIT[1]));
  assert.deepEqual(kept(WHOLE[1]), kept(SPLIT[0]));
  assert.deepEqual(kept(SPLIT[0]), ['犬だけ', '猫だけ', 'どちらもいない'], 'the wrong choice lets in photos with only a dog or a cat');
});

const write = groups => groups.map(({ literals }) => literals.map((literal, i) => literal === null ? '' : (literal ? '' : '!') + 'ABCD'[i]).join('')).sort();
const on = (...cells) => Array.from({ length: 16 }, (_, cell) => cells.includes(cell));

test('logic: neighbours on the map differ in one letter, also over the edges', () => {
  GRAY.forEach((value, i) => {
    const change = value ^ GRAY[(i + 1) % 4];
    assert.ok(change === 1 || change === 2);
  });
  assert.deepEqual([bitAt(0b1000, 0), bitAt(0b1000, 3)], [1, 0]);
});

test('logic: the shortest sums of products', () => {
  assert.deepEqual(write(simplest(LAYOUTS[0].ones)), ['B!C', 'BD']);
  assert.deepEqual(write(simplest(LAYOUTS[1].ones)), ['!B!D']);
  assert.equal(lettersOf(simplest(LAYOUTS[2].ones)), 32, 'nothing joins on a chequerboard');
  assert.deepEqual(simplest(LAYOUTS[3].ones), []);
  assert.deepEqual(write(simplest(on(0, 2, 8, 10, 12, 13, 14, 15))), ['!B!D', 'AB'], 'the last problem');
  assert.equal(lettersOf(simplest(Array(16).fill(true))), 0);
  // Any map: the groups cover the ones and only them. Every 97th of the 65536, and never slow.
  for (let map = 0; map < 65536; map += 97) {
    const ones = Array.from({ length: 16 }, (_, cell) => (map >> cell) % 2 === 1);
    const covered = new Set(simplest(ones).flatMap(group => group.cells));
    assert.deepEqual(ones, ones.map((_, cell) => covered.has(cell)));
  }
});
