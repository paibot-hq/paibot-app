import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { agreed, errorText, halvings, newtonRun, tileSteps } from './lesson-demos/algorithms/numeric-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/numeric.json', import.meta.url), 'utf8'));
const largest = (a, b) => { let d = Math.min(a, b); while (a % d || b % d) d--; return d; };

test('numeric: the squares cover the floor, and the last one is the greatest common divisor', () => {
  let most = 0;
  for (let a = 6; a <= 60; a++) for (let b = 6; b <= 60; b++) {
    const steps = tileSteps(a, b), last = steps.at(-1);
    assert.equal(last.rest, 0);
    assert.equal(last.short, largest(a, b));
    assert.equal(steps.flatMap(s => s.squares).reduce((sum, q) => sum + q.size ** 2, 0), a * b, 'no gap');
    for (const { x, y, size } of steps.flatMap(s => s.squares)) assert.ok(x >= 0 && y >= 0 && x + size <= Math.max(a, b) && y + size <= Math.min(a, b));
    most = Math.max(most, steps.length);
  }
  assert.deepEqual(tileSteps(48, 18).map(s => [s.quotient, s.rest]), [[2, 12], [1, 6], [2, 0]]);
  assert.equal(tileSteps(55, 34).length, 8);
  assert.match(lesson.steps[1].paragraphs[2], /「55と34」.*8回/);
  assert.equal(most, 8, 'no pair of the demo takes longer');
  let worst = 0;
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= a; b++) worst = Math.max(worst, tileSteps(a, b).length);
  assert.equal(worst, 9);
});

test('numeric: Newton\'s steps are the lesson\'s and double the digits', () => {
  const steps = newtonRun(2, 1);
  assert.deepEqual(steps.slice(0, 3).map(s => s.next.toFixed(5)), ['1.50000', '1.41667', '1.41422']);
  assert.equal(steps.length, 4);
  assert.equal(steps[3].next.toFixed(9), Math.SQRT2.toFixed(9), 'nine decimals after four steps');
  for (const { x, error } of steps.slice(0, 3)) assert.ok(Math.abs(error - (x - Math.SQRT2) ** 2 / (2 * x)) < 1e-12, 'the next error is e²/2x');
  for (const a of [2, 10, 50]) for (const start of [1, 5, 20]) assert.ok(newtonRun(a, start).at(-1).error < 1e-9 && newtonRun(a, start).length <= 8);
  assert.equal(halvings(2, 1), 1);
  assert.equal(halvings(2, 0.001), 11);
});

test('numeric: the digits that agree, the errors as text, and the table of slopes', () => {
  assert.deepEqual(agreed(1.41667, Math.SQRT2, 4), ['1.41', '67']);
  assert.deepEqual(agreed(10.05, Math.SQRT2, 2), ['', '10.05']);
  assert.deepEqual([0.0000021, 0.41421, 18.43, 0].map(errorText), ['2.1×10⁻⁶', '0.41', '18.4', '0']);
  const [, ...rows] = lesson.steps[5].blocks[0].table;
  for (const [h, slope] of rows) {
    const x = 10 ** Number(/\{(-\d+)\}/.exec(h)[1]), got = ((1 + x) ** 2 - 1) / x;
    assert.ok(Math.abs(got - Number(slope)) < 5e-7, `${h}: ${got}`);
  }
});
