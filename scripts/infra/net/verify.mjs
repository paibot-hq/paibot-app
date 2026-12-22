// Tries everything the network book shows (src/tools/infra/network) on the practice network: the labs' model answers, the sessions
// printed in the lessons and problems, and the problems' checks.
//
//   node scripts/infra/net/verify.mjs [unit | unit/item ...]
//
// A lab (src/tools/infra/net/lab-types.ts): each task must not count as done before its answer, and must exactly at the answer's last line.
//
// A block with lang "shell" that shows a session ("R1#show ip route", "C:\Users\student>ping ...", then what it prints) has
// "run": {topology, setup?, before?, on?, secrets?, ignore?} or {"skip": why}. `topology`: a name in the item's labs' `topologies`;
// `before`: [[device, line, ...], ...] typed first; `on`: the computer whose prompt is Windows' (its name does not show); `secrets`: the
// passwords typed, in turn; a line "…" stands for lines left out; `ignore`: regular expressions of what may differ.
//
// A check (a problem's, a step's quick.check, an example's):
//   {"kind": "calc", "expr": "network('192.168.1.50/26')", values?}     play.mjs CALC; the result is the answer and no other choice.
//                                                                       `values`: what each choice stands for
//   {"kind": "try", topology, setup?, before?, on, mode?, commands?, check}   the choices (or `commands`: a string with line breaks
//                       for each) are typed on `on`, in configuration mode (mode "exec": as commands), each on a network of its own:
//                       only the answer's makes `check` (a lab's check or a list of them) hold
//   {"kind": "which", topology, setup?, before?, checks}                `checks`: one for each choice, and only the answer's holds
//   {"kind": "holds", topology, setup?, before?, check}                 (an example's) it holds
import { NETWORK_CATALOG } from '../../../src/tools/infra/network/catalog.ts';
import { DRILL_KINDS } from '../../../src/tools/infra/net/drill.ts';
import { checksOf, holds, openLab } from '../../../src/tools/infra/net/lab.ts';
import { calc, Play, read } from './play.mjs';

const argv = process.argv.slice(2);
const wanted = (unit, item) => !argv.length || argv.includes(unit) || argv.includes(`${unit}/${item}`);
const errors = [], count = { labs: 0, tasks: 0, blocks: 0, checks: 0 };
const bad = (where, message) => errors.push(`${where}: ${message}`);
const REFUSED = /(^|\n)% ?(Invalid|Incomplete|Ambiguous|Unknown)|Command rejected|認識されていません|command not found/;

function topologyOf(labs, name) { const t = typeof name === 'string' ? labs?.topologies?.[name] : name; if (!t) throw new Error(`no topology ${name}`); return t; }
function open(where, part, labs) { const play = new Play(topologyOf(labs, part.topology), part.setup); for (const text of play.wrong) bad(where, `the setup is refused: ${text}`); play.type(part.before); return play; }

function lab(where, l, labs, most) {
  count.labs++;
  for (const field of Object.keys(l)) if (!['title', 'intro', 'topology', 'start', 'setup', 'tasks'].includes(field)) bad(where, `unknown field ${field}`);
  if (!l.title || !Array.isArray(l.tasks) || !l.tasks.length || l.tasks.length > most) { bad(where, `needs a title and 1-${most} tasks`); return; }
  const { run, wrong } = openLab(l, labs.topologies);
  for (const text of wrong) bad(where, `the setup is refused: ${text}`);
  if (l.start && !run.names.includes(l.start)) bad(where, `cannot start on ${l.start}`);
  const wide = Math.max(...run.net.data.devices.map(d => d.spec.at[0]));
  if (wide > 4) bad(where, 'the drawing is at most 5 devices wide');
  for (const [n, task] of l.tasks.entries()) {
    const at = `${where} task ${n + 1}`;
    count.tasks++;
    for (const field of ['ask', 'hint', 'done']) if (typeof task[field] !== 'string' || !task[field].trim()) bad(at, `needs ${field}`);
    const checks = checksOf(task);
    if (!checks.length || checks.some(c => !Object.keys(c).some(k => ['ping', 'tcp', 'config', 'show', 'ran', 'saved'].includes(k)))) { bad(at, 'needs a check'); return; }
    if (!checks.some(c => c.ran) && checks.every(c => holds(run.net, c))) bad(at, 'counts as done before anything is typed');
    const lines = task.answer.flatMap(([name, ...rest]) => rest.map(line => [name, line]));
    for (const [k, [name, line]] of lines.entries()) {
      if (!run.names.includes(name)) { bad(at, `${name} has no console`); return; }
      const s = run.console(name), prompt = s.prompt;
      if (line.startsWith('> ') !== Boolean(s.pending)) bad(at, `${name} ${prompt}${line}: ${s.pending ? 'a question is open: start the line with "> "' : 'nothing is being asked'}`);
      const { out, done } = run.type(name, line.startsWith('> ') ? line.slice(2) : line);
      if (REFUSED.test(out)) bad(at, `${prompt}${line} is refused:\n${out.trimEnd()}`);
      if (done !== (k === lines.length - 1)) { bad(at, `${done ? 'done before the last line' : 'the answer does not finish it'}: ${prompt}${line}\n${out.trimEnd()}\n${checks.filter(c => !holds(run.net, c, { device: name, line: s.understood })).map(c => `  not: ${JSON.stringify(c)}`).join('\n')}`); return; }
    }
  }
}

const escape = text => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
const tidy = (text, ignore) => (ignore ?? []).reduce((t, e) => t.replace(new RegExp(e, 'gm'), ''), text).replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '').replace(/\n{2,}/g, '\n');
const fits = (shown, got, ignore) => new RegExp(`^${tidy(shown, ignore).split('\n').map(line => line.trim() === '…' ? '\u0000' : escape(line)).join('\n').replace(/\n?\u0000\n?/g, '(?:[\\s\\S]*)')}$`).test(tidy(got, ignore));
const PROMPT = /^(?:(C:\\[^>]*>)|(student@([\w-]+)(?::~\$ | ~ % ))|(([\w.-]+)(\([\w-]+\))?[#>]))(.*)$/;
function blocks(where, list, labs) {
  for (const [n, block] of (list ?? []).entries()) {
    if (!('code' in block) || block.lang !== 'shell') continue;
    const at = `${where} block ${n + 1}`;
    if (!block.run) { bad(at, 'a session needs `run` (or {"skip": why}); something else is lang "text"'); continue; }
    if (block.run.skip) continue;
    count.blocks++;
    const play = open(at, block.run, labs), secrets = [...(block.run.secrets ?? [])], names = new Map(play.net.data.devices.map(d => [d.name, d.name]));
    let last = null;
    const settle = () => { if (last && !fits(last.shown, last.got, block.run.ignore)) bad(at, `${last.line} prints\n${tidy(last.got, block.run.ignore)}\nnot\n${tidy(last.shown, block.run.ignore)}`); last = null; };
    for (const line of block.code.split('\n')) {
      const s0 = last && play.session(last.name);
      if (s0?.pending && line.startsWith(s0.pending.prompt.trimEnd()) && s0.pending.prompt) { const { prompt, secret } = s0.pending, given = secret ? secrets.shift() : line.slice(prompt.length); if (given === undefined) { bad(at, 'more passwords are asked for than `secrets` has'); break; } const { name } = last; settle(); last = { name, line, got: s0.input(given), shown: '' }; continue; }
      const m = PROMPT.exec(line);
      const name = m && (m[1] ? block.run.on : m[3] ?? names.get(m[5]) ?? block.run.on ?? last?.name);
      if (m && name && play.net.device(name)) {
        settle();
        const fresh = !play.sessions.has(name), s = play.session(name), prompt = m[1] ?? m[2] ?? m[4];
        if (fresh && s.top.kind === 'ios') { if (prompt.endsWith('>')) s.top.level = 1; if (m[6] === '(config)') s.top.mode = 'config'; }
        if (s.prompt.trimEnd() !== prompt.trimEnd()) { bad(at, `the prompt is ${s.prompt} there, not ${prompt}`); break; }
        const typed = m[7].trimStart();
        if (!typed) continue;
        last = { name, line, got: s.input(typed), shown: '' };
        const host = play.net.device(name); if (s.top.kind === 'ios' && s.frames.length === 1) names.set(s.prompt.replace(/(\(.*)?[#>]$/, ''), host.name);
      } else if (last) last.shown += `${line}\n`;
      else { bad(at, `a session starts with a prompt: ${line}`); break; }
    }
    settle();
  }
}

const flat = value => String(value).replace(/`/g, '').replace(/\s+/g, ' ').trim();
const KINDS = { calc: ['expr', 'values', 'text'], try: ['topology', 'setup', 'before', 'on', 'mode', 'commands', 'check'], which: ['topology', 'setup', 'before', 'checks'], holds: ['topology', 'setup', 'before', 'check'] };
function check(where, c, choices, answer, labs) {
  count.checks++;
  if (!KINDS[c.kind]) { bad(where, `unknown check.kind ${c.kind}`); return; }
  for (const field of Object.keys(c)) if (field !== 'kind' && !KINDS[c.kind].includes(field)) bad(where, `unknown field in check: ${field}`);
  const all = list => Array.isArray(list) ? list : [list];
  const only = (hits, what) => { if (hits.length !== 1 || hits[0] !== answer) bad(where, `${what}: choice ${hits.map(i => i + 1).join(', ') || 'none'}, not only ${answer + 1}`); };
  if (c.kind === 'calc') { const got = flat(calc(c.expr)), values = (c.values ?? choices).map(flat); only(values.flatMap((v, i) => v === got ? [i] : []), `${c.expr} is ${got}`); }
  else if (c.kind === 'which') { if (c.checks?.length !== choices.length) { bad(where, 'which: a check for each choice'); return; } const play = open(where, c, labs); only(c.checks.flatMap((x, i) => all(x).every(y => holds(play.net, y)) ? [i] : []), 'holds'); }
  else if (c.kind === 'holds') { const play = open(where, c, labs); for (const x of all(c.check)) if (!holds(play.net, x)) bad(where, `does not hold: ${JSON.stringify(x)}`); }
  else {
    const before = open(where, c, labs);
    if (all(c.check).every(x => holds(before.net, x))) bad(where, 'try: the check holds before anything is typed');
    only((c.commands ?? choices).flatMap((text, i) => {
      const play = open(where, c, labs), s = play.session(c.on);
      s.pending = null; s.top.mode = c.mode === 'exec' ? null : 'config'; s.top.at = [];
      let typed = '';
      for (const line of text.replace(/`/g, '').split('\n')) { s.input(line.startsWith('> ') ? line.slice(2) : line); if (s.understood) typed = s.understood; }
      return all(c.check).every(x => holds(play.net, x, { device: c.on, line: typed })) ? [i] : [];
    }), 'makes it so');
  }
}

for (const unit of NETWORK_CATALOG) {
  const problems = read(`data/${unit.id}.json`)?.problems ?? [];
  for (const { id } of unit.items) {
    if (!wanted(unit.id, id)) continue;
    const key = `${unit.id}/${id}`;
    try {
      const labs = read(`labs/${key}.json`), lesson = read(`lessons/${key}.json`);
      const named = (lesson?.steps ?? []).map(step => step.demo?.id.split(':')[1]).filter(Boolean);
      for (const field of Object.keys(labs ?? {})) if (!['topologies', 'demos', 'drills', 'drill'].includes(field)) bad(key, `unknown field ${field} in the labs`);
      for (const [name, l] of Object.entries(labs?.demos ?? {})) { if (lesson && !named.includes(name)) bad(key, `the lesson does not use the lab ${name}`); lab(`${key}:${name}`, l, labs, 5); }
      for (const [name, kinds] of Object.entries(labs?.drills ?? {})) { if (lesson && !named.includes(name)) bad(key, `the lesson does not use the drill ${name}`); if (!kinds.length || kinds.some(kind => !DRILL_KINDS.includes(kind))) bad(key, `a drill of ${kinds}`); }
      for (const name of named) if (!labs?.demos?.[name] && !labs?.drills?.[name]) bad(key, `no lab named ${name}`);
      if (labs?.drill) lab(`${key} drill`, labs.drill, labs, 8);
      for (const [n, step] of (lesson?.steps ?? []).entries()) { blocks(`${key} steps[${n}]`, step.blocks, labs); if (step.quick?.check) check(`${key} steps[${n}] quick`, step.quick.check, step.quick.choices ?? [step.quick.answer], step.quick.choices ? step.quick.choices.indexOf(step.quick.answer) : 0, labs); }
      for (const [n, section] of (lesson?.formal ?? []).entries()) blocks(`${key} formal[${n}]`, section.blocks, labs);
      for (const [n, example] of (lesson?.examples ?? []).entries()) { blocks(`${key} examples[${n}]`, example.blocks, labs); if (example.check) check(`${key} examples[${n}]`, example.check, [example.check.text ?? example.answer], 0, labs); }
      for (const p of problems.filter(entry => entry.item === id)) { blocks(p.id, p.blocks, labs); if (p.check) check(p.id, p.check, p.choices, p.answerIndex, labs); }
    } catch (error) { bad(key, `crashed: ${error.stack}`); }
  }
}
for (const error of errors) console.log(`✗ ${error}\n`);
console.log(`${count.labs} labs (${count.tasks} tasks), ${count.blocks} sessions, ${count.checks} checks: ${errors.length ? `${errors.length} errors` : 'PASS'}`);
process.exit(errors.length ? 1 : 0);
