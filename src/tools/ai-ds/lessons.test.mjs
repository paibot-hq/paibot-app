import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';

// The lessons' text as the item page draws it: every $...$ in running text and every display formula renders with KaTeX
// (src/components/math-text.tsx, math-tex.tsx). Their shape, wording and worked examples are checked by scripts/verify_ds.py.
const lessons = JSON.parse(readFileSync(new URL('./lessons.json', import.meta.url), 'utf8'));

function* texts(key, lesson) {
  yield [`${key} hook`, lesson.hook.title];
  for (const x of lesson.hook.lead) yield [`${key} hook`, x];
  for (const [n, step] of lesson.steps.entries()) {
    const where = `${key} steps[${n}]`;
    yield [where, step.heading];
    for (const x of step.paragraphs) yield [where, x];
    const { q, choices, answer, why } = step.quick;
    for (const x of [q, answer, why, ...(choices ?? [])]) yield [where, x];
  }
  for (const [n, section] of lesson.formal.entries()) {
    const where = `${key} formal[${n}]`;
    for (const x of [section.heading, ...section.paragraphs, ...(section.after ?? [])]) yield [where, x];
  }
  for (const [n, example] of lesson.examples.entries()) {
    for (const x of [example.prompt, ...example.steps, example.answer]) yield [`${key} examples[${n}]`, x];
  }
  for (const x of lesson.summary) yield [`${key} summary`, x];
}

function render(tex, displayMode) {
  katex.renderToString(tex, { throwOnError: true, displayMode, strict: 'ignore' });
}

test('every formula in the lessons renders', () => {
  const errors = [];
  for (const [key, lesson] of Object.entries(lessons)) {
    for (const [where, text] of texts(key, lesson)) {
      assert.equal((text.match(/\$/g) ?? []).length % 2, 0, `${where}: unbalanced $ in ${text.slice(0, 40)}`);
      for (const [, tex] of text.matchAll(/\$([^$]+)\$/g)) {
        try { render(tex, false); } catch (error) { errors.push(`${where}: ${tex}: ${error.message.slice(0, 120)}`); }
      }
    }
    for (const [n, section] of lesson.formal.entries()) {
      for (const tex of section.formulas ?? []) {
        try { render(tex, true); } catch (error) { errors.push(`${key} formal[${n}]: ${tex}: ${error.message.slice(0, 120)}`); }
      }
    }
  }
  assert.deepEqual(errors, []);
});

test('a quick check with choices has its answer among them; one without has a number for an answer', () => {
  for (const [key, lesson] of Object.entries(lessons)) {
    for (const [n, step] of lesson.steps.entries()) {
      const { choices, answer } = step.quick;
      if (choices) assert.ok(choices.includes(answer), `${key} steps[${n}]: the answer is one of the choices`);
      else assert.match(answer, /^-?[\d.,/]+%?$/, `${key} steps[${n}]: a typed answer is a number (the page compares it as one)`);
    }
  }
});
