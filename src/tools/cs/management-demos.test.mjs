import assert from 'node:assert/strict';
import test from 'node:test';
import { LEAVERS, RISKS, alone, breaks, daysOpen } from './lesson-demos/management/audit-math.ts';
import { BUDGET, CAFE, changed, earned, plan } from './lesson-demos/management/projects-math.ts';
import { LETTERS, allowed, down, stops } from './lesson-demos/management/services-math.ts';

test('projects: the cafe takes 14 days, and a change moves the opening as the lesson says', () => {
  const p = plan(CAFE);
  assert.equal(p.total, 14);
  assert.deepEqual(p.paths, ['A→B→E→F']);
  assert.deepEqual(p.early, { 1: 0, 2: 3, 3: 7, 4: 9, 5: 11, 6: 14 });
  assert.deepEqual(p.late, { 1: 0, 2: 3, 3: 9, 4: 9, 5: 11, 6: 14 });
  assert.deepEqual(p.slack, { A: 0, B: 0, C: 2, D: 6, E: 0, F: 0 });
  const total = (id, by) => plan(changed(CAFE, id, by)).total;
  assert.deepEqual([total('B', -3), total('C', -3), total('D', -3)], [12, 14, 14], 'only B helps, and by two days only');
  assert.deepEqual(plan(changed(CAFE, 'B', -2)).paths.sort(), ['A→B→E→F', 'A→C→E→F']);
  assert.deepEqual(plan(changed(CAFE, 'B', -3)).paths, ['A→C→E→F']);
  assert.equal(plan(changed(changed(CAFE, 'B', -3), 'C', -1)).total, 11);
  assert.deepEqual([total('C', 2), total('C', 3), total('D', 6), total('D', 7)], [14, 15, 14, 15]);
  assert.deepEqual(plan(changed(CAFE, 'D', 7)).paths, ['D→F']);
  for (const id of ['B', 'C', 'D']) for (let by = -3; by <= 8; by++) assert.ok(total(id, by) <= 22, 'the chart ends at day 22');
});

test('projects: earned value on day 5, the numbers of the lesson', () => {
  const v = earned(8, 22);
  assert.deepEqual([BUDGET, v.pv, v.ev, v.sv, v.cv, v.spi], [40, 20, 16, -4, -6, 0.8]);
  assert.ok(Math.abs(v.eac - 55) < 1e-9);
  assert.equal(earned(8, 20).cv, -4);
  assert.deepEqual([earned(7, 14).sv, earned(7, 14).cv], [-6, 0]);
});

test('services: only mending the cause while running keeps 99.9%', () => {
  assert.deepEqual([allowed(99), allowed(99.9), allowed(99.95)], [432, 43.2, 21.6]);
  assert.deepEqual(['restart', 'hunt', 'both'].map(policy => down(stops(policy))), [50, 80, 20]);
  assert.equal(down(stops('both', 16)), 30);
  assert.deepEqual([down(stops('both', 14)) <= 21.6, down(stops('both', 15)) <= 21.6], [true, false]);
  assert.deepEqual([down(stops('both', 26)) <= 43.2, down(stops('both', 27)) <= 43.2], [true, false]);
});

test('services: the desk gets something for each of the four kinds of work', () => {
  assert.equal(LETTERS.length, 6);
  assert.deepEqual([...new Set(LETTERS.map(letter => letter.route))].sort(), ['change', 'incident', 'problem', 'request']);
});

test('audit: two of the six accounts break the rule, one across a month does not', () => {
  assert.deepEqual(LEAVERS.filter(breaks).map(person => person.name), ['Cさん', 'Eさん']);
  assert.deepEqual(LEAVERS.map(daysOpen), [0, 1, 12, 1, 35, 0]);
});

test('audit: only four people for the four jobs leave nothing one person can do alone', () => {
  assert.equal(new Set(RISKS.map(risk => risk.jobs.join())).size, 6);
  assert.equal(alone([0, 0, 0, 0]).length, 6);
  assert.deepEqual(alone([1, 1, 2, 2]).map(risk => risk.jobs), [[0, 1], [2, 3]]);
  assert.equal(alone([3, 0, 1, 2]).length, 0);
  for (let n = 0; n < 81; n++) assert.ok(alone([n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9) % 3, Math.floor(n / 27)]).length > 0, 'three people are not enough');
});
