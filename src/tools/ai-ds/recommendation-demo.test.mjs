import assert from 'node:assert/strict';
import test from 'node:test';
import { addItem, addUser, collaborative, contentBased, declareGenre, initialMatrix } from './lesson-demos/ml/recommendation-math.ts';

test('cold-start: U1 × M3 can use both methods at the start', () => {
  const m = initialMatrix();
  const v = collaborative(m, 0, 2);
  assert.equal(v.ok, true);
  assert.ok(v.reason.includes('U2・U3・U4'));
  assert.equal(contentBased(m, 0, 2).ok, true);
  for (let u = 0; u < 4; u++) for (let i = 0; i < 5; i++) if (m.ratings[u][i] === null) {
    assert.equal(collaborative(m, u, i).ok, true, `U${u + 1} × M${i + 1}`);
    assert.equal(contentBased(m, u, i).ok, true);
  }
});

test('cold-start: U5\'s row and M6\'s column fail collaborative filtering', () => {
  const m = addItem(addUser(initialMatrix()));
  assert.equal(m.users.length, 5);
  assert.equal(m.items.length, 6);
  assert.deepEqual(m.tags[5], ['SF']);
  for (let i = 0; i < 6; i++) assert.equal(collaborative(m, 4, i).ok, false);
  for (let u = 0; u < 5; u++) assert.equal(collaborative(m, u, 5).ok, false);
  assert.equal(collaborative(m, 4, 0).reason, 'U5 は1本も評価していないので、似たユーザーを探せません。');
  assert.equal(collaborative(m, 0, 5).reason, 'M6 はまだ誰も評価していないので、協調フィルタリングでは手がかりがありません。');
  assert.equal(addUser(m), m, 'U5 is added once');
});

test('cold-start: content-based works for M6, and for U5 once a genre is chosen', () => {
  let m = addItem(addUser(initialMatrix()));
  assert.equal(contentBased(m, 0, 5).ok, true, 'M6 has a tag');
  assert.equal(contentBased(m, 4, 0).ok, false, 'U5 has no profile');
  m = declareGenre(m);
  assert.equal(m.declared[4], 'アクション');
  for (let i = 0; i < 6; i++) {
    assert.equal(contentBased(m, 4, i).ok, true);
    assert.equal(collaborative(m, 4, i).ok, false, 'still no history');
  }
  assert.equal(declareGenre(initialMatrix()).declared.length, 4, 'no U5: unchanged');
});
