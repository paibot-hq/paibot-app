import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HOLES, copiesRisk, damage, leastDamage, percent, totalDamage } from './lesson-demos/security/fundamentals-math.ts';

const lesson = JSON.stringify(JSON.parse(readFileSync(new URL('./lessons/security/fundamentals.json', import.meta.url), 'utf8')));

test('fundamentals: copies are lost less and leaked more, as the lesson says', () => {
  assert.equal(percent(copiesRisk(1, false).lost), '10%');
  assert.equal(percent(copiesRisk(3, false).lost), '0.1%');
  assert.equal(percent(copiesRisk(3, false).leaked), '27.1%');
  assert.equal(percent(copiesRisk(6, false).lost), '0.0001%', 'small, but not 0%');
  for (const said of ['0.1%', '27.1%']) assert.ok(lesson.includes(said), said);
  for (let n = 1; n < 6; n++) {
    const [a, b] = [copiesRisk(n, false), copiesRisk(n + 1, false)];
    assert.ok(b.lost < a.lost && b.leaked > a.leaked);
    const c = copiesRisk(n + 1, true);
    assert.ok(c.leaked < 0.01 && c.lost > 0.01, 'encrypted copies are seldom read, and the key is then what can be lost');
  }
});

test('fundamentals: the two best holes to close are neither the most frequent threat nor the most frightening', () => {
  assert.deepEqual(HOLES.map((_, at) => damage(at, [])), [120, 400, 300, 200]);
  assert.equal(totalDamage([]), 1020);
  assert.equal(leastDamage(), 320);
  assert.equal(totalDamage([1, 2]), 320);
  assert.equal(totalDamage([0, 3]), 700);
  for (const said of ['1020万円', '320万円', '700万円']) assert.ok(lesson.includes(said), said);
});
