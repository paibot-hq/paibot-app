import assert from 'node:assert/strict';
import test from 'node:test';
import { canDraw, drawExam } from './exam/exams.ts';
import { finishRun, newRun, parseState } from './exam/progress.ts';

// What the books' full-length tests share (./exam/), on a made-up book. Each book's own tests are in cloud.test.mjs and containers.test.mjs.
const item = (id, ...exams) => ({ id, exams, check: 'knowledge', sets: [{ id: '1' }] });
const catalog = [{ id: 'u', items: [item('a', 'x'), item('ab', 'x', 'y'), item('b', 'y')] }];
const pool = Object.entries({ a: 2, ab: 3, b: 2 }).flatMap(([id, count]) => Array.from({ length: count }, (_, n) => ({ unit: 'u', item: id, question: { id: `${id}${n + 1}` } })));
const exam = areas => ({ id: 'e', code: '', certification: '', minutes: 1, areas });

test('the name of a paper goes on drawing the problems it drew, or the tests under way would change', () => {
  const drawn = paper => drawExam(exam({ x: 3, y: 2 }), paper, catalog, pool).map(p => `${p.question.id}:${p.area}`).join(' ');
  assert.equal(drawn('abc123'), 'b2:y b1:y a2:x ab2:x ab1:x');
  assert.equal(drawn('x7k2q9'), 'ab1:y ab3:x a2:x a1:x b1:y');
});

test('a test opens only when no paper can run short, also by what two areas share', () => {
  const full = areas => Array.from({ length: 300 }, (_, n) => drawExam(exam(areas), `paper${n}`, catalog, pool).length).every(size => size === Object.values(areas).reduce((a, b) => a + b));
  for (const areas of [{ x: 5, y: 2 }, { x: 1, y: 4 }, { x: 2, y: 3 }]) assert.ok(canDraw(exam(areas), catalog, pool) && full(areas), JSON.stringify(areas));
  for (const areas of [{ x: 5, y: 3 }, { x: 2, y: 4 }, { x: 6 }]) assert.ok(!canDraw(exam(areas), catalog, pool) && !full(areas), JSON.stringify(areas));
});

test('a run is as long as its paper: one of another length is dropped', () => {
  const run = newRun('abc123', 'exam', 60);
  assert.deepEqual([run.order.length, run.answers.length], [60, 60]);
  assert.deepEqual(parseState(JSON.stringify({ run, result: null }), 60).run, run);
  assert.equal(parseState(JSON.stringify({ run, result: null }), 65).run, null);
  assert.equal(finishRun({ run, result: null }).result.answers.length, 60);
});
