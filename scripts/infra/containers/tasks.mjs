// The hands-on test's tasks (src/tools/infra/containers/exam/tasks/*.json), for whoever does them without knowing the answers (./review.md).
//   node scripts/infra/containers/tasks.mjs list                    ids, what they are about, and which are published
//   node scripts/infra/containers/tasks.mjs show <id>               the task as the learner reads it, without checks and answer
//   node scripts/infra/containers/tasks.mjs try <id> 'line' ...     the lines typed on its cluster, and what they print
//   node scripts/infra/containers/tasks.mjs grade <id> 'line' ...   the same, then which checks hold (only what they look at, not how)
//   node scripts/infra/containers/tasks.mjs answer <id>             the model answer, why, and the checks' tests: after doing it
//   node scripts/infra/containers/tasks.mjs publish <id> ...        after the review
// The cluster is new each time. A line may end in ' <<< typed' for its prompts or its screen, as in ../try.mjs; '-' reads the lines from the standard
// input as one script-like list, one command per line, where a here-document is kept whole.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { openLab } from '../../../src/tools/infra/lab.ts';
import { runLines, ScriptHost } from '../../../src/tools/infra/shell/driver.ts';
import { gradeTask } from '../../../src/tools/infra/containers/exam/tasks-grade.ts';
import { worth } from '../../../src/tools/infra/containers/exam/tasks.ts';

const folder = new URL('../../../src/tools/infra/containers/exam/tasks/', import.meta.url);
const files = readdirSync(folder).filter(name => name.endsWith('.json')).sort().map(name => ({ url: new URL(name, folder), bank: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }));
const tasks = files.flatMap(({ bank }) => bank.tasks);
const [mode, id, ...rest] = process.argv.slice(2);
const task = tasks.find(entry => entry.id === id);
const CLUSTERS = { true: 'kubectl だけ', nodes: 'ssh cp01・node01・node02 で入れる', old: 'v1.36 のクラスタ。ssh cp01・node01・node02 で入れる', bare: 'Kubernetes を入れていない3台。ssh で入れる' };

// One command per line; a here-document, a trailing \ and open quotes go on.
function lines(text) {
  const out = [];
  let open = '', end = null;
  for (const line of text.replace(/\n$/, '').split('\n')) {
    open = open ? `${open}\n${line}` : line;
    if (end) { if (line.trim() !== end) continue; end = null; } else {
      const here = /<<-?\s*['"]?([A-Za-z_]+)['"]?/.exec(line);
      if (here) { end = here[1]; continue; }
      if (line.endsWith('\\') || (open.replace(/\\./g, '').replace(/"[^"]*"/g, '').match(/'/g) ?? []).length % 2) continue;
    }
    if (open.trim()) out.push(open);
    open = '';
  }
  return open ? [...out, open] : out;
}

if (mode === 'list') for (const t of tasks) console.log(`${t.id}  ${t.published ? '公開' : '未確認'}  ${t.slot}（${worth(t)}点）  ${t.title}  → ${t.item}`);
else if (mode === 'publish') {
  const ids = [id, ...rest], today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  for (const wanted of ids) if (!tasks.some(t => t.id === wanted)) throw new Error(`no task ${wanted}`);
  for (const { url, bank } of files) if (bank.tasks.some(t => ids.includes(t.id))) {
    for (const t of bank.tasks) if (ids.includes(t.id)) { t.published = true; t.reviewedAt = today; }
    writeFileSync(url, `${JSON.stringify(bank, null, 2)}\n`);
  }
  console.log(`published: ${ids.join(' ')}`);
} else if (!task) { console.error(`usage: tasks.mjs list | show|try|grade|answer <id> ['line' ...] | publish <id> ...`); process.exit(2); }
else if (mode === 'show') console.log(`${task.id}（${worth(task)}点。${CLUSTERS[task.cluster]}）\n${task.title}\n\n${task.ask}\n${task.needs.map(need => `・${need}`).join('\n')}`);
else if (mode === 'answer') {
  console.log(`${task.answer.map(line => typeof line === 'string' ? line : `${line.run}  <<< ${line.type}`).join('\n')}\n\n${task.why}\n`);
  for (const check of task.checks) console.log(`[${check.points}点] ${check.what}${check.on ? `（${check.on}）` : ''}\n${check.state}\n`);
} else if (mode === 'try' || mode === 'grade') {
  const typed = rest[0] === '-' ? lines(readFileSync(0, 'utf8')) : rest;
  const host = new ScriptHost(), run = await openLab({ title: task.title, cluster: task.cluster, setup: task.setup, tasks: [] }, host);
  for (const line of typed) {
    const [command, ...type] = line.split(' <<< ');
    const [r] = await runLines(run.sh, host, [/<<\s*\w/.test(command) || !type.length ? line : { run: command, type }]);
    console.log(`$ ${r.run}\n${r.out.replace(/\n?$/, '\n').replace(/^\n$/, '')}${r.status ? `[status ${r.status}]\n` : ''}`.trimEnd());
  }
  if (mode === 'grade') {
    const marks = await gradeTask(run.world, task.checks);
    console.log(`\n${marks.map((ok, at) => `${ok ? '○' : '×'} ${task.checks[at].points}点  ${task.checks[at].what}`).join('\n')}\n${marks.reduce((sum, ok, at) => sum + (ok ? task.checks[at].points : 0), 0)} / ${worth(task)}点`);
  }
} else { console.error(`unknown ${mode}`); process.exit(2); }
process.exit(0);
