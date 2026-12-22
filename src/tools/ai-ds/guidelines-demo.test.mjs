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

// English and Chinese: no Japanese left, the numbers and dates kept.
import { ANNEX3_ORIGINAL, annex3Note, dateText, milestones, riskCards, tiers } from './lesson-demos/ethics/guidelines-math.ts';
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('eu-risk-sort and eu-timeline in English and Chinese', () => {
  assert.equal(dateText(LESSON_DAY), '2026年12月16日');
  assert.equal(dateText(LESSON_DAY, 'en'), 'December 16, 2026');
  assert.equal(dateText(ANNEX3_ORIGINAL, 'zh'), '2026年8月2日');
  assert.equal(appliedText(applied(LESSON_DAY, MILESTONES[4].date), 'en'), 'Not yet (351 days to go)');
  assert.equal(appliedText(applied(LESSON_DAY, MILESTONES[4].date), 'zh'), '尚未适用（还有 351 天）');
  assert.equal(appliedText({ state: 'before', days: 1 }, 'en'), 'Not yet (1 day to go)');
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const cards = riskCards(lang);
    assert.deepEqual(cards.map(c => [c.id, c.answer]), RISK_CARDS.map(c => [c.id, c.answer]));
    assert.deepEqual(seededOrder(cards, RISK_SEED).map(c => c.id), seededOrder(RISK_CARDS, RISK_SEED).map(c => c.id), 'the same deal');
    assert.deepEqual(tiers(lang).map(t => t.id), TIERS.map(t => t.id));
    assert.deepEqual(milestones(lang).map(m => [m.id, m.date, m.provision]), MILESTONES.map(m => [m.id, m.date, m.provision]));
    const texts = [
      ...cards.flatMap(c => [c.text, c.why]), ...tiers(lang).flatMap(t => [t.label, t.duty]), ...milestones(lang).flatMap(m => [m.label, m.short]),
      annex3Note(lang), dateText(LESSON_DAY, lang),
      ...[{ state: 'applied' }, { state: 'today' }, { state: 'before', days: 351 }].map(a => appliedText(a, lang)),
    ];
    for (const text of texts) { assert.ok(text, `${lang}: every text there`); assert.doesNotMatch(text, bad, `${lang}: ${text}`); }
    assert.match(annex3Note(lang), /2026\/1744/);
  }
});
