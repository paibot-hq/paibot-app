import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONSENT_CARDS, CONSENT_SEED, MEMBERS, oldNote, seededOrder, NAME_ONLY, NO_PROCESSING, RECOMMENDED, ageOf, band, groupSizes, shown, uniqueRows,
} from './lesson-demos/ethics/privacy-law-math.ts';

test('third-party-sorter: the answers', () => {
  assert.deepEqual(CONSENT_CARDS.map(c => c.answer), ['not-needed', 'needed', 'not-needed', 'not-needed', 'needed', 'needed']);
  assert.match(CONSENT_CARDS[1].why, /オプトアウト/);
});

test('anonymize: ages and bands', () => {
  assert.deepEqual(MEMBERS.map(m => ageOf(m.birth)), [32, 36, 34, 38, 43, 47, 92, 105, 24, 22, 54, 57]);
  assert.equal(ageOf('2001-12-16'), 25, 'a birthday on the day counts');
  assert.equal(band(4999), '5,000円未満');
  assert.equal(band(5000), '5,000円以上2万円未満');
  assert.equal(band(20000), '2万円以上');
  assert.equal(band(310000), '2万円以上', 'the outlier too');
  assert.equal(Math.max(...MEMBERS.map(m => m.amount).filter(x => x !== 310000)) * 10, 310000);
  assert.equal(new Set(MEMBERS.map(m => m.street)).size, 12, 'every row its own street number');
});

test('anonymize: how many rows stand alone', () => {
  assert.equal(uniqueRows(NO_PROCESSING), 12);
  assert.equal(uniqueRows(NAME_ONLY), 12, 'dropping the name alone leaves every row alone');
  assert.equal(uniqueRows(RECOMMENDED), 0);
  assert.ok(groupSizes(RECOMMENDED).every(n => n === 2), 'six pairs');
  assert.equal(new Set(MEMBERS.map(m => { const s = shown(m, RECOMMENDED); return s.birth + s.address + s.amount; })).size, 6);
  const noCap = { ...RECOMMENDED, cap90: false };
  assert.equal(uniqueRows(noCap), 2);
  assert.deepEqual(groupSizes(noCap).flatMap((n, i) => (n === 1 ? [shown(MEMBERS[i], noCap).birth] : [])), ['90代', '100代']);
  assert.equal(uniqueRows({ ...RECOMMENDED, amount: 'raw' }), 12, 'raw amounts make every row alone');
  assert.equal(uniqueRows({ ...RECOMMENDED, birth: 'year' }), 12);
  assert.equal(shown(MEMBERS[7], { ...RECOMMENDED, birth: 'year' }).birth, '1921年', 'cap90 only counts with decades');
});
const runs = list => list.slice(1).filter((x, i) => x === list[i]).length;

test('third-party-sorter: the fixed shuffle', () => {
  const ids = CONSENT_CARDS.map(c => c.id);
  for (let seed = 0; seed < 20; seed++) assert.deepEqual(seededOrder(CONSENT_CARDS, seed).map(c => c.id).sort(), [...ids].sort(), 'a permutation');
  assert.deepEqual(seededOrder(CONSENT_CARDS, 3).map(c => c.id), seededOrder(CONSENT_CARDS, 3).map(c => c.id), 'the same seed, the same order');
  assert.notDeepEqual(seededOrder(CONSENT_CARDS, 0).map(c => c.id), seededOrder(CONSENT_CARDS, 1).map(c => c.id), 'another try, another order');
  assert.equal(runs(seededOrder(CONSENT_CARDS, CONSENT_SEED).map(c => c.answer)), 0);
});

test('anonymize: the note under the table about the oldest two', () => {
  assert.equal(oldNote(NO_PROCESSING), null);
  assert.equal(oldNote(RECOMMENDED), '※ 90歳以上にまとめたので、92歳と105歳の2人が同じ組になりました。');
  assert.equal(oldNote({ ...RECOMMENDED, cap90: false }), '※ 92歳は「90代」、105歳は「100代」で、それぞれ1人だけです。「90歳以上にまとめる」で同じ組にできます。');
  assert.equal(oldNote({ ...RECOMMENDED, address: 'city' }), null, 'together in age but not in address: nothing to say');
});

// English and Chinese: no Japanese left, the same cards, groups and numbers.
import { CONSENT_BOXES, band as bandOf, consentBoxes, consentCards, yen } from './lesson-demos/ethics/privacy-law-math.ts';
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('third-party-sorter and anonymize in English and Chinese', () => {
  assert.deepEqual(consentCards(), CONSENT_CARDS);
  assert.equal(band(4999, 'ja'), '5,000円未満');
  assert.equal(yen(310000), '310,000円');
  assert.equal(yen(310000, 'en'), '¥310,000');
  assert.equal(yen(3200, 'zh'), '3,200日元');
  assert.equal(bandOf(5000, 'en'), '¥5,000 to under ¥20,000');
  assert.equal(oldNote(RECOMMENDED, MEMBERS, 'en'), '* Grouped as "90 and over", so the 2 people aged 92 and 105 are now in the same group.');
  const all = [NO_PROCESSING, NAME_ONLY, RECOMMENDED, { ...RECOMMENDED, cap90: false }, { ...RECOMMENDED, address: 'city', birth: 'year' },
    { ...RECOMMENDED, address: 'street', amount: 'raw', name: 'keep' }];
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const cards = consentCards(lang);
    assert.deepEqual(cards.map(c => [c.id, c.answer]), CONSENT_CARDS.map(c => [c.id, c.answer]));
    assert.deepEqual(seededOrder(cards, CONSENT_SEED).map(c => c.id), seededOrder(CONSENT_CARDS, CONSENT_SEED).map(c => c.id), 'the same deal');
    assert.deepEqual(consentBoxes(lang).map(b => b.id), CONSENT_BOXES.map(b => b.id));
    const texts = [...cards.flatMap(c => [c.text, c.why]), ...consentBoxes(lang).map(b => b.label)];
    for (const p of all) {
      const rows = MEMBERS.map(m => shown(m, p, lang));
      // the same people share a combination in every language
      const keys = rows.map(s => `${s.birth}|${s.address}|${s.amount}`);
      assert.deepEqual(keys.map(k => keys.filter(x => x === k).length), groupSizes(p));
      texts.push(...rows.flatMap(s => Object.values(s)));
      const note = oldNote(p, MEMBERS, lang);
      assert.equal(note === null, oldNote(p) === null);
      if (note) texts.push(note);
    }
    for (const text of texts) { assert.ok(text, `${lang}: every text there`); assert.doesNotMatch(text, bad, `${lang}: ${text}`); }
    const alone = oldNote({ ...RECOMMENDED, cap90: false }, MEMBERS, lang);
    for (const n of ['92', '105', '90', '100']) assert.ok(alone.includes(n), `${lang}: ${n} kept`);
    assert.ok(shown(MEMBERS[4], NO_PROCESSING, lang).amount.includes('310,000'));
  }
});
