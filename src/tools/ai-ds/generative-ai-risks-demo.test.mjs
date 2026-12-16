import assert from 'node:assert/strict';
import test from 'node:test';
import { INFO_CARDS, NO_DEFENSES, kindOfRun, simulate } from './lesson-demos/ethics/generative-ai-risks-math.ts';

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
