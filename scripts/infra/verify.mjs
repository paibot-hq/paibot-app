// Runs every command the Linux book shows (src/tools/infra/linux): the labs' model answers, the commands and outputs printed in the
// lessons, and the problems' checks. On the practice shell, and with --real <container> on a real Ubuntu too (./real/Dockerfile),
// whose output must be the same.
//
//   node scripts/infra/verify.mjs [--real <container>] [unit | unit/item ...]
//
// A lab (labs/<unit>/<item>.json; src/tools/infra/lab-types.ts): each task must not count as done before its answer, and must after
// the answer's last line. `unreal`: why it is not tried on the real one; `ignore`: regular expressions of what may differ there.
//
// A lesson's or a problem's block with lang "shell" that shows a session ("$ command" or "# command" as root, then what it prints)
// has "run": {setup?, user?, machine?, cwd?, type?, ignore?, unreal?}, or {"skip": "why it cannot be run"}. A line "…" stands for
// lines left out.
//
// A problem's check (also a step's quick.check and an example's check, against their `answer`):
//   {"kind": "out", "run": "wc -l < a.txt", setup?, lines?, user?, machine?, cwd?, values?, ignore?, unreal?}
//       what the command prints is the answer and no other choice. `lines` are typed first; `values`: what each choice stands for.
//       "status": true compares the exit status instead
//   {"kind": "choice", "test": "test -d /srv/a", ...}      the choices are commands (or `commands`), each run on a fresh machine: only
//       the answer's leaves the test (run by root) true. "out": "text" instead: only the answer prints this. "shell": a test run in the
//       same shell instead
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { asRoot, linesOf, newWorld, openLab, twin } from '../../src/tools/infra/lab.ts';
import { openScript, runLines, ScriptHost } from '../../src/tools/infra/shell/driver.ts';
import { LINUX_CATALOG } from '../../src/tools/infra/linux/catalog.ts';
import { normal } from './normal.mjs';

const argv = process.argv.slice(2);
let container = '';
if (argv[0] === '--real') { container = argv[1]; argv.splice(0, 2); }
const wanted = (unit, item) => !argv.length || argv.includes(unit) || argv.includes(`${unit}/${item}`);
const book = new URL('../../src/tools/infra/linux/', import.meta.url);
const read = path => { const url = new URL(path, book); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };
const errors = [];
const count = { labs: 0, tasks: 0, blocks: 0, checks: 0, real: 0 };
const bad = (where, message) => errors.push(`${where}: ${message}`);
const same = (a, b, ignore) => normal(a, ignore).trimEnd() === normal(b, ignore).trimEnd();
const quote = text => `'${text.replace(/'/g, "'\\''")}'`;

const RESET = "pkill -KILL -u student 2>/dev/null; rm -rf /home/student /tmp/* ; mkdir /home/student; cp -r /etc/skel/. /home/student; touch /home/student/.sudo_as_admin_successful; chown -R student:student /home/student; chmod 750 /home/student; cd /root; ";
function onReal(where, { setup = '', user = 'student', cwd = '', lines }) {
  count.real++;
  const r = spawnSync('docker', ['exec', '-i', container, 'python3', '/drive.py'], { input: JSON.stringify({ setup: RESET + (typeof setup === 'string' ? setup : setup.pc01 ?? ''), user, cwd, lines }), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.stderr.trim()) bad(where, `the real setup printed: ${r.stderr.trim().slice(0, 300)}`);
  try { return JSON.parse(r.stdout); } catch { bad(where, `no result from the real Linux: ${r.stdout.slice(0, 200)}`); return []; }
}
const realOf = part => container && !part.unreal && (part.machine ?? 'pc01') === 'pc01' && (part.setup === undefined || typeof part.setup === 'string');

async function lab(where, l, most) {
  count.labs++;
  for (const field of Object.keys(l)) if (!['title', 'intro', 'machine', 'user', 'cwd', 'login', 'setup', 'tasks', 'clock', 'unreal', 'ignore'].includes(field)) bad(where, `unknown field ${field}`);
  if (!l.title || !Array.isArray(l.tasks) || !l.tasks.length || l.tasks.length > most) { bad(where, `needs a title and 1-${most} tasks`); return; }
  if ((l.machine === 'server01' || (l.setup && typeof l.setup !== 'string')) && !l.unreal) bad(where, 'a lab on server01 or on two computers says why it is not tried on the real Ubuntu (unreal)');
  if (l.setup) for (const [machine, script] of Object.entries(typeof l.setup === 'string' ? { [l.machine ?? 'pc01']: l.setup } : l.setup)) { const { out } = await asRoot(newWorld(), script, machine); if (out.trim()) bad(where, `the setup prints: ${out.trim().slice(0, 300)}`); }
  const host = new ScriptHost();
  const run = await openLab(l, host);
  const outputs = [];
  for (const [n, task] of l.tasks.entries()) {
    const at = `${where} task ${n + 1}`;
    count.tasks++;
    for (const field of ['ask', 'hint', 'done']) if (typeof task[field] !== 'string' || !task[field].trim()) bad(at, `needs ${field}`);
    if (!task.check || !Object.keys(task.check).some(key => ['state', 'shell', 'out', 'ran'].includes(key))) { bad(at, 'needs a check'); return; }
    if (task.check.state || task.check.shell) {
      const idle = { ...task, check: { ...task.check, out: undefined, ran: undefined } };
      const { judge } = await import('../../src/tools/infra/lab.ts');
      if (!task.check.ran && !task.check.out && await judge(idle.check, idle, ':', '', run.sh, null)) bad(at, 'counts as done before anything is typed');
    }
    const lines = linesOf(task);
    for (const [k, line] of lines.entries()) {
      run.before(run.sh);
      const [result] = await runLines(run.sh, host, [line]);
      outputs.push({ ...result, at, last: k === lines.length - 1, fails: task.check.fails });
      const done = await run.after(line.run, run.sh, result.out);
      if (done !== (k === lines.length - 1)) { bad(at, `${done ? 'done before the last line' : 'the answer does not finish it'}: $ ${line.run}\n${result.out.trimEnd()}\n[status ${result.status}]`); return; }
    }
  }
  if (!realOf(l)) return;
  // The same lines on the real one, with each task's own test after its answer.
  const lines = [];
  for (const task of l.tasks) {
    lines.push(...linesOf(task));
    if (task.check.state) lines.push({ run: `${l.user === 'root' ? '' : 'sudo '}bash -c ${quote(task.check.state)} >/dev/null 2>&1`, test: 'state' });
    if (task.check.shell) lines.push({ run: `( ${task.check.shell}\n) >/dev/null 2>&1`, test: 'shell' });
  }
  const real = onReal(where, { ...l, lines });
  let k = 0;
  real.forEach((r, i) => {
    if (lines[i].test) { if (r.status !== 0) bad(where, `on the real Linux the ${lines[i].test} test fails after the answer: ${lines[i].run}`); return; }
    const mine = outputs[k++];
    if (mine && (!same(mine.out, r.out, l.ignore) || mine.status !== r.status)) bad(mine.at, `differs from the real Linux: $ ${mine.run}\n[practice ${mine.status}]\n${normal(mine.out, l.ignore)}\n[real ${r.status}]\n${normal(r.out, l.ignore)}`);
  });
}

// "$ command" lines and what is shown under each.
function session(code) {
  const out = [];
  for (const line of code.split('\n')) {
    const m = /^([$#]) (.*)$/.exec(line);
    if (m && !(m[1] === '#' && out.length && out[0].root === false)) out.push({ root: m[1] === '#', run: m[2], out: '' });
    else if (out.length && line.startsWith('> ')) out.at(-1).run += `\n${line.slice(2)}`;
    else if (out.length) out.at(-1).out += `${line}\n`;
  }
  return out;
}
// Shown output, where a line "…" stands for any lines.
const fits = (shown, got, ignore) => {
  const source = normal(shown, ignore).trimEnd().split('\n').map(line => line.trim() === '…' ? '\u0000' : line.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('\n').replace(/\n?\u0000\n?/g, '(?:[\\s\\S]*)');
  return new RegExp(`^${source}$`).test(normal(got, ignore).trimEnd());
};
async function blocks(where, list) {
  for (const [n, block] of (list ?? []).entries()) {
    if (!('code' in block) || !/^[$#] /m.test(block.code) || block.lang !== 'shell') continue;
    const at = `${where} block ${n + 1}`;
    if (!block.run) { bad(at, 'a shell session needs `run` (or {"skip": why})'); continue; }
    if (block.run.skip) continue;
    count.blocks++;
    const shown = session(block.code);
    const part = { ...block.run, user: block.run.user ?? (shown[0]?.root ? 'root' : 'student') };
    const lines = shown.map((s, i) => ({ run: s.run, ...(part.type?.[i] && { type: part.type[i] }) }));
    const mine = await play(at, part, lines);
    shown.forEach((s, i) => { if (mine[i] && !fits(s.out, mine[i].out, part.ignore)) bad(at, `$ ${s.run} prints\n${normal(mine[i].out, part.ignore).trimEnd()}\nnot\n${s.out.trimEnd()}`); });
    if (realOf(part)) onReal(at, { ...part, lines }).forEach((r, i) => { if (!fits(shown[i].out, r.out, part.ignore)) bad(at, `on the real Linux $ ${shown[i].run} prints\n${normal(r.out, part.ignore).trimEnd()}\nnot\n${shown[i].out.trimEnd()}`); });
  }
}
async function play(where, part, lines) {
  const world = newWorld();
  if (part.setup) for (const [machine, script] of Object.entries(typeof part.setup === 'string' ? { [part.machine ?? 'pc01']: part.setup } : part.setup)) { const { out } = await asRoot(world, script, machine); if (out.trim()) bad(where, `the setup prints: ${out.trim().slice(0, 300)}`); }
  const { sh, host } = await openScript(world, part);
  const results = await runLines(sh, host, lines);
  results.sh = sh;
  return results;
}

const flat = text => normal(String(text)).replace(/`/g, '').replace(/\s+/g, ' ').trim();
async function check(where, c, choices, answer) {
  count.checks++;
  const known = ['kind', 'run', 'setup', 'lines', 'user', 'machine', 'cwd', 'login', 'values', 'ignore', 'unreal', 'status', 'test', 'out', 'shell', 'commands', 'type'];
  for (const field of Object.keys(c)) if (!known.includes(field)) bad(where, `unknown field in check: ${field}`);
  const pre = c.lines ?? [];
  if (c.kind === 'out') {
    const lines = [...pre, { run: c.run, ...(c.type && { type: c.type }) }];
    const mine = (await play(where, c, lines)).at(-1);
    const values = (c.values ?? choices).map(flat);
    const judge = (result, who) => {
      const got = flat(c.status ? result.status : (c.ignore ?? []).reduce((t, e) => t.replace(new RegExp(e, 'gm'), ''), result.out));
      const hits = values.flatMap((value, i) => value === got ? [i] : []);
      if (hits.length !== 1 || hits[0] !== answer) bad(where, `${who} $ ${c.run} gives ${JSON.stringify(got)}, which is choice ${hits.map(i => i + 1).join(',') || 'none'}, not ${answer + 1}`);
    };
    judge(mine, 'the practice shell:');
    if (realOf(c)) { const r = onReal(where, { ...c, lines }).at(-1); if (r) judge(r, 'the real Linux:'); }
  } else if (c.kind === 'choice') {
    if (!c.test && c.out === undefined && !c.shell) { bad(where, 'a choice check needs test, shell or out'); return; }
    const commands = (c.commands ?? choices).map(text => text.replace(/^`|`$/g, ''));
    const hits = [], real = [];
    for (const [i, run] of commands.entries()) {
      const lines = [...pre, { run, ...(c.type && { type: c.type }) }];
      const results = await play(where, c, lines);
      const { sh } = results;
      let ok = true;
      if (c.test) ok &&= (await asRoot(sh.m.world.clone(), c.test, c.machine ?? 'pc01')).status === 0;
      if (c.shell) { const copy = twin(sh); ok &&= await copy.sh.isolated(() => copy.sh.runText(c.shell)) === 0; }
      if (c.out !== undefined) ok &&= flat(results.at(-1).out) === flat(c.out);
      if (ok) hits.push(i);
      if (!realOf(c)) continue;
      const tests = [...(c.test ? [{ run: `${c.user === 'root' ? '' : 'sudo '}bash -c ${quote(c.test)} >/dev/null 2>&1` }] : []), ...(c.shell ? [{ run: `( ${c.shell}\n) >/dev/null 2>&1` }] : [])];
      const r = onReal(where, { ...c, lines: [...lines, ...tests] });
      if (r.slice(lines.length).every(t => t.status === 0) && (c.out === undefined || flat(r[lines.length - 1]?.out ?? '') === flat(c.out))) real.push(i);
    }
    if (hits.length !== 1 || hits[0] !== answer) bad(where, `on the practice shell choices ${hits.map(i => i + 1).join(',') || 'none'} pass, not only ${answer + 1}`);
    if (realOf(c) && (real.length !== 1 || real[0] !== answer)) bad(where, `on the real Linux choices ${real.map(i => i + 1).join(',') || 'none'} pass, not only ${answer + 1}`);
  } else bad(where, `unknown check.kind ${c.kind}`);
}

for (const unit of LINUX_CATALOG) {
  const problems = read(`data/${unit.id}.json`)?.problems ?? [];
  for (const { id } of unit.items) {
    if (!wanted(unit.id, id)) continue;
    const key = `${unit.id}/${id}`;
    try {
      const labs = read(`labs/${key}.json`), lesson = read(`lessons/${key}.json`);
      const named = (lesson?.steps ?? []).map(step => step.demo?.id.split(':')[1]).filter(Boolean);
      for (const [name, l] of Object.entries(labs?.demos ?? {})) { if (lesson && !named.includes(name)) bad(key, `the lesson does not use the lab ${name}`); await lab(`${key}:${name}`, l, 4); }
      for (const name of named) if (!labs?.demos?.[name]) bad(key, `no lab named ${name}`);
      if (labs?.drill) await lab(`${key} drill`, labs.drill, 8);
      for (const [n, step] of (lesson?.steps ?? []).entries()) {
        await blocks(`${key} steps[${n}]`, step.blocks);
        if (step.quick?.check) await check(`${key} steps[${n}] quick`, step.quick.check, step.quick.choices ?? [step.quick.answer], step.quick.choices ? step.quick.choices.indexOf(step.quick.answer) : 0);
      }
      for (const [n, section] of (lesson?.formal ?? []).entries()) await blocks(`${key} formal[${n}]`, section.blocks);
      for (const [n, example] of (lesson?.examples ?? []).entries()) { await blocks(`${key} examples[${n}]`, example.blocks); if (example.check) await check(`${key} examples[${n}]`, { values: [example.check.text ?? example.answer], ...example.check }, [], 0); }
      for (const p of problems.filter(entry => entry.item === id)) { await blocks(p.id, p.blocks); if (p.check) await check(p.id, p.check, p.choices, p.answerIndex); }
    } catch (error) { bad(key, `crashed: ${error.stack}`); }
  }
}
for (const error of errors) console.log(`✗ ${error}\n`);
console.log(`${count.labs} labs (${count.tasks} tasks), ${count.blocks} sessions, ${count.checks} checks${container ? `, ${count.real} runs on the real Linux` : ''}: ${errors.length ? `${errors.length} errors` : 'PASS'}`);
process.exit(errors.length ? 1 : 0);
