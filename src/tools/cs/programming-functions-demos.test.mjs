import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CALLS, FEE, PASS_CODE, PAY_CODE, allOrders, bothRight, passRun, payAfter, right } from './lesson-demos/programming/functions-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/functions.json', import.meta.url), 'utf8'));

test('functions: by value nothing changes outside, by reference it does', () => {
  const after = (program, mode) => passRun(program, mode).at(-1).outer;
  assert.deepEqual(after('double', 'value'), { score: 50 });
  assert.deepEqual(after('double', 'reference'), { score: 100 });
  assert.deepEqual(after('swap', 'value'), { a: 7, b: 3 });
  assert.deepEqual(after('swap', 'reference'), { a: 3, b: 7 });
  assert.deepEqual(after('same', 'value'), { a: 10 });
  assert.deepEqual(after('same', 'reference'), { a: 22 });
  for (const program of Object.keys(PASS_CODE)) for (const mode of ['value', 'reference']) {
    const states = passRun(program, mode), lines = PASS_CODE[program].split('\n');
    assert.ok(states.every(s => lines[s.line - 1].trim()));
    assert.deepEqual(states.map(s => s.inner === null), states.map((_, k) => k === 0 || k === states.length - 1), 'the function\'s boxes are there only while it runs');
    // An alias always shows the caller's value, a copy never has a caller's name.
    for (const s of states) for (const box of s.inner ?? []) if (box.of) assert.equal(box.value, s.outer[box.of]); else assert.ok(mode === 'value' || box.name === 'tmp');
  }
  assert.equal(lesson.steps[1].blocks[0].code, PASS_CODE.double);
});

test('functions: with a global work only the two runs one after the other are right, with a local one all twenty are', () => {
  const orders = allOrders();
  assert.equal(orders.length, 20);
  assert.equal(new Set(orders.map(o => o.join(''))).size, 20);
  assert.deepEqual(orders.filter(o => bothRight(payAfter(o, 'global'))).map(o => o.join('')), ['AAABBB', 'BBBAAA']);
  assert.ok(orders.every(o => bothRight(payAfter(o, 'local'))));
  assert.ok(lesson.steps[5].paragraphs[1].includes('全部で20通り') && lesson.steps[5].paragraphs[1].includes('2通りだけ'));
  assert.ok(Object.values(PAY_CODE).every(code => code.split('\n').length === 5 && code.includes(`work ＋ ${FEE}`)));
});

test('functions: the table of two tasks mixed up', () => {
  assert.deepEqual([right('A'), right('B'), CALLS.A.price * CALLS.A.count], [1100, 1500, 600]);
  const rows = lesson.formal.at(-1).blocks[0].table.slice(1), order = rows.map(row => row[1][0]);
  for (const [k, row] of rows.entries()) assert.equal(`${payAfter(order.slice(0, k + 1), 'global').work.A}`, row[2]);
  assert.deepEqual(payAfter(order, 'global').returned, { A: 1500, B: 2000 });
});
