// Checks the Rust lessons: every program prints what the text says, every answer (and other right way) passes, and the starting code and
// the usual mistakes do not. For ../rust.test.mjs it does so in the interpreter the page uses (all of it takes minutes, so what is run each
// time is the samples and the answers); run by itself, all of it with the computer's own rustc, which the tests do not need:
//   node src/tools/programming/rust/check.mjs [lesson ...]
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { judgeRust } from './judge.ts';
import { rust } from './miri.ts';

const LESSONS = new URL('../lessons/rust/', import.meta.url);
export const lessonIds = () => readdirSync(LESSONS).map(name => name.replace(/\.ts$/, '')).sort();

// The programs of a lesson, each a job of its own.
async function jobsOf(id, all) {
  const lesson = (await import(new URL(`${id}.ts`, LESSONS))).default;
  const list = lesson.steps.flatMap((step, at) => step.blocks.filter(block => block.code).map(block => ({ where: `${id} step ${at + 1}`, block })));
  for (const one of [...lesson.steps.map(step => step.exercise), ...lesson.practice]) {
    const codes = [['answer', one.answer]];
    if (all) codes.push(['start', one.start], ...(one.right ?? []).map(code => ['right', code]), ...(one.wrong ?? []).map(code => ['wrong', code]));
    list.push({ where: `${id}/${one.id}`, one, codes });
  }
  return list;
}
const told = error => error ? ` ${error.text.split('\n').slice(0, 12).join('\n')}` : '';
function check(machine, { where, block, one, codes }) {
  if (block) return sample(machine, where, block);
  // Each program once: the answer's are asked for with every other way of writing it.
  const known = new Map(), once = { run: code => { if (!known.has(code)) known.set(code, machine.run(code)); return known.get(code); } };
  return codes.flatMap(([what, code]) => judged(once, where, one, what, code));
}
function sample(machine, where, block) {
  const run = machine.run(block.code), out = run.out.trimEnd(), at = `${where}: ${JSON.stringify(block.code.slice(0, 80))}`, wrong = [];
  if (block.guess) { if (block.prints === undefined && !(run.error && block.answer.startsWith('エラー')) && (run.error || out !== block.answer)) wrong.push(`${at} gives ${JSON.stringify(out)}${told(run.error)}, not the answer ${JSON.stringify(block.answer)}`); }
  else if (block.fails) { if (!run.error?.text.includes(block.fails)) wrong.push(`${at} should fail with ${block.fails}, got ${JSON.stringify(out)}${told(run.error)}`); }
  else if (run.error) wrong.push(`${at} fails:${told(run.error)}`);
  if (block.prints !== undefined && out !== block.prints) wrong.push(`${at} prints ${JSON.stringify(out)}, not ${JSON.stringify(block.prints)}`);
  if (!block.guess && !block.fails && block.prints === undefined) wrong.push(`${at}: neither prints nor fails`);
  return wrong;
}
function judged(machine, where, one, what, code) {
  const { out, tests = [], set = [] } = one.check, report = judgeRust(machine, code, { solution: one.answer, out, tests, set });
  if (what === 'wrong' || what === 'start') return report.ok ? [`${where}: ${what === 'start' ? 'the starting code' : 'a mistake'} passes: ${code}`] : [];
  if (!report.ok) return [`${where}: ${what === 'answer' ? 'the answer' : 'a right way'} does not pass: ${code}\n${JSON.stringify(report, null, 1)}`];
  if (what !== 'answer') return [];
  const wrong = [];
  if (report.items.length !== Number(Boolean(out)) + tests.length + set.length) wrong.push(`${where}: a check was left out`);
  for (const { label, got } of report.items) if (got.text === '（何も出ていない）' && !set.length) wrong.push(`${where}: ${label} compares nothing`);
  return wrong;
}

// The computer's own compiler, looked at the same way.
function rustc(edition) {
  const dir = mkdtempSync(join(tmpdir(), 'rust-')), binary = join(dir, 'main');
  return { run(code) {
    writeFileSync(join(dir, 'main.rs'), code);
    const made = spawnSync('rustc', ['main.rs', '-o', binary, `--edition=${edition}`, '-Awarnings', '-Cdebuginfo=0'], { cwd: dir, encoding: 'utf8' });
    if (made.status !== 0) return { out: '', error: { kind: 'compile', text: made.stderr } };
    const run = spawnSync(binary, { encoding: 'utf8', timeout: 10_000 });
    return { out: run.stdout, ...(run.status === 101 && { error: { kind: 'panic', text: run.stderr } }) };
  } };
}

// Every job of these lessons, shared out over the processors. `files`: the interpreter and the library, for the page's machine.
export async function checkLessons(ids, given, all = true) {
  const jobs = (await Promise.all(ids.map(id => jobsOf(id, all)))).flat(), wrong = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: given, resourceLimits: { maxOldGenerationSizeMb: 4096 } });
    const more = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else { worker.terminate(); resolve(); } };
    worker.on('message', found => { wrong.push(...found); more(); });
    worker.on('error', reject);
    more();
  })));
  return { wrong, count: jobs.length };
}

if (!isMainThread) {
  const machine = workerData.edition ? rustc(workerData.edition) : rust(workerData.miri, workerData.library);
  parentPort.on('message', job => parentPort.postMessage(check(machine, job)));
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').slice(-2).join('/'))) {
  const given = process.argv.slice(2), ids = given.filter(word => !word.startsWith('--'));
  console.log(execFileSync('rustc', ['--version'], { encoding: 'utf8' }).trim());
  for (const edition of [2021, 2024]) {
    const { wrong, count } = await checkLessons(ids.length ? ids : lessonIds(), { edition });
    console.log(`edition ${edition}: ${count} programs, ${wrong.length} wrong\n${wrong.join('\n')}`);
    if (wrong.length) process.exitCode = 1;
  }
}
