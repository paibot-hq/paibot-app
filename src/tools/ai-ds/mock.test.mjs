import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { findAiDsItem } from './catalog.ts';
import { MOCK_AREAS, MOCK_IDS, MOCK_KINDS, MOCK_SIZE } from './mock/catalog.ts';
import { EMPTY_STATE, newRun, parseState } from './mock/progress.ts';

// The answers themselves are checked where the problems are written: scripts/ai-ds-mock/build.py.
const { mocks } = JSON.parse(readFileSync(new URL('./mock/problems.json', import.meta.url), 'utf8'));

test('each mock is thirty problems, half calculation and half code, over the areas of the syllabus', () => {
  assert.deepEqual(mocks.map(mock => mock.id), [...MOCK_IDS]);
  const ids = new Set();
  for (const { id, problems } of mocks) {
    assert.equal(problems.length, MOCK_SIZE, id);
    for (const kind of Object.keys(MOCK_KINDS)) assert.equal(problems.filter(p => p.kind === kind).length, MOCK_SIZE / 2, `${id}: ${kind}`);
    for (const area of Object.keys(MOCK_AREAS)) assert.ok(problems.some(p => p.area === area), `${id}: nothing on ${area}`);
    for (const answer of [0, 1, 2, 3]) assert.ok(problems.filter(p => p.answerIndex === answer).length >= 4, `${id}: choice ${answer + 1} is hardly ever right`);
    for (const p of problems) { assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id); }
  }
});

test('every problem has four choices, a reason for each, a lesson that exists and, for code, one blank', () => {
  for (const p of mocks.flatMap(mock => mock.problems)) {
    assert.equal(new Set(p.choices).size, 4, p.id);
    assert.ok([0, 1, 2, 3].includes(p.answerIndex), p.id);
    assert.equal(p.explanation.why.length, 4, p.id);
    assert.ok(p.explanation.why.every(Boolean) && p.explanation.point && p.explanation.steps.length >= 2, `${p.id}: explanation`);
    const [unit, item] = p.lesson.split('/');
    assert.ok(findAiDsItem(unit, item), `${p.id}: no lesson ${p.lesson}`);
    const code = p.body.filter(block => block.kind === 'code').map(block => block.text).join('\n');
    assert.equal(code.split('【あ】').length - 1, p.kind === 'code' ? 1 : 0, `${p.id}: blanks`);
    assert.ok(code.split('\n').every(line => line.length <= 78), `${p.id}: a line too long for a phone`);
  }
});

test('every formula renders', () => {
  const texts = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
  for (const p of mocks.flatMap(mock => mock.problems)) {
    const prose = [...p.body.filter(block => block.kind !== 'code'), ...(p.kind === 'calc' ? p.choices : []), p.explanation];
    for (const text of texts(prose)) {
      const parts = text.split('$');
      assert.ok(parts.length % 2 === 1, `${p.id}: unbalanced $ in ${text}`);
      parts.forEach((tex, at) => { if (at % 2 === 1) assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'error' }), `${p.id}: ${tex}`); });
    }
  }
});

test('a stored run comes back as it was, and anything else is dropped', () => {
  const run = { ...newRun('exam', [0, 4, 7]), at: 2, seconds: 61, flags: [4] };
  run.answers[4] = 3;
  assert.deepEqual(parseState(JSON.stringify({ run, result: null })), { run, result: null });
  for (const text of [null, '', '{', '[]', '"x"', '{"run":1}']) assert.deepEqual(parseState(text), EMPTY_STATE, String(text));
  assert.equal(parseState(JSON.stringify({ run: { ...run, at: 3 }, result: null })).run, null);
  assert.equal(parseState(JSON.stringify({ run: { ...run, answers: [9] }, result: null })).run, null);
  assert.equal(parseState(JSON.stringify({ run: null, result: { mode: 'exam', answers: run.answers, seconds: -1 } })).result, null);
});
