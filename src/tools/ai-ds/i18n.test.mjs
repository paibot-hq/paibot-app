// Every lesson and problem of the AI・DS book has its English and Chinese translation (i18n/<locale>/), in the same shape as the
// Japanese, because the English and Chinese pages are in search results (catalog.ts) and would otherwise show Japanese text.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const here = new URL('.', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const lessons = read('lessons.json');
const units = readdirSync(new URL('data/', here)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const kana = /[\u3040-\u30ff]/;

// Same keys and array lengths, the same demo ids and the same numbers; strings may differ. A demo's spec and an example's check
// are for the book's checks, which no page shows (lib/practice.ts), so the translations leave them out.
function sameShape(ja, other, where) {
  if (typeof ja === 'string') return assert.equal(typeof other, 'string', where);
  if (ja === null || typeof ja !== 'object') return assert.deepEqual(other, ja, where);
  assert.equal(Array.isArray(other), Array.isArray(ja), where);
  if (Array.isArray(ja)) {
    assert.equal(other.length, ja.length, `${where}: length`);
    return ja.forEach((value, i) => sameShape(value, other[i], `${where}[${i}]`));
  }
  // A translated section says with `back` whether it opens by tying back to the つかむ layer, which a Japanese one shows by
  // starting with 「さっき」 (components/practice/lesson.tsx).
  assert.deepEqual(Object.keys(other).filter(key => key !== 'back').sort(), Object.keys(ja).filter(key => key !== 'check').sort(), `${where}: keys`);
  if ('back' in other) assert.equal(other.back, (ja.paragraphs?.[0] ?? '').startsWith('さっき'), `${where}.back`);
  for (const [key, value] of Object.entries(ja)) {
    if (key === 'check') continue;
    if (key === 'demo') assert.equal(other[key]?.id, value?.id, `${where}.demo`);
    else sameShape(value, other[key], `${where}.${key}`);
  }
}

function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') Object.values(value).forEach(v => strings(v, out));
  return out;
}

for (const locale of ['en', 'zh']) {
  test(`every lesson has its ${locale} translation`, () => {
    for (const [key, lesson] of Object.entries(lessons)) {
      const translated = read(`i18n/${locale}/lessons/${key.split('/')[0]}.json`)[key];
      assert.ok(translated, `${locale} ${key}: missing`);
      sameShape({ ...lesson, reviewedAt: null }, { ...translated, reviewedAt: null }, `${locale} ${key}`);
      for (const text of strings(translated)) assert.doesNotMatch(text, kana, `${locale} ${key}: Japanese left`);
    }
  });

  test(`every problem has its ${locale} translation`, () => {
    for (const unit of units) {
      const translated = read(`i18n/${locale}/problems/${unit}.json`);
      for (const problem of read(`data/${unit}.json`).problems) {
        const t = translated[problem.id];
        assert.ok(t && t.question && t.explanation, `${locale} ${problem.id}: missing`);
        assert.equal(t.choices?.length, problem.choices.length, `${locale} ${problem.id}: choices`);
        for (const text of strings(t)) assert.doesNotMatch(text, kana, `${locale} ${problem.id}: Japanese left`);
      }
    }
  });
}
