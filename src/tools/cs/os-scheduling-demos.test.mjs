import assert from 'node:assert/strict';
import test from 'node:test';
import { LINE, QUANTA, SLICED, average, plan, response, turnaround } from './lesson-demos/os/scheduling-math.ts';

const METHODS = ['fcfs', 'sjf', 'rr', 'priority'];
const order = run => run.slices.map(s => `${s.name}${s.from}-${s.to}`).join(' ');

test('scheduling: every job gets the time it needs, after it came, one at a time', () => {
  for (const jobs of [LINE.together, LINE.apart, SLICED]) for (const method of METHODS) for (const q of QUANTA) for (const cost of [0, 1]) {
    const run = plan(jobs, method, q, cost), all = [...run.slices, ...run.switches].sort((a, b) => a.from - b.from);
    for (const job of jobs) {
      const mine = run.slices.filter(s => s.name === job.name);
      assert.equal(mine.reduce((sum, s) => sum + s.to - s.from, 0), job.need);
      assert.ok(mine[0].from >= job.arrive && mine.at(-1).to === run.finish[job.name]);
    }
    for (let i = 1; i < all.length; i++) assert.ok(all[i].from === all[i - 1].to, 'no overlap and no gap while someone waits');
    if (cost === 0) assert.equal(run.ticks.length, run.end);
  }
});

test('scheduling: the numbers of the lesson', () => {
  const of = (when, method) => { const run = plan(LINE[when], method, 2); return [order(run), turnaround(LINE[when], run)]; };
  assert.deepEqual(of('together', 'fcfs'), ['A0-5 B5-9 C9-10', [5, 9, 10]]);
  assert.deepEqual(of('together', 'sjf'), ['C0-1 B1-5 A5-10', [10, 5, 1]]);
  assert.deepEqual(of('together', 'rr'), ['A0-2 B2-4 C4-5 A5-7 B7-9 A9-10', [10, 9, 5]]);
  assert.deepEqual(of('apart', 'fcfs')[1], [5, 8, 8]);
  assert.deepEqual(of('apart', 'sjf'), ['A0-5 C5-6 B6-10', [5, 9, 4]]);
  assert.deepEqual(of('apart', 'priority'), ['A0-1 B1-2 C2-3 B3-6 A6-10', [10, 5, 1]]);
  const small = plan(SLICED, 'rr', 1, 1), big = plan(SLICED, 'rr', 12, 1);
  assert.deepEqual([small.end, small.switches.length, average(response(SLICED, small))], [44, 20, 2]);
  assert.deepEqual([big.end, big.switches.length], [26, 2]);
  assert.equal(order(plan(SLICED, 'rr', 12)), order(plan(SLICED, 'fcfs', 1)), 'a long slice makes round robin first come, first served');
});
