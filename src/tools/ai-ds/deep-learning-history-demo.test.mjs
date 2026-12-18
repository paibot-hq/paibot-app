import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EVENTS, SET_IDS, START_ORDER, barCells, changes, clampCol, grade, move, respond, rightOrder,
} from './lesson-demos/history/deep-learning-history-math.ts';

test('s-c-cells: the S layer finds the bar, only in its own map', () => {
  const v = respond('vertical', 4);
  assert.deepEqual(v.s.vertical, [1, 4]);
  assert.equal(v.s.horizontal, null);
  assert.deepEqual(v.c.vertical, [0, 1]);
  const h = respond('horizontal', 4);
  assert.deepEqual(h.s.horizontal, [1, 4]);
  assert.equal(h.s.vertical, null);
  assert.deepEqual(barCells('horizontal', 0), [[1, 0], [1, 1], [1, 2]], 'a horizontal bar stays on the grid');
  assert.equal(clampCol('horizontal', 11), 10);
  assert.equal(clampCol('vertical', 11), 11);
});

test('s-c-cells: the C layer changes only across a block\'s edge', () => {
  for (const pattern of ['vertical', 'horizontal']) {
    const [lo, hi] = pattern === 'vertical' ? [0, 11] : [1, 10];
    for (let c = lo; c < hi; c++) {
      const d = changes(respond(pattern, c), respond(pattern, c + 1));
      assert.equal(d.s, true, `${pattern} ${c}→${c + 1}: S moves`);
      assert.equal(d.c, [2, 5, 8].includes(c), `${pattern} ${c}→${c + 1}: C changes only at 2→3, 5→6, 8→9`);
    }
  }
});

test('timeline-sort: years, sets and grading', () => {
  assert.deepEqual(rightOrder(SET_IDS.all).map(id => EVENTS.find(e => e.id === id).year), [1980, 1998, 2006, 2012, 2015, 2016, 2017, 2018, 2020, 2022]);
  assert.equal(new Set(EVENTS.map(e => e.year)).size, EVENTS.length, 'no two events in one year');
  for (const key of ['image', 'language', 'all']) {
    assert.deepEqual([...START_ORDER[key]].sort(), [...SET_IDS[key]].sort(), `${key}: the start holds the set's cards`);
    assert.ok(grade(START_ORDER[key]).every(ok => !ok), `${key}: no card starts in its place`);
    assert.ok(grade(rightOrder(SET_IDS[key])).every(Boolean));
  }
  assert.deepEqual(move(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(move(['a', 'b', 'c'], 2, 5), ['a', 'b', 'c'], 'out of range: unchanged');
});

test('timeline-sort: en and zh text', () => {
  const JA = /[\u3040-\u30ff]/, CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const e of EVENTS) for (const key of ['label', 'novelty']) {
    assert.match(e[key].ja, /[\u3040-\u30ff\u3400-\u9fff]/, `${e.id} ${key} ja`);
    assert.doesNotMatch(e[key].en, CJK, `${e.id} ${key} en`);
    assert.doesNotMatch(e[key].zh, JA, `${e.id} ${key} zh`);
  }
  // the numbers in the novelty texts are kept (1750 億 = 175 billion)
  assert.ok(EVENTS.find(e => e.id === 'gpt3').novelty.en.includes('175 billion'));
  assert.ok(EVENTS.find(e => e.id === 'resnet').novelty.en.includes('100 layers'));
  assert.ok(EVENTS.find(e => e.id === 'resnet').novelty.zh.includes('100 层'));
});
