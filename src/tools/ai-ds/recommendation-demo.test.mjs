import assert from 'node:assert/strict';
import test from 'node:test';
import { addItem, addUser, collaborative, contentBased, declareGenre, genreText, initialMatrix, joinText } from './lesson-demos/ml/recommendation-math.ts';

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

const JA_RE = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/;
const KANA_RE = /[\u3040-\u30ff]/;

test('cold-start: the reasons in English and Chinese (no Japanese; the same verdicts, users and items)', () => {
  let m = addItem(addUser(initialMatrix()));
  const cases = [[0, 2], [4, 0], [0, 5], [4, 5]];
  const check = mm => {
    for (const [u, i] of cases.filter(([u, i]) => u < mm.users.length && i < mm.items.length)) for (const f of [collaborative, contentBased]) {
      const ja = f(mm, u, i), en = f(mm, u, i, 'en'), zh = f(mm, u, i, 'zh');
      assert.equal(en.ok, ja.ok); assert.equal(zh.ok, ja.ok);
      assert.ok(!JA_RE.test(en.reason), en.reason);
      assert.ok(!KANA_RE.test(zh.reason), zh.reason);
      for (const r of [en.reason, zh.reason]) assert.ok(r.includes(mm.users[u]) || r.includes(mm.items[i]), r);
      assert.equal(f(mm, u, i).reason, f(mm, u, i, 'ja').reason, 'Japanese by default');
    }
  };
  check(initialMatrix());
  check(m);
  m = declareGenre(m);
  check(m);
  assert.ok(collaborative(initialMatrix(), 0, 2, 'en').reason.includes('U2, U3, U4'));
  assert.ok(collaborative(initialMatrix(), 0, 2, 'zh').reason.includes('U2、U3、U4'));
  assert.ok(contentBased(m, 4, 0, 'en').reason.includes('(Action)'));
  assert.ok(contentBased(m, 4, 0, 'zh').reason.includes('（动作）'));
  assert.equal(contentBased(m, 0, 1, 'en').reason.includes('Action, Sci-fi'), true);
  assert.equal(genreText('恋愛', 'en'), 'Romance');
  assert.equal(genreText('SF'), 'SF');
  assert.equal(joinText(['a', 'b']), 'a・b');
});
