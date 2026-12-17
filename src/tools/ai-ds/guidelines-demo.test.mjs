import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LESSON_DAY, MILESTONES, MONTH_COUNT, RISK_CARDS, RISK_SEED, TIERS, applied, appliedText, daysBetween, monthDay, monthIndex,
} from './lesson-demos/ethics/guidelines-math.ts';

test('eu-risk-sort: the answers', () => {
  assert.deepEqual(RISK_CARDS.map(c => c.answer), ['banned', 'high', 'high', 'high', 'transparency', 'transparency', 'minimal', 'minimal']);
  assert.equal(TIERS.length, 4);
});

test('eu-timeline: the months of the slider', () => {
  assert.deepEqual(monthDay(0), { y: 2024, m: 8, d: 1 });
  assert.deepEqual(monthDay(MONTH_COUNT - 1), { y: 2028, m: 12, d: 1 });
  assert.equal(MONTH_COUNT, 53);
  assert.deepEqual(monthDay(999), monthDay(MONTH_COUNT - 1));
  assert.equal(monthIndex(LESSON_DAY), monthIndex({ y: 2026, m: 12, d: 1 }), 'the lesson\'s day sits on December 2026');
});

test('eu-timeline: what applies on the lesson\'s day', () => {
  const texts = MILESTONES.filter(m => m.provision).map(m => appliedText(applied(LESSON_DAY, m.date)));
  assert.deepEqual(texts, ['適用中', '適用中', '適用中', '適用前（あと 351 日）']);
  assert.equal(daysBetween({ y: 2026, m: 12, d: 16 }, { y: 2027, m: 12, d: 2 }), 351);
  assert.equal(appliedText(applied({ y: 2025, m: 2, d: 2 }, { y: 2025, m: 2, d: 2 })), 'この日から適用');
  assert.equal(appliedText(applied({ y: 2025, m: 2, d: 1 }, { y: 2025, m: 2, d: 2 })), '適用前（あと 1 日）');
  // on a month's first day too, the days are counted
  assert.equal(appliedText(applied(monthDay(monthIndex({ y: 2027, m: 12, d: 1 })), { y: 2027, m: 12, d: 2 })), '適用前（あと 1 日）');
});
import { seededOrder } from './lesson-demos/ethics/privacy-law-math.ts';
const runs = list => list.slice(1).filter((x, i) => x === list[i]).length;

test('eu-risk-sort: the first deal mixes the tiers', () => {
  const answers = seededOrder(RISK_CARDS, RISK_SEED).map(c => c.answer);
  assert.equal(runs(answers), 0, 'no tier twice in a row');
  assert.notDeepEqual(answers, RISK_CARDS.map(c => c.answer));
});
