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
