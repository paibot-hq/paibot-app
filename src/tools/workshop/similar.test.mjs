import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { CANDIDATES, TEXTS, WANTED, cosine, dot, length, sharedWords, toVector } from './labs/similar-math.ts';

const { dims, faq, queries, cosines, sentences, similar } = JSON.parse(readFileSync(new URL('./labs/similar-embeddings.json', import.meta.url), 'utf8'));
const best = row => row.indexOf(Math.max(...row));

test('the texts and their arrows', () => {
  assert.deepEqual(TEXTS.map(toVector), [[3, 0], [0, 3], [2, 1], [3, 4]]);
  assert.deepEqual(toVector(WANTED.name), WANTED.at);
  assert.deepEqual(toVector('駅のカレーがおいしい'), CANDIDATES[0].at);
  // The inner product puts the long travel story first, the cosine the short note.
  assert.deepEqual(CANDIDATES.map(c => dot(WANTED.at, c.at)), [5, 15, 6]);
  const cos = CANDIDATES.map(c => cosine(WANTED.at, c.at));
  assert.ok(close(cos[0], 1) && close(cos[1], 0.71, 0.005) && close(cos[2], 0.89, 0.005));
});

test('what the lessons say of the FAQ search', () => {
  assert.equal(dims, 384);
  const found = question => faq[best(cosines[queries.indexOf(question)])];
  assert.equal(found('荷物はいつ来ますか'), '商品が届くまでの日数');
  assert.equal(cosines[queries.indexOf('荷物はいつ来ますか')][faq.indexOf('商品が届くまでの日数')], 0.66);
  assert.equal(found('買ったものを戻したい'), '返品と返金の手続き');
  assert.equal(found('ログインできなくなった'), '会員登録のしかた');
  assert.equal(found('領収書がほしい'), '返品と返金の手続き');
  for (const q of queries) assert.deepEqual(faq.flatMap(title => sharedWords(q, title)), q === '領収書がほしい' ? ['領収書'] : [], q);
});

test('what the lessons say of the map', () => {
  const at = text => sentences.findIndex(s => s.text === text);
  const near = text => { const row = [...similar[at(text)]]; row[at(text)] = -1; return sentences[best(row)].text; };
  assert.equal(near('金魚にえさをあげた'), '晩ごはんに魚を焼いた');
  assert.equal(similar[at('金魚にえさをあげた')][at('晩ごはんに魚を焼いた')], 0.72);
  assert.equal(near('お昼はカレーを食べた'), 'このラーメンはおいしい');
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('similar'), {
    '1-1': 0, '2-1': toVector('温泉旅館で寿司を食べた')[1], '2-2': length([3, 4]), '3-1': dot([1, 2], [3, 4]), '3-2': dot(WANTED.at, CANDIDATES[1].at),
    '4-1': cosine([3, 4], [4, 3]), '4-2': cosine([2, 0], [0, 5]),
  });
});
