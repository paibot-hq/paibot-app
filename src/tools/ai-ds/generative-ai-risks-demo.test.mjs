import assert from 'node:assert/strict';
import test from 'node:test';
import { seededOrder } from './lesson-demos/ethics/privacy-law-math.ts';
import { INFO_CARDS, INFO_SEED, NO_DEFENSES, kindOfRun, simulate } from './lesson-demos/ethics/generative-ai-risks-math.ts';

test('info-sorter: the answers', () => {
  assert.deepEqual(INFO_CARDS.map(c => c.answer), ['mis', 'dis', 'mal', 'mis', 'dis', 'mal']);
});

test('injection-sim: the kinds go round', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(kindOfRun), [1, 2, 3, 1, 2, 3, 1]);
  assert.equal(kindOfRun(0), 1);
});

test('injection-sim: where each defence stops it', () => {
  for (const kind of [1, 2, 3]) {
    const none = simulate(kind, NO_DEFENSES);
    assert.ok(none.leaked);
    assert.deepEqual(none.stages, ['done', 'done', 'done', 'done']);
  }
  const data = { ...NO_DEFENSES, data: true };
  assert.deepEqual(simulate(1, data).stages, ['done', 'stopped', 'not-reached', 'not-reached']);
  assert.ok(!simulate(2, data).leaked);
  const slip = simulate(3, data);
  assert.ok(slip.leaked && slip.bypassed, 'a command posing as the user gets past "data"');
  const perm = simulate(3, { ...data, permission: true });
  assert.ok(!perm.leaked);
  assert.deepEqual(perm.stages, ['done', 'done', 'stopped', 'not-reached']);
  assert.equal(perm.stops[0].text, '送信の権限がない');
  const confirm = simulate(1, { ...NO_DEFENSES, confirm: true });
  assert.equal(confirm.stops[0].text, '利用者に確認を求めて停止');
  const all = simulate(1, { data: true, permission: true, confirm: true });
  assert.deepEqual(all.stops.map(s => [s.defense, s.reached]), [['data', true], ['permission', false], ['confirm', false]]);
});
const runs = list => list.slice(1).filter((x, i) => x === list[i]).length;

test('info-sorter: every card states an intent, and the first deal mixes the kinds', () => {
  for (const c of INFO_CARDS) assert.match(c.sub, /^発信者の意図：.*(目的|善意|信じて|思い込み)/, c.id);
  assert.equal(INFO_CARDS.find(c => c.id === 'deepfake').sub, '発信者の意図：有権者をだます目的で、ディープフェイクで作って流した');
  assert.equal(runs(seededOrder(INFO_CARDS, INFO_SEED).map(c => c.answer)), 0);
});

// English and Chinese: no Japanese left, the same cards, kinds and stops.
import { INFO_BOXES, KINDS, STAGES, beforeSharing, defenseNames, infoBoxes, infoCards, kinds, stageNames } from './lesson-demos/ethics/generative-ai-risks-math.ts';
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('info-sorter and injection-sim in English and Chinese', () => {
  assert.deepEqual(infoCards(), INFO_CARDS);
  assert.deepEqual(kinds(), KINDS);
  assert.equal(simulate(1, { ...NO_DEFENSES, confirm: true }, 'ja').stops[0].text, '利用者に確認を求めて停止');
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const cards = infoCards(lang);
    assert.deepEqual(cards.map(c => [c.id, c.answer]), INFO_CARDS.map(c => [c.id, c.answer]));
    assert.deepEqual(seededOrder(cards, INFO_SEED).map(c => c.id), seededOrder(INFO_CARDS, INFO_SEED).map(c => c.id), 'the same deal');
    assert.deepEqual(infoBoxes(lang).map(b => b.id), INFO_BOXES.map(b => b.id));
    const sims = [1, 2, 3].flatMap(k => [simulate(k, { data: true, permission: true, confirm: true }, lang), simulate(k, NO_DEFENSES, lang)]);
    const texts = [
      ...cards.flatMap(c => [c.text, c.sub, c.why]), ...infoBoxes(lang).map(b => b.label), beforeSharing(lang),
      ...Object.values(kinds(lang)).flatMap(k => [k.name, k.hidden]), ...Object.values(defenseNames(lang)), ...stageNames(lang),
      ...sims.flatMap(s => s.stops.map(x => x.text)),
    ];
    for (const text of texts) { assert.ok(text, `${lang}: every text there`); assert.doesNotMatch(text, bad, `${lang}: ${text}`); }
    assert.equal(stageNames(lang).length, STAGES.length);
    assert.deepEqual(simulate(3, { ...NO_DEFENSES, data: true }, lang).stages, simulate(3, { ...NO_DEFENSES, data: true }).stages);
  }
});
