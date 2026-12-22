// The JavaScript and TypeScript lessons (programming.test.mjs checks the shape of every course): every program runs as in the learner's
// browser, prints what the text says, and the judge tells right answers from mistakes.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript5';
import { judgeJs, replaceValues, runOnce, same, sameText } from '../../lib/js-judge.ts';
import { errorLine, errorText } from '../../lib/js-program.ts';
import { PageDocument } from '../../lib/mini-dom.ts';
import { LESSON_GLOBALS, typeChecker } from '../code-runner/ts-check.ts';
import { explainError } from './explain-error.ts';
import { practiceFetch } from './practice-server.ts';
import { typeItem } from './type-item.ts';

const here = new URL('./', import.meta.url);
const only = process.env.LESSONS?.split(',');
const read = async course => {
  const list = [];
  for (const name of readdirSync(new URL(`lessons/${course}/`, here)).sort()) {
    const id = name.replace(/\.ts$/, '');
    if (!only || only.includes(id)) list.push([`${course}/${id}`, (await import(new URL(`lessons/${course}/${name}`, here))).default]);
  }
  return list;
};
const LIB = new URL('../../../node_modules/typescript5/lib/', import.meta.url);
const libs = Object.fromEntries(readdirSync(LIB).filter(name => /^lib\.(es|decorators).*\.d\.ts$/.test(name)).map(name => [name, readFileSync(new URL(name, LIB), 'utf8')]));
const types = typeChecker(ts, libs, LESSON_GLOBALS);

const print = run => run.out.trimEnd();
async function sample(name, block, typed) {
  const wrong = [], where = `${name}: ${JSON.stringify(block.code.slice(0, 70))}`;
  const problems = typed ? types.problems(block.code) : [];
  const run = await runOnce(typed ? types.compile(block.code).js : block.code, { page: block.page, visits: block.visits }, practiceFetch);
  const error = run.error === undefined ? null : errorText(run.error);
  const failed = [...problems.map(problem => problem.text), ...(error ? [error] : [])];
  if (block.guess) {
    if (block.prints === undefined && !(failed.length && block.answer.startsWith('エラー')) && (print(run) !== block.answer || failed.length)) wrong.push(`${where} gives ${JSON.stringify(print(run))} ${failed.join(' / ')}, not the answer ${JSON.stringify(block.answer)}`);
  } else if (block.fails) { if (!failed.some(text => text.includes(block.fails))) wrong.push(`${where} should fail with ${block.fails}, got ${JSON.stringify(failed)}`); }
  else if (failed.length) wrong.push(`${where} fails: ${failed.join(' / ')}`);
  if (block.prints !== undefined && print(run) !== block.prints) wrong.push(`${where} prints ${JSON.stringify(print(run))}, not ${JSON.stringify(block.prints)}`);
  if (block.page !== undefined && !block.fails && !block.guess) {
    const last = run.looks.at(-1).look;
    if (block.look === undefined ? !block.prints : !last.includes(block.look)) wrong.push(`${where}: the page is\n${last}\nnot with ${block.look}`);
    for (const { look } of run.looks) if (look.startsWith('（')) wrong.push(`${where}: ${look}`);
  }
  return wrong;
}
async function judge(exercise, code, typed) {
  const { answer: solution, check: { out, tests, set, visits, types: snippets }, page } = exercise;
  let js = code;
  const items = [];
  if (typed) {
    const problems = types.problems(code);
    if (problems.length) return { ok: false, error: problems.map(problem => problem.text).join(' / '), items };
    js = types.compile(code).js;
    const ok = snippets?.ok ?? [], no = snippets?.no ?? [];
    if (ok.length + no.length) items.push(...types.snippets(code, [...ok, ...no]).map((snippet, at) => typeItem(snippet, at < ok.length)));
  }
  const spec = { solution: typed ? types.compile(solution).js : solution, out, tests, set, visits, page };
  // As the page: the code runs first, and only code that runs is judged.
  const run = await runOnce(js, { page }, practiceFetch);
  if (run.error !== undefined) return { ok: false, error: errorText(run.error), items };
  const report = await judgeJs(js, spec, practiceFetch);
  return { ...report, ok: report.ok && items.every(item => item.ok), items: [...report.items, ...items] };
}
async function exercise(name, one, typed) {
  const wrong = [], where = `${name}/${one.id}`;
  const report = await judge(one, one.answer, typed);
  for (const test of one.check.tests ?? []) if (test.startsWith('(') && !test.includes(' // ')) wrong.push(`${where}: no words for ${test}`);
  const { out, tests = [], set = [], visits = [], types: snippets } = one.check;
  if (!report.ok) wrong.push(`${where}: the answer does not pass: ${JSON.stringify(report)}`);
  else if (report.items.length !== Number(Boolean(out)) + tests.length + set.length + (one.page === undefined ? 0 : 1 + visits.length) + (snippets?.ok?.length ?? 0) + (snippets?.no?.length ?? 0)) wrong.push(`${where}: a check was left out`);
  for (const item of report.items ?? []) {
    if (item.got.text === '（何も出ていない）' && !one.quiet && !set.length) wrong.push(`${where}: ${item.label} compares nothing`);
    if (/エラー: |Error: |（.*見つからない/.test(item.got.text) && !/catch|エラー/.test(item.label + one.answer) && !item.label.startsWith('型の確認')) wrong.push(`${where}: ${item.label} gives ${item.got.text}`);
  }
  if ((await judge(one, one.start, typed)).ok) wrong.push(`${where}: the starting code passes`);
  for (const code of one.right ?? []) { const r = await judge(one, code, typed); if (!r.ok) wrong.push(`${where}: a right way does not pass: ${code}\n${JSON.stringify(r)}`); }
  for (const code of one.wrong ?? []) if ((await judge(one, code, typed)).ok) wrong.push(`${where}: a mistake passes: ${code}`);
  return wrong;
}
for (const [course, name] of [['javascript', 'JavaScript'], ['typescript', 'TypeScript']]) {
  test(`${name}: every program prints what the text says, and the judge tells right answers from mistakes`, async () => {
    const wrong = [];
    for (const [id, lesson] of await read(course)) {
      for (const [at, step] of lesson.steps.entries()) for (const block of step.blocks) if (block.code) wrong.push(...await sample(`${id} step ${at + 1}`, block, course === 'typescript'));
      for (const one of [...lesson.steps.map(step => step.exercise), ...lesson.practice]) wrong.push(...await exercise(id, one, course === 'typescript'));
    }
    assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
  });
}

test('the judge: what is the same, and values given at the top', () => {
  assert.ok(same({ a: 1, b: [0.1 + 0.2] }, { b: [0.3], a: 1, c: undefined }));
  assert.ok(!same([1, 2], [2, 1]) && !same('1', 1) && !same(null, undefined) && !same({}, []) && !same({ a: 1 }, {}) && !same(0, -Infinity) && same(NaN, NaN));
  assert.ok(sameText('合計 3000円\n', '合計　3000円') && sameText('0.3', '0.30000000000000004') && !sameText('1\n2', '1 2'));
  assert.equal(replaceValues('const a = 1; // はじめの値\nlet b = [1, 2];\nconsole.log(a);', { a: '5', b: '[]' }), 'const a = 5;\nlet b = [];\nconsole.log(a);');
  assert.equal(replaceValues('const a = 1; const b = 2;', { a: '5' }), null);
  assert.equal(replaceValues('const list = [\n  1,\n];', { list: '[]' }), null);
  assert.equal(replaceValues('const text = "a;b";', { text: '"c"' }), 'const text = "c";');
});

test('the judge: timers wait their turn without waiting, a listener’s error is told, printing during the tests is not output', async () => {
  const spec = { solution: 'setTimeout(() => console.log("b"), 50000);\nconsole.log("a");\nfunction f() { console.log("x"); return 1; }', out: true, tests: ['f()'] };
  assert.ok((await judgeJs(spec.solution, spec)).ok);
  assert.ok((await judgeJs('console.log("a");\nawait new Promise(done => setTimeout(done, 9000));\nconsole.log("b");\nconst f = async () => 1;', spec)).ok);
  const missing = await judgeJs('console.log("a"); console.log("b");', spec);
  assert.ok(!missing.ok && missing.note.includes('f という名前'));
  const page = { solution: 'document.querySelector("#a").addEventListener("click", () => { document.querySelector("p").textContent = "1"; });', page: '<button id="a">+1</button><p>0</p>', visits: [{ click: '#a' }] };
  assert.ok((await judgeJs(page.solution, page)).ok);
  assert.ok((await judgeJs('document.querySelector("#a").onclick = () => { document.querySelector("p").innerHTML = "1"; };', page)).ok);
  assert.match((await judgeJs('document.querySelector("#a").onclick = () => { nope(); };', page)).items[0].got.text, /nope is not defined/);
  const other = await judgeJs('', page);
  assert.ok(!other.ok && other.items[0].ok && other.items[1].label.includes('「+1」'));
});

test('errors name their line, in TypeScript the line that was written, and are explained', async () => {
  const code = 'const a = 1;\n\nnope(a);\n';
  const run = await runOnce(code, {});
  assert.equal(errorLine(run.error, code), 3);
  const typed = 'type A = {\n  n: number;\n};\nconst a: A[] = [];\nconsole.log(a[0].n);';
  const { js, lines } = types.compile(typed);
  const failed = await runOnce(js, {});
  assert.equal(lines[errorLine(failed.error, js) - 1], 5);
  for (const [course, text, words] of [
    ['javascript', errorText(run.error), 'nope'], ['javascript', errorText(failed.error), 'n を使おう'], ['javascript', 'ReferenceError: True is not defined', 'true'],
    ['javascript', "ReferenceError: Can't find variable: nope", 'nope'], ['javascript', 'TypeError: Assignment to constant variable.', 'let'], ['javascript', "TypeError: Cannot set properties of null (setting 'textContent') (2行目)", 'querySelector'],
    ['typescript', types.problems('const n: number = "a";')[0].text, '型'], ['typescript', errorText(failed.error), 'undefined'],
  ]) assert.ok(explainError(course, text)?.includes(words), `${text}: ${explainError(course, text)}`);
});

test('the page of the lessons behaves like a browser’s', () => {
  const errors = [];
  const page = new PageDocument('<h1 id="t" class="big">題</h1><ul><li>1<li data-room-id="7">2</ul><label><input type="checkbox"> する</label><input id="q" value="5">', { report: error => errors.push(error) });
  const list = page.querySelector('ul'), items = page.querySelectorAll('ul > li');
  assert.deepEqual([items.length, items[1].dataset.roomId, items.map, [...items].map(item => item.textContent)], [2, '7', undefined, ['1', '2']]);
  assert.equal(page.querySelector('.none'), null);
  assert.throws(() => page.querySelector('#'), /not a valid selector/);
  const item = page.createElement('li');
  item.textContent = '<b>3</b>';
  list.append(item);
  assert.equal(list.innerHTML, '<li>1</li><li data-room-id="7">2</li><li>&lt;b&gt;3&lt;/b&gt;</li>');
  list.prepend(items[1]);
  assert.equal(list.textContent, '21<b>3</b>');
  const heard = [];
  list.addEventListener('click', event => heard.push(`${event.currentTarget.tagName} ${event.target.textContent}`));
  item.addEventListener('click', () => { throw new Error('x'); });
  item.click();
  assert.deepEqual([heard, errors.length], [['UL <b>3</b>'], 1]);
  const box = page.querySelector('input[type=checkbox]');
  box.addEventListener('change', event => heard.push(event.target.checked));
  page.act({ type: 'check', at: 'input', value: true });
  assert.equal(heard.at(-1), true);
  page.querySelector('#q').value = 8;
  assert.equal(page.querySelector('#q').value, '8');
  const title = page.querySelector('.big');
  assert.equal(title.classList.toggle('on'), true);
  title.style.backgroundColor = 'red';
  assert.match(page.look(), /<h1 class="big on" style="background-color: red">題<\/h1>/);
});
