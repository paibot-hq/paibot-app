import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACCEPTED, BUDGET, RISKS, SCENES, WAYS, level, plan, respond } from './lesson-demos/security/management-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/security/management.json', import.meta.url), 'utf8'));

test('management: the clinic\'s risks are the lesson\'s, and the budget rules out reducing everything', () => {
  const [, ...rows] = lesson.steps[1].blocks[0].table;
  assert.deepEqual(rows.map(row => [row[1], row[2]]), RISKS.map(risk => [risk.before.join(' × '), `${level(risk.before)}`]));
  assert.ok(lesson.steps[1].paragraphs.join('').includes(`${ACCEPTED}点まで`) && lesson.steps[2].paragraphs.join('').includes(`${BUDGET}万円`));
  assert.equal(plan(RISKS.map(() => 'accept')).over, 3);
  const all = plan(RISKS.map(() => 'reduce'));
  assert.equal(all.over, 0);
  assert.ok(all.cost > 2 * BUDGET, 'far over');
});

test('management: every plan that works backs up the records and gives up the old booking machine', () => {
  const plans = WAYS.flatMap(a => WAYS.flatMap(b => WAYS.flatMap(c => WAYS.map(d => [a, b, c, d])))).filter(ways => plan(ways).done);
  assert.ok(plans.length >= 2);
  assert.ok(plans.every(([records, , , booking]) => records === 'reduce' && booking === 'avoid'));
  assert.ok(plans.some(ways => ways[2] === 'accept'));
  for (const risk of RISKS) for (const way of WAYS) assert.ok(level(risk.ways[way].left) <= level(risk.before), `${risk.id} ${way}`);
});

test('management: isolate, call, close the hole and then restore is the one shortest path', () => {
  const paths = SCENES[0].choices.flatMap(a => SCENES[1].choices.flatMap(b => SCENES[2].choices.map(c => [a.id, b.id, c.id])));
  const days = paths.map(path => respond(path).days), least = Math.min(...days);
  assert.equal(least, 1);
  assert.deepEqual(paths.filter((_, i) => days[i] === least), [['isolate', 'call', 'fix']]);
  assert.equal(respond(['off']).trace, false);
  assert.equal(respond(['isolate', 'delete']).trace, false);
  assert.equal(respond(['ask']).infected, 4);
});
