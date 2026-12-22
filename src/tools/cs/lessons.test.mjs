import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { lessonDemoFile } from '../ai-ds/lesson-demos/ids.ts';
import { findCsItem } from './catalog.ts';

// The lessons and problems as the pages draw them: every $...$ and display formula renders with KaTeX, and the lessons' demos exist.
// Shapes, wording and answers are checked by scripts/verify_cs.py.
const dir = new URL('./lessons/', import.meta.url);
const folders = url => readdirSync(url, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
const lessons = Object.fromEntries(folders(dir).flatMap(unit => readdirSync(new URL(`${unit}/`, dir)).map(name =>
  [`${unit}/${name.slice(0, -5)}`, JSON.parse(readFileSync(new URL(`${unit}/${name}`, dir), 'utf8'))])));
const banks = readdirSync(new URL('./data/', import.meta.url)).flatMap(name => JSON.parse(readFileSync(new URL(`./data/${name}`, import.meta.url), 'utf8')).problems);

const blockTexts = blocks => (blocks ?? []).flatMap(block => [block.caption ?? '', ...(block.table?.flat() ?? [])]);
function* texts(key, lesson) {
  for (const x of [lesson.hook.title, ...lesson.hook.lead]) yield [`${key} hook`, x];
  for (const [n, { heading, paragraphs, blocks, quick }] of lesson.steps.entries()) {
    for (const x of [heading, ...paragraphs, ...blockTexts(blocks), quick.q, quick.answer, quick.why, ...(quick.choices ?? [])]) yield [`${key} steps[${n}]`, x];
  }
  for (const [n, section] of lesson.formal.entries()) {
    for (const x of [section.heading, ...section.paragraphs, ...blockTexts(section.blocks), ...(section.after ?? [])]) yield [`${key} formal[${n}]`, x];
  }
  for (const [n, example] of lesson.examples.entries()) {
    for (const x of [example.prompt, ...blockTexts(example.blocks), ...example.steps, example.answer]) yield [`${key} examples[${n}]`, x];
  }
  for (const x of lesson.summary) yield [`${key} summary`, x];
}

test('every formula in the lessons and the problems renders', () => {
  const errors = [];
  const render = (where, tex, displayMode) => {
    try { katex.renderToString(tex, { throwOnError: true, displayMode, strict: 'ignore' }); } catch (error) { errors.push(`${where}: ${tex}: ${error.message.slice(0, 120)}`); }
  };
  const inline = (where, text) => {
    assert.equal((text.match(/\$/g) ?? []).length % 2, 0, `${where}: unbalanced $ in ${text.slice(0, 40)}`);
    for (const [, tex] of text.matchAll(/\$([^$]+)\$/g)) render(where, tex, false);
  };
  for (const [key, lesson] of Object.entries(lessons)) {
    for (const [where, text] of texts(key, lesson)) inline(where, text);
    for (const [n, section] of lesson.formal.entries()) for (const tex of section.formulas ?? []) render(`${key} formal[${n}]`, tex, true);
  }
  for (const p of banks) for (const text of [p.question, p.explanation, ...p.choices, ...blockTexts(p.blocks)]) inline(p.id, text);
  assert.deepEqual(errors, []);
});

test('every lesson belongs to an item, was reviewed and has all its parts', () => {
  for (const [key, lesson] of Object.entries(lessons)) {
    assert.ok(findCsItem(...key.split('/')), `${key}: no such item`);
    assert.match(lesson.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${key}: only reviewed lessons are kept`);
    assert.ok(lesson.hook && lesson.steps.length >= 3 && lesson.formal.length >= 2 && lesson.examples.length >= 2 && lesson.summary.length === 3, `${key}: hook, steps, formal sections, examples and summary`);
  }
});

test('the lessons\' demos and the demo files name the same demos', () => {
  const used = new Set(Object.values(lessons).flatMap(lesson => lesson.steps.map(step => step.demo?.id).filter(Boolean)));
  const demos = new URL('./lesson-demos/', import.meta.url);
  const made = new Set();
  for (const unit of folders(demos)) {
    for (const file of readdirSync(new URL(`${unit}/`, demos)).filter(name => name.endsWith('.tsx'))) {
      const block = /export const demos: LessonDemos = \{([\s\S]*?)\n\};/.exec(readFileSync(new URL(`${unit}/${file}`, demos), 'utf8'));
      assert.ok(block, `${unit}/${file}: exports \`demos\``);
      for (const [, name] of block[1].matchAll(/^\s*'([^']+)':/gm)) made.add(`${unit}/${file.slice(0, -4)}:${name}`);
    }
  }
  for (const id of used) {
    const at = lessonDemoFile(id);
    assert.ok(at && existsSync(new URL(at.file, demos)), `${id}: no file for this demo`);
  }
  assert.deepEqual([...made].sort(), [...used].sort());
});
