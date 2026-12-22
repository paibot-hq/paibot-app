import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { findAiDsItem } from '../ai-ds/catalog.ts';
import { MATH_CATALOG } from '../../lib/math-catalog.ts';

const { exams, problems } = JSON.parse(readFileSync(new URL('./problems.json', import.meta.url), 'utf8'));
const LABELS = ['ア', 'イ', 'ウ', 'エ'];
const find = id => problems.find(problem => problem.id === id);
const texts = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];

// Read off IPA's answer sheets (exams[].answers) on 2026-12-22.
const OFFICIAL = {
  'h30a-03': 'ア', 'r08-18': 'ア', 'h30h-03': 'ウ', 'h31h-04': 'ウ', 'r01a-73': 'ウ',
  'r07-01': 'エ', 'r08-03': 'イ', 'r07-17': 'イ', 'r07-16': 'エ', 'r08-04': 'イ',
  'r06-15': 'エ', 'r07-06': 'ウ', 'r08-07': 'エ', 'r08-09': 'ウ', 'r06-19': 'エ',
  'r08-01': 'イ', 'r01a-06': 'ウ', 'h30h-02': 'エ', 'r01a-05': 'ア', 'h31h-03': 'エ',
};

test('the twenty questions carry the answers of the official answer sheets', () => {
  assert.deepEqual(Object.fromEntries(problems.map(problem => [problem.id, problem.answer])), OFFICIAL);
});

test('every question has four choices, an explanation for each or worked steps, and a source at IPA', () => {
  for (const { id, exam, number, choices, explanation, body, changes } of problems) {
    assert.equal(id, `${exam}-${String(number).padStart(2, '0')}`);
    assert.equal(new Set(choices).size, 4, id);
    assert.ok(explanation.point, id);
    assert.ok(explanation.why ? explanation.why.length === 4 && explanation.why.every(Boolean) : explanation.steps?.length > 1, id);
    // A figure is drawn again, which IPA asks to say.
    if (body.some(block => block.kind === 'figure')) assert.match(changes ?? '', /図/, id);
    for (const block of body) if (block.kind === 'table') for (const row of block.rows) assert.equal(row.length, block.head.length, id);
  }
  for (const { name, questions, answers } of Object.values(exams)) {
    assert.match(name, /基本情報技術者試験/);
    for (const url of [questions, answers]) assert.ok(url.startsWith('https://www.ipa.go.jp/shiken/mondai-kaiotu/') && url.endsWith('.pdf'));
  }
});

test('every question leads to an existing lesson', () => {
  for (const { id, lesson } of problems) {
    const [, book, unit, item] = lesson.split('/');
    if (book === 'math') assert.ok(MATH_CATALOG.find(entry => entry.id === unit)?.items.some(entry => entry.id === item), id);
    else assert.ok(book === 'ai-ds' && findAiDsItem(unit, item), id);
  }
});

test('the calculations give the official answers', () => {
  const chosen = id => find(id).choices[LABELS.indexOf(find(id).answer)];
  let equal = 0;
  for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) if (a - b === 0) equal++;
  assert.equal(chosen('r01a-06'), `$\\frac{1}{${100 / equal}}$`);
  const routes = (right, up) => right === 0 || up === 0 ? 1 : routes(right - 1, up) + routes(right, up - 1);
  assert.equal(chosen('h30h-02'), String(routes(2, 2) * routes(3, 2)));
  const possible = [];
  for (const q of [false, true]) for (const r of [false, true]) if ((!true || q) && (!q || r)) possible.push([q, r]);
  assert.deepEqual(possible, [[true, true]]);
  assert.equal(chosen('h31h-03'), '$Q$ は真，$R$ は真');
});

test('every formula renders', () => {
  for (const text of texts(problems)) {
    const parts = text.split('$');
    assert.equal(parts.length % 2, 1, `unbalanced $ in ${text}`);
    for (let at = 1; at < parts.length; at += 2) katex.renderToString(parts[at], { throwOnError: true, strict: 'ignore' });
  }
});
