import assert from 'node:assert/strict';
import test from 'node:test';
import { MEMBERS, SEGMENTATIONS, classify, memberText, needed, sales, salesMan } from './lesson-demos/business/problem-definition-math.ts';

test('mece-check: overlaps and leaks of the four splits', () => {
  assert.equal(MEMBERS.length, 12);
  assert.ok(MEMBERS.some(m => m.job === '学生' && m.age >= 20 && m.age < 30), 'a student in their 20s');
  assert.ok(MEMBERS.some(m => m.job === '自営業' && m.age >= 40 && m.age < 50), 'a self-employed member in their 40s');
  const got = Object.fromEntries(SEGMENTATIONS.map(s => { const c = classify(s); return [s.id, [c.overlap, c.leak, c.mece]]; }));
  assert.deepEqual(got, { age3: [0, 0, true], job: [3, 5, false], decade: [0, 4, false], area: [2, 6, false] });
  for (const s of SEGMENTATIONS) assert.equal(classify(s).mece, s.mece, `${s.label.ja}: the answer key`);
});

test('kpi-tree: sales and what reaches the target', () => {
  const k = { visitors: 50000, rate: 2.0, price: 6000 };
  assert.equal(sales(k), 6000000);
  assert.equal(salesMan(k).toFixed(1), '600.0');
  const n = needed(k, 750);
  assert.equal(n.times.toFixed(3), '1.250');
  assert.ok(Math.abs(n.value.rate - 2.5) < 1e-9 && Math.abs(n.value.visitors - 62500) < 1e-6 && Math.abs(n.value.price - 7500) < 1e-6);
  assert.deepEqual(n.inRange, { visitors: true, rate: true, price: true });
  assert.ok(Math.abs(sales({ ...k, rate: 2.4 }) / sales(k) - 1.2) < 1e-12, 'the lesson\'s check: 1.2 times');
  const far = needed(k, 1400); // 2.33 times
  assert.deepEqual(far.inRange, { visitors: false, rate: true, price: true });
  assert.deepEqual(needed(k, 3000).inRange, { visitors: false, rate: false, price: false });
  assert.equal(needed(k, 0), null);
  assert.equal(needed(k, Number.NaN), null);
});

test('mece-check: the members and splits in English and Chinese', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  assert.equal(memberText(MEMBERS[0]), '22歳 学生 東京');
  assert.equal(memberText(MEMBERS[0], 'en'), '22, student, Tokyo');
  assert.equal(memberText(MEMBERS[0], 'zh'), '22岁 学生 东京');
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    for (const m of MEMBERS) {
      const text = memberText(m, lang);
      assert.ok(!bad.test(text) && text.startsWith(String(m.age)), `${lang}: ${text}`);
    }
    for (const s of SEGMENTATIONS) for (const text of [s.label[lang], ...s.boxes.map(b => b.label[lang])]) assert.ok(text && !bad.test(text), `${lang}: ${text}`);
  }
});
