import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACTS, FILTERS, MAPS, REDUCES, START, XS, act, pipeline } from './lesson-demos/programming/functional-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/functional.json', import.meta.url), 'utf8'));

test('functional: the pipeline gives what filter, map and reduce give, in either order', () => {
  let orderMatters = 0;
  for (const [filter, p] of FILTERS.entries()) for (const [map, m] of MAPS.entries()) for (const [reduce, r] of REDUCES.entries()) {
    const results = ['filter', 'map'].map(first => {
      const { states, result, code } = pipeline({ filter, map, reduce, first });
      const zs = first === 'filter' ? XS.filter(p.f).map(m.f) : XS.map(m.f).filter(p.f);
      assert.equal(result, zs.reduce(r.f, 0));
      assert.deepEqual(states.at(-1).rows[2].values, zs);
      assert.equal(states.at(-1).acc, result);
      assert.equal(states.length, 4 + zs.length);
      assert.ok(states.every(s => s.line >= 1 && s.line <= code.split('\n').length));
      for (const row of states.at(-1).rows) if (row.kept) assert.equal(row.kept.length, row.values.length);
      return result;
    });
    if (results[0] !== results[1]) orderMatters++;
  }
  assert.ok(orderMatters > 0 && orderMatters < FILTERS.length * MAPS.length * REDUCES.length, 'the order changes some answers, not all');
});

test('functional: changing in place reaches the other name, making anew does not', () => {
  const [sort, append, sorted, plus] = ACTS;
  assert.deepEqual(act(START, sort), { a: [1, 2, 3], b: [1, 2, 3], same: true }, 'the lesson\'s program');
  assert.deepEqual(act(START, append).a, [3, 1, 2, 4]);
  assert.deepEqual(act(START, sorted), { a: [3, 1, 2], b: [1, 2, 3], same: false });
  assert.deepEqual(act(START, plus).a, [3, 1, 2]);
  assert.deepEqual(act(act(START, sorted), append), { a: [3, 1, 2], b: [1, 2, 3, 4], same: false }, 'the quick check of step 5');
  assert.equal(lesson.steps[4].quick.answer, `${act(act(START, sorted), append).a.length}`);
  assert.deepEqual(START, { a: [3, 1, 2], b: [3, 1, 2], same: true });
});
