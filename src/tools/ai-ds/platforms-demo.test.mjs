import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, STORES, feedback, mapPhase, place, reduce, score, shuffle, splitWords, transported } from './lesson-demos/dataeng/platforms-math.ts';

test('where-to-store: two cards per box, a wrong placement gives both definitions', () => {
  for (const box of ['oltp', 'dwh', 'mart', 'lake']) assert.equal(CARDS.filter(c => c.answer === box).length, 2, box);
  const ok = place(CARDS[0], 'oltp'), ng = place(CARDS[1], 'mart');
  assert.ok(ok.correct && !ng.correct);
  assert.equal(feedback(ok).length, 1);
  assert.equal(feedback(ng).length, 2);
  assert.match(feedback(ng)[0], /データマート/);
  assert.match(feedback(ng)[1], /DWH/);
  assert.deepEqual(score([ok, ng]), { placed: 2, correct: 1, done: false });
  assert.equal(score(CARDS.map(c => place(c, c.answer))).done, true);
});

test('mapreduce: (犬, 2), (猫, 3), (鳥, 1); the combiner sends 4 pairs instead of 6', () => {
  const docs = ['犬 猫 犬', '猫 鳥 猫'].map(t => splitWords(t).words);
  for (const combiner of [false, true]) {
    const mapped = mapPhase(docs, combiner);
    assert.equal(transported(mapped), combiner ? 4 : 6);
    assert.deepEqual(reduce(shuffle(mapped)), [{ key: '犬', total: 2 }, { key: '猫', total: 3 }, { key: '鳥', total: 1 }]);
  }
  assert.deepEqual(shuffle(mapPhase(docs, false)).find(b => b.key === '猫').pairs.map(p => p.node), [0, 1, 1], '猫 from both nodes');
});

test('mapreduce: spaces, the 20-word limit and empty input', () => {
  assert.deepEqual(splitWords('  犬　猫  犬 ').words, ['犬', '猫', '犬'], 'full-width space too');
  const long = splitWords(Array.from({ length: 25 }, (_, i) => `w${i}`).join(' '));
  assert.equal(long.words.length, 20);
  assert.equal(long.dropped, 5);
  assert.deepEqual(splitWords('').words, []);
  assert.deepEqual(reduce(shuffle(mapPhase([[], []], true))), []);
});

test('where-to-store in English and Chinese: no Japanese left in the cards, boxes and feedback', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    for (const c of CARDS) assert.ok(!bad.test(c.text[lang]), c.text[lang]);
    for (const s of STORES) assert.ok(!bad.test(s.name[lang] + s.def[lang]), s.name[lang]);
    for (const c of CARDS) for (const box of ['oltp', 'dwh', 'mart', 'lake']) {
      const lines = feedback(place(c, box), lang);
      assert.equal(lines.length, c.answer === box ? 1 : 2);
      for (const line of lines) assert.ok(!bad.test(line), line);
    }
    assert.match(feedback(place(CARDS[1], 'mart'), lang)[1], /DWH/);
  }
  assert.equal(feedback(place(CARDS[0], 'oltp')).join(), feedback(place(CARDS[0], 'oltp'), 'ja').join(), 'Japanese by default');
  assert.equal(CARDS[1].text.ja.includes('5'), CARDS[1].text.en.includes('5'), 'the number kept');
});
