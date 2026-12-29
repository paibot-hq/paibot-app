import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STEPS_A_SECOND, countOf, inJapanese, mostItems, squares, stepsFor } from './lesson-demos/algorithms/complexity-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/complexity.json', import.meta.url), 'utf8'));
const seconds = steps => steps / STEPS_A_SECOND;

test('complexity: one painted square for each unit of work', () => {
  for (const work of ['each', 'pairs', 'halving']) for (let n = 1; n <= 24; n++) {
    const cells = squares(work, n);
    assert.equal(cells.filter(cell => cell.did).length, countOf(work, n), `${work} ${n}`);
    assert.equal(new Set(cells.map(cell => `${cell.row},${cell.col}`)).size, cells.length);
    assert.ok(cells.every(cell => cell.row <= n && cell.col <= n), `${work} ${n} stays in the square`);
    assert.equal(countOf('halving', 2 * n), countOf('halving', n) + 1);
  }
  assert.equal(countOf('pairs', 5), 10);
  assert.equal(countOf('pairs', 6), 15);
  assert.equal((countOf('pairs', 2000) / countOf('pairs', 1000)).toFixed(3), '4.002');
});

test('complexity: the times of the hook', () => {
  assert.equal(seconds(countOf('pairs', 1000)).toFixed(2), '0.05');
  assert.equal(Math.round(seconds(countOf('pairs', 1_000_000)) / 3600), 14);
  assert.ok(seconds(3 * 1_000_000) < 1, 'the table of marks');
  const [, ...rows] = lesson.steps[2].blocks[0].table;
  for (const [n, pairs, half] of rows.map(row => row.map(cell => Number(cell.replaceAll(',', ''))))) {
    assert.equal(countOf('pairs', n), pairs);
    assert.equal(n * n / 2, half);
  }
});

test('complexity: what fits in the time, and what a faster computer changes', () => {
  for (const growth of ['n', 'nlogn', 'n2', '2n']) for (const speed of [1, 10, 100, 10_000]) for (const wait of [1, 60, 86_400]) {
    const steps = STEPS_A_SECOND * speed * wait, n = mostItems(growth, steps);
    assert.ok(stepsFor[growth](n) <= steps && stepsFor[growth](n + 1) > steps, `${growth} ${steps}`);
    assert.ok(Math.log10(n) <= 16, 'the bar fits');
  }
  const [before, after] = [STEPS_A_SECOND, STEPS_A_SECOND * 100];
  assert.equal(mostItems('n', after) / mostItems('n', before), 100);
  assert.deepEqual([mostItems('n2', before), mostItems('n2', after)], [3162, 31622]);
  assert.deepEqual([mostItems('2n', before), mostItems('2n', after)], [23, 29]);
  assert.deepEqual([3162, 526_000, 10_000_000, 8.64e15].map(inJapanese), ['3,162', '52.6万', '1,000万', '8,640兆']);
});
