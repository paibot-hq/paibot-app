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
