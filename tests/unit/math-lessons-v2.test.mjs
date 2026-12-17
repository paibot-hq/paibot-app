import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { drawingCheck } from '../../scripts/lib/math-lesson-check.mjs';
import { shapeProblems } from '../../scripts/math-lessons-v2.mjs';
import { mathLessonDemoId } from '../../src/components/math-lesson-demos/ids.ts';
import { MATH_CATALOG } from '../../src/lib/math-catalog.ts';
import { lessonMarker } from '../../src/lib/practice.ts';
import { lessonDemoFile } from '../../src/tools/ai-ds/lesson-demos/ids.ts';

// The two-layer math lessons as the item pages get them (src/data/lessons-v2/<locale>/<unit>.json, built by
// scripts/math-lessons-v2.mjs): the same items and shape in ja, en and zh, every TeX rendering, every figure drawable,
// every demo id one the page knows.
const LOCALES = ['ja', 'en', 'zh'];
const dir = new URL('../../src/data/lessons-v2/', import.meta.url);
const read = (locale, file) => JSON.parse(readFileSync(new URL(`${locale}/${file}`, dir), 'utf8'));
const files = Object.fromEntries(LOCALES.map(locale => [locale, readdirSync(new URL(`${locale}/`, dir)).filter(name => name.endsWith('.json')).sort()]));
const lessons = Object.fromEntries(LOCALES.map(locale => [locale, Object.assign({}, ...files[locale].map(file => read(locale, file)))]));
const keys = Object.keys(lessons.ja);

test('every language has the same units and items, each a learning item in its unit\'s file', () => {
  const items = new Set(MATH_CATALOG.flatMap(unit => unit.items.map(item => `${unit.id}/${item.id}`)));
  assert.ok(keys.length > 0);
  for (const locale of LOCALES) {
    assert.deepEqual(files[locale], files.ja, `${locale}: the same unit files`);
    assert.deepEqual(Object.keys(lessons[locale]).sort(), [...keys].sort(), `${locale}: the same items`);
    for (const file of files[locale]) {
      for (const key of Object.keys(read(locale, file))) assert.equal(`${key.split('/')[0]}.json`, file, `${locale} ${key} is in its unit's file`);
    }
  }
  for (const key of keys) assert.ok(items.has(key), `${key} is not a learning item`);
});

test('the translations have the ja lesson\'s shape: steps, choices and where the answer is, demos, figures, formulas', () => {
  const problems = keys.flatMap(key => shapeProblems(key, Object.fromEntries(LOCALES.map(locale => [locale, lessons[locale][key]]))));
  assert.deepEqual(problems, []);
  for (const key of keys) {
    for (const locale of LOCALES) {
      const lesson = lessons[locale][key];
      assert.match(lesson.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${locale} ${key}: reviewedAt`);
      assert.equal(lesson.summary.length, 3, `${locale} ${key}: three lines of summary`);
    }
  }
});

test('the page gets only what it shows: no demo spec, no example check or formula', () => {
  for (const locale of LOCALES) for (const [key, lesson] of Object.entries(lessons[locale])) {
    for (const step of lesson.steps) if (step.demo) assert.deepEqual(Object.keys(step.demo), ['id'], `${locale} ${key}`);
    for (const example of lesson.examples) assert.equal(['check', 'formula'].filter(name => name in example).length, 0, `${locale} ${key}`);
  }
});

test('the marks of the きっちり layer are the page\'s, in the same paragraphs in every language, and so is `back`', () => {
  const marks = { ja: 0, en: 0, zh: 0 };
  for (const key of keys) {
    lessons.ja[key].formal.forEach((section, n) => {
      for (const part of ['paragraphs', 'after']) {
        (section[part] ?? []).forEach((text, at) => {
          const kind = lessonMarker(text)?.kind ?? null;
          for (const locale of LOCALES) {
            const other = lessonMarker(lessons[locale][key].formal[n][part][at])?.kind ?? null;
            assert.equal(other, kind, `${locale} ${key} formal[${n}].${part}[${at}]`);
            if (other) marks[locale]++;
          }
        });
      }
      for (const locale of LOCALES) assert.equal(lessons[locale][key].formal[n].back, section.back, `${locale} ${key} formal[${n}].back`);
      assert.equal(Boolean(section.back), section.paragraphs[0]?.startsWith('さっき') ?? false, `${key} formal[${n}]: back where the ja says さっき`);
    });
  }
  assert.ok(marks.ja > 0 && marks.en === marks.ja && marks.zh === marks.ja);
});

function* texts(lesson) {
  yield ['hook', lesson.hook.title];
  for (const x of lesson.hook.lead) yield ['hook', x];
  for (const [n, step] of lesson.steps.entries()) {
    const where = `steps[${n}]`;
    yield [where, step.heading];
    for (const x of step.paragraphs) yield [where, x];
    const { q, choices, answer, why } = step.quick;
    for (const x of [q, answer, why, ...(choices ?? [])]) yield [where, x];
    for (const figure of step.figures ?? []) yield [`${where}.figures`, figure.caption];
  }
  for (const [n, section] of lesson.formal.entries()) {
    const where = `formal[${n}]`;
    for (const x of [section.heading, ...section.paragraphs, ...(section.after ?? [])]) yield [where, x];
    for (const figure of section.figures ?? []) yield [`${where}.figures`, figure.caption];
  }
  for (const [n, example] of lesson.examples.entries()) {
    const where = `examples[${n}]`;
    for (const x of [example.prompt, ...example.steps, example.answer]) yield [where, x];
    if (example.figure) yield [`${where}.figure`, example.figure.caption];
  }
  for (const x of lesson.summary) yield ['summary', x];
}

test('every $...$ in the text and every display formula renders with KaTeX', () => {
  const errors = [];
  const render = (where, tex, displayMode) => {
    try { katex.renderToString(tex, { throwOnError: true, displayMode, strict: 'ignore' }); } catch (error) { errors.push(`${where}: ${tex}: ${error.message.slice(0, 100)}`); }
  };
  for (const locale of LOCALES) for (const [key, lesson] of Object.entries(lessons[locale])) {
    for (const [where, text] of texts(lesson)) {
      if (typeof text !== 'string' || !text.trim()) { errors.push(`${locale} ${key} ${where}: empty text`); continue; }
      if ((text.match(/\$/g) ?? []).length % 2) { errors.push(`${locale} ${key} ${where}: unbalanced $ in ${text.slice(0, 50)}`); continue; }
      for (const [, tex] of text.matchAll(/\$([^$]+)\$/g)) render(`${locale} ${key} ${where}`, tex, false);
    }
    for (const [n, section] of lesson.formal.entries()) for (const tex of section.formulas ?? []) render(`${locale} ${key} formal[${n}]`, tex, true);
  }
  assert.deepEqual(errors, []);
});

test('a quick check with choices has its answer among them; one without has a number for an answer', () => {
  for (const locale of LOCALES) for (const [key, lesson] of Object.entries(lessons[locale])) {
    for (const [n, step] of lesson.steps.entries()) {
      const { choices, answer } = step.quick;
      if (choices) {
        assert.ok(choices.includes(answer), `${locale} ${key} steps[${n}]: the answer is one of the choices`);
        assert.equal(new Set(choices).size, choices.length, `${locale} ${key} steps[${n}]: the choices differ`);
      } else assert.match(answer, /^-?[\d.,/]+%?$/, `${locale} ${key} steps[${n}]: a typed answer is a number (the page compares it as one)`);
    }
  }
});

test('every figure can be drawn (a shape from its numbers, a graph inside its window)', () => {
  const errors = [];
  let count = 0;
  for (const key of keys) {
    const lesson = lessons.ja[key];
    const figures = [
      ...lesson.steps.flatMap((step, n) => (step.figures ?? []).map((figure, at) => [`steps[${n}].figures[${at}]`, figure])),
      ...lesson.formal.flatMap((section, n) => (section.figures ?? []).map((figure, at) => [`formal[${n}].figures[${at}]`, figure])),
      ...lesson.examples.flatMap((example, n) => example.figure ? [[`examples[${n}].figure`, example.figure]] : []),
    ];
    for (const [where, figure] of figures) {
      count++;
      try { drawingCheck(figure); } catch (error) { errors.push(`${key} ${where}: ${error.message}`); }
    }
  }
  assert.deepEqual(errors, []);
  assert.ok(count > 0);
});

// The ai-ds demos a math lesson borrows: its lesson demos (`demos` of lesson-demos/<unit>/<item>.tsx) and its item demos
// (`case '<unit>/<item>'` in demos/*.tsx).
const aiDs = new URL('../../src/tools/ai-ds/', import.meta.url);
const aiDsSiteDemos = new Set(readdirSync(new URL('demos/', aiDs)).filter(name => name.endsWith('.tsx'))
  .flatMap(name => [...readFileSync(new URL(`demos/${name}`, aiDs), 'utf8').matchAll(/case '([a-z0-9-]+\/[a-z0-9-]+)':/g)].map(match => match[1])));
const demoNames = file => {
  if (!existsSync(file)) return new Set();
  const block = /export const demos: LessonDemos = \{([\s\S]*?)\n\};/.exec(readFileSync(file, 'utf8'));
  return new Set(block ? [...block[1].matchAll(/^\s*'([^']+)':/gm)].map(match => match[1]) : []);
};

test('every demo id is one the page knows; every borrowed ai-ds demo exists', () => {
  const ids = new Set(keys.flatMap(key => lessons.ja[key].steps.map(step => step.demo?.id).filter(Boolean)));
  for (const id of ids) {
    const at = mathLessonDemoId(id);
    assert.ok(at, `${id}: not a demo id`);
    if (at.kind !== 'ai-ds') continue;
    if (at.id.startsWith('site:')) { assert.ok(aiDsSiteDemos.has(at.id.slice(5)), `${id}: no such ai-ds item demo`); continue; }
    const file = lessonDemoFile(at.id);
    assert.ok(file, `${id}: not an ai-ds demo id`);
    assert.ok(demoNames(new URL(`lesson-demos/${file.file.slice(2)}`, aiDs)).has(file.name), `${id}: no such ai-ds lesson demo`);
  }
});

test('every math lesson demo written is one the lessons use, in its own item\'s file', () => {
  const used = new Set(keys.flatMap(key => lessons.ja[key].steps.map(step => step.demo?.id).filter(Boolean)));
  const demoDir = new URL('../../src/components/math-lesson-demos/', import.meta.url);
  for (const unit of readdirSync(demoDir, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
    for (const file of readdirSync(new URL(`${unit.name}/`, demoDir)).filter(name => name.endsWith('.tsx'))) {
      const names = demoNames(new URL(`${unit.name}/${file}`, demoDir));
      assert.ok(names.size > 0, `${unit.name}/${file}: exports \`demos\``);
      for (const name of names) assert.ok(used.has(`${unit.name}/${file.slice(0, -4)}:${name}`), `${unit.name}/${file.slice(0, -4)}:${name} is not a demo of any lesson step`);
    }
  }
  assert.deepEqual(mathLessonDemoId('series/taylor:approx'), { kind: 'math', file: './series/taylor.tsx', name: 'approx' });
  assert.deepEqual(mathLessonDemoId('ai-ds:site:linalg/matrices'), { kind: 'ai-ds', id: 'site:linalg/matrices' });
  assert.equal(mathLessonDemoId('taylor'), null);
});
