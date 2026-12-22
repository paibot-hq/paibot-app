// Tries everything the cloud book (src/tools/infra/cloud) lets a learner try, and works out what its problems count.
//
//   node scripts/infra/cloud/verify.mjs [unit | unit/item ...]
//   node scripts/infra/cloud/verify.mjs --try unit/item[#name] [control=option ...]    shows a model lab (the drill, or a demo by name)
//   node scripts/infra/cloud/verify.mjs --calc 'expression' ...
//
// A lab (src/tools/infra/cloud/lab/types.ts): a sorting game has cards for each of its bins; a model's every combination of options can be
// worked out, and each task does not count as done before its answer, and does after it.
//
// A check (a problem's, a step's quick.check, an example's):
//   {"kind": "calc", "expr": "100 * 0.02 * 30", values?}   JavaScript over CALC below; the result is the answer and no other choice.
//                                                          `values`: what each choice stands for, where the text alone does not say it
//   {"kind": "choice", "model", "state", "sets", "want"}   `sets`: for each choice the values it puts in the state ({"path": value}):
//                                                          only the answer's makes `want` hold
//   {"kind": "which", "model", "state", "wants"}           `wants`: one for each choice, and only the answer's holds
//   {"kind": "holds", "model", "state", "want"}            (an example's, a quick check's) it holds
// `model`: policy, vpc, cost, capacity or queue; `state` and `want` as in a lab of that kind.
import { existsSync, readFileSync } from 'node:fs';
import { CLOUD_CATALOG } from '../../../src/tools/infra/cloud/catalog.ts';
import { run } from '../../../src/tools/infra/cloud/lab/capacity.ts';
import { amounts, total } from '../../../src/tools/infra/cloud/lab/cost.ts';
import { starting, stateOf, wantHolds } from '../../../src/tools/infra/cloud/lab/lab.ts';
import { decide } from '../../../src/tools/infra/cloud/lab/policy.ts';
import { flow } from '../../../src/tools/infra/cloud/lab/queue.ts';
import { trace } from '../../../src/tools/infra/cloud/lab/vpc.ts';

const root = new URL('../../../src/tools/infra/cloud/', import.meta.url);
const read = path => { const url = new URL(path, root); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };
const MODELS = ['policy', 'vpc', 'cost', 'capacity', 'queue'];
const CALC = {
  ceil: Math.ceil, floor: Math.floor, round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n, max: Math.max, min: Math.min, sum: (...list) => list.flat().reduce((a, b) => a + b, 0),
  // Both up, if each is up for the given share of the time and they fail independently; either one up.
  both: (...list) => list.reduce((a, b) => a * b, 1), either: (...list) => 1 - list.reduce((a, b) => a * (1 - b), 1),
};
export const calc = expr => new Function(...Object.keys(CALC), `return (${expr});`)(...Object.values(CALC));
const flat = value => String(typeof value === 'number' ? Math.round(value * 1e9) / 1e9 : value).replace(/[\s,`]/g, '').replace(/(ドル|円|GB|TB|時間|台|か月|分|秒|%|％|回|つ|個)$/, '');

const argv = process.argv.slice(2);
if (argv[0] === '--calc') { for (const expr of argv.slice(1)) console.log(`${expr} = ${calc(expr)}`); process.exit(); }
if (argv[0] === '--try') {
  const [key, name] = argv[1].split('#'), labs = read(`labs/${key}.json`), lab = name ? labs.demos[name] : labs.drill, chosen = starting(lab.controls ?? []);
  if (lab.kind === 'sort') { console.log(lab.cards.map(c => `${lab.bins[c.bin]}: ${c.text}`).join('\n')); process.exit(); }
  for (const pair of argv.slice(2)) { const [id, option] = pair.split('='); if (!(id in chosen)) throw new Error(`no control ${id}: ${Object.keys(chosen)}`); chosen[id] = Number(option); }
  const state = stateOf(lab, chosen);
  for (const c of lab.controls) console.log(`${c.id} (${c.label}): ${c.options.map((o, n) => n === chosen[c.id] ? `[${n} ${o.label}]` : `${n} ${o.label}`).join(' / ')}`);
  if (lab.kind === 'policy') for (const r of state.requests) { const d = decide(state, r); console.log(d.verdict === 'allow' ? '○' : '×', r.text, '-', d.why); }
  if (lab.kind === 'vpc') for (const t of state.tests) { const r = trace(state, t); console.log(r.ok ? '○' : '×', t.text, '-', r.why); }
  if (lab.kind === 'cost') { for (const l of amounts(state)) console.log(l.label, l.qty, '×', l.price, '=', l.amount); console.log('total', total(state), Object.values(state.traits ?? {}).map(t => `${t.label}: ${t.value}`).join(', ')); }
  if (lab.kind === 'capacity') { const r = run(state); console.log(r.stretches.map(s => `${s.label} ${s.demand}/${s.capacity} (${s.servers})${s.short ? '!' : ''}`).join('  ')); console.log('short', r.short, 'hours', r.serverHours, 'cost', r.cost); }
  if (lab.kind === 'queue') { const f = flow(state); console.log(f.minutes.map(m => `${m.label} +${m.arrived} -${m.done} =${m.waiting} (${m.workers})`).join('  ')); console.log('longest', f.waitMax, 'left', f.left, 'twice', f.twice, 'stuck', f.stuck, 'worker minutes', f.workerMinutes); }
  lab.tasks.forEach((t, n) => console.log(wantHolds(lab, chosen, n) ? 'done    ' : 'not yet ', t.ask));
  process.exit();
}

const wanted = (unit, item) => !argv.length || argv.includes(unit) || argv.includes(`${unit}/${item}`);
const errors = [], count = { labs: 0, tasks: 0, checks: 0 };
const bad = (where, message) => errors.push(`${where}: ${message}`);

function sort(where, lab) {
  if (!Array.isArray(lab.bins) || lab.bins.length < 2 || lab.bins.length > 4 || new Set(lab.bins).size !== lab.bins.length) return bad(where, 'needs 2-4 different bins');
  if (!Array.isArray(lab.cards) || lab.cards.length < 4 || lab.cards.length > 12) return bad(where, 'needs 4-12 cards');
  if (new Set(lab.cards.map(c => c.text)).size !== lab.cards.length) bad(where, 'two cards say the same');
  for (const [n, c] of lab.cards.entries()) if (!c.text?.trim() || !c.why?.trim() || !Number.isInteger(c.bin) || !lab.bins[c.bin]) bad(where, `card ${n + 1} needs a text, a bin and a why`);
  for (const [n, bin] of lab.bins.entries()) if (!lab.cards.some(c => c.bin === n)) bad(where, `no card belongs to ${bin}`);
  if (lab.cards.length > 5 && lab.cards.every((c, n) => !n || c.bin >= lab.cards[n - 1].bin)) bad(where, 'the cards come sorted: mix them');
}
function model(where, lab) {
  if (!MODELS.includes(lab.kind)) return bad(where, `no kind ${lab.kind}`);
  if (!lab.controls?.length || lab.controls.length > 7 || lab.controls.some(c => !c.label || !(c.options?.length >= 2) || c.options.length > 5)) return bad(where, 'needs 1-7 controls of 2-5 options');
  if (new Set(lab.controls.map(c => c.id)).size !== lab.controls.length) return bad(where, 'two controls share an id');
  if (!lab.tasks?.length || lab.tasks.length > 6) return bad(where, 'needs 1-6 tasks');
  for (const c of lab.controls) for (const [n, o] of c.options.entries()) if (new Set(lab.controls.filter(d => d !== c).flatMap(d => d.options.flatMap(p => Object.keys(p.set)))).size && Object.keys(o.set).some(path => lab.controls.some(d => d !== c && d.options.some(p => path in p.set)))) bad(where, `${c.id} option ${n} sets what another control sets too`);
  // Every combination can be worked out, and how many of them do each task.
  const combos = lab.controls.reduce((all, c) => all.flatMap(chosen => c.options.map((_, n) => ({ ...chosen, [c.id]: n }))), [{}]);
  const fits = lab.tasks.map(() => 0);
  for (const chosen of combos) for (const n of lab.tasks.keys()) if (wantHolds(lab, chosen, n)) fits[n]++;
  // Every option leads to something: no control may be without any effect on the model's state.
  let chosen = starting(lab.controls);
  for (const [n, task] of lab.tasks.entries()) {
    count.tasks++;
    const at = `${where} task ${n + 1}`;
    for (const field of ['ask', 'hint', 'done']) if (typeof task[field] !== 'string' || !task[field].trim()) bad(at, `needs ${field}`);
    if (!Object.keys(task.want ?? {}).length) bad(at, 'needs a want');
    if (wantHolds(lab, chosen, n)) bad(at, 'counts as done before anything is changed');
    for (const [id, option] of Object.entries(task.answer)) if (!lab.controls.find(c => c.id === id)?.options[option]) bad(at, `the answer names no such option: ${id}=${option}`);
    chosen = { ...chosen, ...task.answer };
    if (!wantHolds(lab, chosen, n)) bad(at, 'the answer does not finish it');
    if (fits[n] > combos.length * 0.7) bad(at, `${fits[n]} of ${combos.length} combinations do it: too easy to happen by chance`);
  }
}
const FIELDS = { sort: ['kind', 'title', 'intro', 'bins', 'cards'], model: ['kind', 'title', 'intro', 'state', 'controls', 'tasks'] };
function lab(where, l) {
  count.labs++;
  for (const field of Object.keys(l)) if (!FIELDS[l.kind === 'sort' ? 'sort' : 'model'].includes(field)) bad(where, `unknown field ${field}`);
  if (!l.title?.trim()) bad(where, 'needs a title');
  if (l.kind === 'sort') sort(where, l); else model(where, l);
}

const holds = (c, set, want) => wantHolds({ kind: c.model, state: c.state, controls: [{ id: 'x', label: 'x', options: [{ label: 'x', set }] }], tasks: [{ want }] }, {}, 0);
function check(where, c, choices, answer) {
  count.checks++;
  const only = fits => { const right = choices.indexOf(answer); if (fits.length !== 1 || fits[0] !== right) bad(where, `the answer is choice ${right + 1}, but these fit: ${fits.map(n => n + 1).join(', ') || 'none'}`); };
  const pick = test => only(choices.flatMap((_, n) => test(n) ? [n] : []));
  if (c.kind === 'calc') {
    const got = flat(calc(c.expr));
    if (/^['"\d.\s-]+$/.test(c.expr)) bad(where, 'the expression only repeats the answer');
    if (choices) pick(n => flat((c.values ?? choices)[n]) === got); else if (flat(answer) !== got && !(c.values && flat(c.values[0]) === got) && !flat(answer).includes(got)) bad(where, `${c.expr} is ${got}, not ${answer}`);
  } else if (!MODELS.includes(c.model)) bad(where, `no model ${c.model}`);
  else if (c.kind === 'choice') pick(n => holds(c, c.sets[n], c.want));
  else if (c.kind === 'which') pick(n => holds(c, {}, c.wants[n]));
  else if (c.kind === 'holds') { if (!holds(c, {}, c.want)) bad(where, 'it does not hold'); } else bad(where, `no kind of check ${c.kind}`);
}
const guard = (where, act) => { try { act(); } catch (error) { bad(where, error.message); } };

for (const unit of CLOUD_CATALOG) {
  const bank = read(`data/${unit.id}.json`).problems;
  for (const item of unit.items) {
    if (!wanted(unit.id, item.id)) continue;
    const key = `${unit.id}/${item.id}`, lesson = read(`lessons/${key}.json`), labs = read(`labs/${key}.json`);
    if (!lesson) { if (argv.length) bad(key, 'no lesson'); continue; }
    for (const [name, l] of Object.entries(labs?.demos ?? {})) guard(`${key}:${name}`, () => lab(`${key}:${name}`, l));
    if (labs?.drill) guard(`${key} drill`, () => lab(`${key} drill`, labs.drill));
    const named = lesson.steps.map(s => s.demo?.id).filter(Boolean).sort().join(), have = Object.keys(labs?.demos ?? {}).map(n => `${key}:${n}`).sort().join();
    if (named !== have) bad(key, `the lesson's demos (${named}) are not the labs' (${have})`);
    lesson.steps.forEach((s, n) => s.quick?.check && guard(`${key} step ${n + 1}`, () => check(`${key} step ${n + 1}`, s.quick.check, s.quick.choices, s.quick.answer)));
    lesson.examples.forEach((e, n) => e.check && guard(`${key} example ${n + 1}`, () => check(`${key} example ${n + 1}`, e.check, null, e.answer)));
    for (const p of bank.filter(p => p.item === item.id)) if (p.check) guard(p.id, () => check(p.id, p.check, p.choices, p.choices[p.answerIndex]));
  }
}
for (const error of errors) console.log('✗', error);
console.log(`${count.labs} labs, ${count.tasks} tasks, ${count.checks} checks: ${errors.length ? `${errors.length} errors` : 'PASS'}`);
process.exit(errors.length ? 1 : 0);
