import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MATCHES, TWISTERS, countUnits, matchRun, mergePair, pairsOf, shiftFor, shiftTable, topOf } from './lesson-demos/algorithms/strings-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/strings.json', import.meta.url), 'utf8'));

test('strings: both ways of matching find the first place, whatever the text', () => {
  const words = ['A', 'B'].flatMap(a => ['A', 'B', 'C'].flatMap(b => ['', 'A', 'B', 'AB'].map(c => a + b + c)));
  let seed = 7;
  const letter = () => 'ABC'[(seed = (seed * 1103515245 + 12345) % 2147483648) % 3];
  for (let k = 0; k < 60; k++) {
    const text = Array.from({ length: 4 + k % 11 }, letter).join('');
    for (const word of words) for (const method of ['naive', 'bm']) {
      const states = matchRun(text, word, method), last = states.at(-1), at = text.indexOf(word);
      assert.equal(last.result, at < 0 ? 'missing' : 'found', `${word} in ${text} (${method})`);
      if (at >= 0) assert.equal(last.start, at + 1);
      assert.ok(states.slice(0, -1).every(s => s.result === 'going'));
      assert.equal(last.compared, states.length - 1, 'one comparison a state');
    }
  }
});

test('strings: the counts and the table of the lesson', () => {
  const runs = Object.fromEntries(MATCHES.map(({ id, text, pattern }) => [id, ['naive', 'bm'].map(method => matchRun(text, pattern, method).at(-1))]));
  assert.deepEqual(runs.near.map(s => s.compared), [36, 9], 'AAAB: nine places of four letters from the left');
  assert.deepEqual(runs.far.map(s => s.compared), [9, 36], 'BAAA: the other way round');
  assert.ok(runs.news[1].compared < runs.news[0].compared && runs.learn[1].compared < runs.learn[0].compared);
  assert.equal(matchRun(MATCHES[1].text, 'がくしゅう', 'bm')[1].move, 5, 'い is not in the word: the whole word');
  const [head, moves] = lesson.steps[3].blocks[0].table;
  assert.deepEqual(shiftTable('しんぶん'), [1, 2, 3].map(k => ({ letter: head[k], move: Number(moves[k]) })));
  assert.equal(shiftFor([...'しんぶん'], 'か'), Number(moves[4]));
});

test('strings: counting, and the pairs put together', () => {
  for (const { text } of TWISTERS) {
    const counts = countUnits([...text]);
    assert.equal(counts.reduce((sum, count) => sum + count.times, 0), [...text].length);
    for (const { key, times } of counts) assert.equal(times, text.split(key).length - 1);
  }
  let tokens = [...TWISTERS[0].text];
  assert.equal(tokens.length, 17);
  const made = [];
  for (let k = 0; k < 3; k++) {
    const top = topOf(countUnits(pairsOf(tokens)));
    made.push([top.key.replace('|', ''), top.times]);
    tokens = mergePair(tokens, top.key);
    assert.equal(tokens.join(''), TWISTERS[0].text);
  }
  assert.deepEqual(made, [['まき', 3], ['まきが', 3], ['まきがみ', 3]]);
  assert.equal(tokens.length, 8);
  assert.equal(topOf(countUnits(pairsOf(tokens))).times, 1);
});
