import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LEFTS, RIGHTS, checkBefore, checkByRunning, combine, programOf } from './lesson-demos/programming/types-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/types.json', import.meta.url), 'utf8'));
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b };

test('types: the demo of mixed values does what JavaScript itself does', () => {
  for (const a of LEFTS) for (const b of RIGHTS) for (const [op, run] of Object.entries(OPS)) {
    const out = combine('JavaScript', a, op, b);
    assert.equal(out.kind, 'value');
    assert.strictEqual(out.value, run(a, b), `${JSON.stringify(a)} ${op} ${JSON.stringify(b)}`);
  }
});

test('types: Python and Java give what they gave when the same expressions were run', () => {
  // [left, right]: + - *, E for an error. Run with Python 3.11 and javac 21.
  const python = [['3', 2, 'E', 'E', '33'], ['3', '2', '32', 'E', 'E'], [3, 2, 5, 1, 6], [3, '2', 'E', 'E', '222'], [true, 2, 3, -1, 2], [true, '2', 'E', 'E', '2']];
  const java = [['3', 2, '32', 'E', 'E'], ['3', '2', '32', 'E', 'E'], [3, 2, 5, 1, 6], [3, '2', '32', 'E', 'E'], [true, 2, 'E', 'E', 'E'], [true, '2', 'true2', 'E', 'E']];
  for (const [language, rows, error] of [['Python', python, 'run'], ['Java', java, 'check']]) {
    for (const [a, b, ...want] of rows) {
      Object.keys(OPS).forEach((op, i) => {
        const out = combine(language, a, op, b);
        if (want[i] === 'E') assert.equal(out.kind, error, `${language}: ${a} ${op} ${b}`);
        else assert.strictEqual(out.value, want[i], `${language}: ${a} ${op} ${b}`);
      });
    }
  }
});

test('types: a check before the run sees line 4 whatever the order is; a run sees it only with a coupon', () => {
  const last = states => states.at(-1);
  assert.equal(last(checkBefore(true)).result, 'error');
  assert.ok(last(checkBefore(true)).seen.includes(4));
  assert.equal(last(checkBefore(false)).result, 'done');
  assert.equal(last(checkByRunning(true, false)).result, 'done');
  assert.ok(!last(checkByRunning(true, false)).seen.includes(4));
  assert.equal(last(checkByRunning(true, true)).result, 'error');
  assert.equal(last(checkByRunning(false, true)).table.find(row => row.name === 'sum').is, '1400');
  for (const checker of ['run', 'before']) for (const broken of [true, false]) {
    const lines = programOf(checker, broken).split('\n');
    assert.equal(lines.length, 6);
    assert.match(lines[3], broken ? /"300円"/ : /300$/);
  }
});

test('types: the lesson names what the demos draw', () => {
  const demos = lesson.steps.map(step => step.demo?.id).filter(Boolean);
  assert.deepEqual(demos, ['programming/types:mix', 'programming/types:when']);
});
