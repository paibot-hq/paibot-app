import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COUNT, LESSON_EDGES, bytesText, has, listOf, matrixOf, memory, peopleText, percentText, toggle } from './lesson-demos/data-structures/graph-representation-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/data-structures/graph-representation.json', import.meta.url), 'utf8'));
const flat = xs => xs.flat();

test('graph-representation: the matrix of the demo is the one of step 2, and the lists those of step 3', () => {
  const table = lesson.steps[1].blocks[0].table.slice(1).map(row => row.slice(1).map(Number));
  assert.deepEqual(matrixOf(LESSON_EDGES, false), table);
  const lists = listOf(LESSON_EDGES, false);
  assert.deepEqual(lists, [[2, 3], [1, 3], [1, 2, 4], [3, 5], [4]]);
  assert.equal(flat(lists).length, 10);
  for (const [k, list] of lists.slice(0, 3).entries()) assert.ok(lesson.steps[2].paragraphs[0].includes(`${k + 1}番は「${list.join('、')}」`));
});

test('graph-representation: an edge changes two cells undirected, one directed, and toggling twice changes nothing', () => {
  for (const directed of [false, true]) {
    for (let a = 1; a <= COUNT; a++) for (let b = 1; b <= COUNT; b++) {
      if (a === b) continue;
      const once = toggle(LESSON_EDGES, a, b, directed), [before, after] = [matrixOf(LESSON_EDGES, directed), matrixOf(once, directed)];
      assert.notEqual(has(once, a, b, directed), has(LESSON_EDGES, a, b, directed));
      assert.equal(flat(before).filter((x, k) => x !== flat(after)[k]).length, directed ? 1 : 2);
      assert.deepEqual(matrixOf(toggle(once, a, b, directed), directed), before);
      assert.equal(flat(after).filter(Boolean).length, flat(listOf(once, directed)).length);
      if (!directed) assert.deepEqual(after, after.map((row, i) => row.map((_, j) => after[j][i])), 'symmetric');
    }
  }
});

test('graph-representation: the sizes the lesson says', () => {
  const m = memory(1e8, 200);
  assert.equal(bytesText(m.list), '80.4 GB');
  assert.equal(bytesText(m.matrix), '10 PB');
  assert.equal(Math.round(m.matrix / m.list / 1e4), 12); // 約12万倍
  for (const n of [100, 1000, 1e4]) {
    assert.equal(memory(10 * n, 5).matrix, 100 * memory(n, 5).matrix);
    assert.equal(memory(10 * n, 5).list, 10 * memory(n, 5).list);
  }
  assert.ok(memory(10, 5).matrix < memory(10, 5).list && memory(1e6, Infinity).matrix < memory(1e6, Infinity).list, 'the matrix wins when small or full');
  assert.deepEqual([peopleText(1e8), peopleText(1e5), peopleText(1000)], ['1億', '10万', '1,000']);
  assert.deepEqual([0.5, 0.05, 0.005, 2e-6, 0.99, 0.999, 0.99999].map(percentText), ['50%', '5%', '0.5%', '0.0002%', '99%', '99.9%', '99.9%以上']);
});
