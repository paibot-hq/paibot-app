import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import initSqlJs from 'sql.js';
import { judgeSql, lastTable } from '../../lib/sql-judge.ts';
import { APP_CATALOG } from '../../lib/app-catalog.ts';
import { MATH_CATALOG } from '../../lib/math-catalog.ts';
import { AI_DS_CATALOG } from '../ai-ds/catalog.ts';
import { CS_CATALOG } from '../cs/catalog.ts';
import { COURSES, TEXTBOOK_LESSONS, findCourse, lessonsOf } from './catalog.ts';
import { explainError } from './explain-error.ts';
import { OTHER_SHOP, SHOP, SHOP_TABLES } from './shop.ts';

const here = new URL('./', import.meta.url);
const lessons = {};
for (const course of COURSES) {
  lessons[course.id] = {};
  for (const { id } of lessonsOf(course)) lessons[course.id][id] = (await import(new URL(`lessons/${course.id}/${id}.ts`, here))).default;
}
const each = function* () { for (const [course, list] of Object.entries(lessons)) for (const [id, lesson] of Object.entries(list)) yield [`${course}/${id}`, lesson, course]; };
const exercisesOf = lesson => [...lesson.steps.map(step => step.exercise), ...lesson.practice];

test('every lesson of the catalog has its file, and no other file is there', () => {
  for (const course of COURSES) {
    assert.deepEqual(readdirSync(new URL(`lessons/${course.id}/`, here)).map(name => name.replace(/\.ts$/, '')).sort(), lessonsOf(course).map(entry => entry.id).sort());
  }
});

test('every lesson has its parts: three steps with an exercise, three problems, a three-line summary', () => {
  for (const [name, lesson] of each()) {
    assert.ok(lesson.make && lesson.lead.length > 0 && lesson.next, name);
    assert.equal(lesson.steps.length, 3, name);
    assert.equal(lesson.practice.length, 3, name);
    assert.equal(lesson.summary.length, 3, name);
    const exercises = exercisesOf(lesson);
    assert.equal(new Set(exercises.map(e => e.id)).size, exercises.length, `${name}: ids`);
    for (const e of exercises) {
      assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.ok(!/^s\d-\d/.test(e.id), 'the ids of samples');
      assert.ok(e.title && e.task.length && e.answer && e.explain && e.hints.length, `${name}/${e.id}`);
    }
    for (const problem of lesson.practice) assert.ok([1, 2, 3].includes(problem.level));
    for (const block of lesson.steps.flatMap(step => step.blocks)) {
      if (block.guess) assert.equal(block.choices.filter(choice => choice === block.answer).length, 1, `${name}: ${block.guess}`);
    }
  }
});

test('the marks in the text are paired', () => {
  const walk = (value, name, key) => {
    if (typeof value === 'string') {
      if (['code', 'start', 'answer', 'prints', 'fails', 'href', 'id', 'setup'].includes(key)) return;
      assert.equal(value.split('`').length % 2, 1, `${name}: unpaired \` in ${value}`);
      const plain = value.replace(/`[^`]*`/g, '');
      assert.equal(plain.split('**').length % 2, 1, `${name}: unpaired ** in ${value}`);
      assert.ok(!plain.includes('$'), `${name}: $ outside code in ${value}`);
    } else if (Array.isArray(value)) value.forEach(entry => walk(entry, name, key));
    else if (value && typeof value === 'object') for (const [k, entry] of Object.entries(value)) if (!['right', 'wrong', 'check'].includes(k)) walk(entry, name, k);
  };
  for (const [name, lesson] of each()) walk(lesson, name, '');
});

test('the links lead to pages that exist, and the textbook pages and the lessons name each other', () => {
  const books = { math: MATH_CATALOG, 'ai-ds': AI_DS_CATALOG, cs: CS_CATALOG };
  const exists = href => {
    const [, first, unit, item] = href.split('/');
    if (books[first]) return books[first].find(u => u.id === unit)?.items.some(i => i.id === item);
    if (first === 'programming') return lessonsOf(findCourse(unit)).some(entry => entry.id === item);
    if (first === 'workshop') return existsSync(new URL(`../workshop/${unit}.json`, here));
    return APP_CATALOG.some(app => app.href === href);
  };
  for (const [name, lesson] of each()) for (const { href } of lesson.links ?? []) assert.ok(exists(href), `${name}: ${href}`);
  for (const [href, list] of Object.entries(TEXTBOOK_LESSONS)) {
    assert.ok(exists(href), href);
    assert.ok(list.some(([course, id]) => lessons[course][id].links?.some(link => link.href === href)), `no lesson of ${href} links back`);
  }
  for (const course of COURSES) if (course.playground) assert.ok(exists(course.playground.href));
});

const SQL = await initSqlJs();
const open = () => new SQL.Database();
const setups = lesson => [`${SHOP}\n${lesson.setup ?? ''}`, `${OTHER_SHOP}\n${lesson.setup ?? ''}`];
const judge = (lesson, exercise, code) => {
  try {
    // As the page: the code runs first, and only code that runs is judged.
    const db = open();
    try { db.exec(setups(lesson)[0]); db.exec(code); } finally { db.close(); }
    return judgeSql(open, code, { solution: exercise.answer, setups: setups(lesson), order: exercise.check.order, probe: exercise.check.probe });
  } catch (error) { return { ok: false, error: String(error) }; }
};
const text = table => (table?.rows ?? []).map(row => row.map(cell => cell === null ? 'NULL' : String(cell)).join('|')).join('\n');

test('SQL: every sample runs and gives what the text says', () => {
  for (const [id, lesson] of Object.entries(lessons.sql)) for (const block of lesson.steps.flatMap(step => step.blocks)) {
    if (typeof block !== 'object' || !block.code) continue;
    const db = open();
    try {
      db.exec(setups(lesson)[0]);
      const run = () => text(lastTable(db, block.code));
      if (block.fails) { assert.throws(run, error => String(error).includes(block.fails), `${id}: ${block.code}`); continue; }
      let out;
      assert.doesNotThrow(() => { out = run(); }, `${id}: ${block.code}`);
      if (block.prints !== undefined) assert.equal(out, block.prints, `${id}: ${block.code}`);
      else if (block.guess) assert.equal(out, block.answer, `${id}: ${block.code}`);
    } finally { db.close(); }
  }
});

test('SQL: every answer passes on both shops, other right ways too; the starting code and the usual mistakes do not', () => {
  const wrong = [];
  for (const [id, lesson] of Object.entries(lessons.sql)) for (const exercise of exercisesOf(lesson)) {
    const where = `${id}/${exercise.id}`;
    const report = judge(lesson, exercise, exercise.answer);
    if (!report.ok) wrong.push(`${where}: the answer: ${JSON.stringify(report)}`);
    for (const setup of setups(lesson)) {
      const db = open();
      try {
        db.exec(setup);
        const table = lastTable(db, exercise.answer);
        const shown = exercise.check.probe ? lastTable(db, exercise.check.probe) : table;
        if (!shown || shown.rows.length === 0) wrong.push(`${where}: no rows, so nothing is compared`);
      } catch (error) { wrong.push(`${where}: ${error}`); } finally { db.close(); }
    }
    if (exercise.start.trim() && judge(lesson, exercise, exercise.start).ok) wrong.push(`${where}: the starting code passes`);
    for (const code of exercise.right ?? []) { const r = judge(lesson, exercise, code); if (!r.ok) wrong.push(`${where}: a right way does not pass: ${code} ${JSON.stringify(r)}`); }
    for (const code of exercise.wrong ?? []) if (judge(lesson, exercise, code).ok) wrong.push(`${where}: a mistake passes: ${code}`);
  }
  assert.deepEqual(wrong, []);
});

test('SQL: the tables the page shows are the tables the queries run on', () => {
  const db = open();
  db.exec(SHOP);
  for (const table of SHOP_TABLES) {
    const real = lastTable(db, `SELECT * FROM ${table.name}`);
    assert.deepEqual(real, { columns: table.columns.map(([name]) => name), rows: table.rows });
  }
  db.close();
});

test('SQL: the judge accepts columns in any order, and says when only the order of the rows is wrong', () => {
  const check = { solution: 'SELECT name, price FROM products ORDER BY price', setups: [SHOP], order: [1] };
  assert.ok(judgeSql(open, 'SELECT price AS p, name FROM products ORDER BY price', check).ok);
  const report = judgeSql(open, 'SELECT name, price FROM products ORDER BY price DESC', check);
  assert.ok(!report.ok && report.note.includes('並び順'));
  assert.ok(judgeSql(open, 'DELETE FROM products', check).note.includes('SELECT'));
  // Right on the rows of the page only.
  const other = judgeSql(open, "SELECT name FROM products WHERE id = 7", { solution: 'SELECT name FROM products ORDER BY price DESC LIMIT 1', setups: [SHOP, OTHER_SHOP] });
  assert.ok(!other.ok && other.items.length === 2 && other.items[0].ok);
});

test('the errors a beginner meets are explained', () => {
  for (const [course, message, words] of [
    ['python', "NameError: name 'pritn' is not defined", 'pritn'], ['python', "NameError: name 'true' is not defined", 'True'],
    ['python', "SyntaxError: '(' was never closed", '('], ['python', 'IndexError: list index out of range', '長さ'],
    ['python', "KeyError: 'x'", "'x'"], ['sql', 'no such column: nmae (line 1)', 'nmae'], ['sql', 'near "FORM": syntax error (line 2)', 'FORM'],
    ['rust', 'error[E0382]: borrow of moved value: `name`\n --> main.rs:4:15', 'name'], ['rust', "thread 'main' panicked at main.rs:3:\nindex out of bounds: the len is 3 but the index is 3", '長さ'],
  ]) assert.ok(explainError(course, message)?.includes(words), message);
  assert.equal(explainError('python', 'SomethingElse: x'), null);
});

// Python, in the Pyodide the page uses (the same files, from node_modules). NumPy and pandas come from Pyodide's CDN; where that cannot be
// reached the lessons that need them are skipped here (scripts/verify_programming.py checks them with an ordinary Python).
test('Python: every program prints what the text says, and the judge tells right answers from mistakes', async t => {
  const { loadPyodide } = await import('pyodide');
  const py = await loadPyodide();
  py.setStdout({ batched() {} });
  py.setStderr({ batched() {} });
  const load = name => {
    const names = py.globals.get('dict')();
    py.runPython(readFileSync(new URL(name, here), 'utf8'), { globals: names, filename: name });
    return names;
  };
  const judgeNames = load('judge.py'), checker = load('check_lesson.py');
  checker.set('judge_names', judgeNames);
  let packages = true;
  try { await py.loadPackage(['numpy', 'pandas'], { errorCallback() {}, messageCallback() {} }); py.runPython('import numpy, pandas'); } catch { packages = false; }
  const wrong = [], skipped = [];
  for (const [id, lesson] of Object.entries(lessons.python)) {
    const text = JSON.stringify(lesson);
    if (!packages && /import (numpy|pandas)/.test(text)) { skipped.push(id); continue; }
    checker.set('lesson_json', text);
    checker.set('lesson_name', id);
    wrong.push(...JSON.parse(py.runPython('json.dumps(check(judge_names, json.loads(lesson_json), lesson_name))', { globals: checker })));
  }
  if (skipped.length) t.diagnostic(`NumPy and pandas could not be loaded; not checked: ${skipped.join(', ')}`);
  assert.deepEqual(wrong, []);
});
