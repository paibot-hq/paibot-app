// A lab: a small job to do on the practice computers by typing commands (./terminal.tsx draws it). It is data, so that the same
// file tells the page what to ask, a script what to try on a real Linux (scripts/infra/verify.mjs), and this module when a task
// is done. The shell itself (./shell) is loaded only when a learner opens the terminal.
import './shell/commands/index.ts';
import { Life } from './shell/life.ts';
import type { World } from './shell/machine.ts';
import { ExitShell, type Fd, type Host, type Shell } from './shell/shell.ts';
import { lineOf, makeWorld, openScript, runLines, ScriptHost, type Line } from './shell/driver.ts';
import type { Lab, LabCheck, LabTask } from './lab-types.ts';

export type { Lab, LabCheck, LabTask };

// One world is made and copied for each lab: making it takes much longer than copying it.
let fresh: World | null = null;
export const newWorld = () => (fresh ??= makeWorld()).clone();
// The same with kubectl and a cluster behind one of the computers. The plain world is made first: what is loaded here belongs to this one alone.
// `nodes`: with the computers of its nodes too ('nodes'; 'old': a version behind), or with computers on which there is no cluster yet ('bare').
export async function clusterWorld(machine = 'pc01', nodes?: Lab['cluster']): Promise<World> {
  const world = newWorld(), kube = await import('./kube/index.ts'), m = world.machine(machine) ?? world.machine('pc01')!;
  if (nodes === undefined || nodes === true) kube.raise(m); else kube.raiseWithNodes(m, nodes);
  return world;
}

export async function openLab(lab: Lab, host: Host): Promise<LabRun> {
  const world = lab.cluster ? await clusterWorld(lab.machine, lab.cluster) : newWorld();
  if (lab.setup) for (const [machine, script] of Object.entries(typeof lab.setup === 'string' ? { [lab.machine ?? 'pc01']: lab.setup } : lab.setup)) await asRoot(world, script, machine);
  const { openShell } = await import('./shell/world.ts');
  const sh = await openShell(world.machine(lab.machine ?? 'pc01')!, host, lab.user ?? 'student', { cwd: lab.cwd ?? '', login: lab.login });
  return new LabRun(lab, world, sh);
}
// A script run by root on a machine, its output and status.
export async function asRoot(world: World, script: string, machine = 'pc01'): Promise<{ out: string; status: number }> {
  const { sh, host } = await openScript(world, { machine, user: 'root' });
  sh.interactive = false; host.out = '';
  const status = await sh.isolated(() => sh.runText(script));
  // What it left behind gets as far as it goes without time passing.
  await sh.calm();
  sh.life.end(); sh.m.procs.delete(sh.pid);
  return { out: host.out, status };
}
// The learner's shell as it stands, on a copy of the world, with nobody at the keyboard.
export function twin(sh: Shell, columns = 80): { sh: Shell; host: ScriptHost } {
  const world = sh.m.world.clone();
  const m = world.machines[sh.m.world.machines.indexOf(sh.m)];
  const host = new ScriptHost();
  host.columns = columns;
  const copy = sh.fork();
  copy.m = m; copy.host = host; copy.base = undefined; copy.interactive = true; copy.job = null; copy.frontJob = null; copy.running = null; copy.inner = null; copy.relay = null;
  copy.life = new Life(null, null, null); copy.life.owner = copy;
  copy.process = sh.process && (m.procs.get(sh.process.pid) ?? null);
  if (copy.process) copy.adopt(copy.process);
  copy.traps = new Map(sh.traps);
  // Its jobs are pictures of the learner's: the processes are there, but nothing goes on in them.
  copy.jobs = sh.jobs.map(job => ({ ...job, process: m.procs.get(job.process.pid) ?? { ...job.process }, lives: undefined, table: copy, stop: undefined, ended: undefined, done: new Promise<number>(() => {}), copied: true }));
  copy.current = copy.jobs[sh.jobs.indexOf(sh.current!)] ?? null; copy.previous = copy.jobs[sh.jobs.indexOf(sh.previous!)] ?? null;
  copy.io = new Map<number, Fd>([[0, copy.keyboard()], [1, { write: (text: string) => host.write(text), tty: true }], [2, { write: (text: string) => host.write(text), tty: true }]]);
  copy.history = [...sh.history];
  return { sh: copy, host };
}

const plain = (text: string) => text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/[ \t\r]+$/gm, '').replace(/\n+$/, '');
export const linesOf = (task: LabTask): Line[] => (Array.isArray(task.answer) ? task.answer : [task.answer]).map(lineOf);

// Whether a task is done, for the line just typed. `before`: the shell's twin from before the line ran, for comparing outputs.
export async function judge(check: LabCheck, task: LabTask, line: string, out: string, sh: Shell, before: { sh: Shell; host: ScriptHost } | null): Promise<boolean> {
  if (check.ran !== undefined && !(new RegExp(check.ran).test(line.trim()) && (check.fails || sh.status === 0))) return false;
  if (check.state !== undefined && (await asRoot(sh.m.world.clone(), check.state, check.on ?? 'pc01')).status !== 0) return false;
  if (check.shell !== undefined) {
    const copy = twin(sh);
    try { if (await copy.sh.isolated(() => copy.sh.runText(check.shell!)) !== 0) return false; } catch { return false; }
  }
  if (check.out) {
    if (!before) return false;
    const results = await runLines(before.sh, before.host, linesOf(task));
    const want = plain(results.at(-1)!.out);
    if (want !== plain(out)) return false;
  }
  return true;
}

export class LabRun {
  lab: Lab; world: World; sh: Shell;
  // The task being worked on; lab.tasks.length when all are done.
  at = 0;
  private pending = new WeakMap<Shell, { sh: Shell; host: ScriptHost } | null>();
  constructor(lab: Lab, world: World, sh: Shell) { this.lab = lab; this.world = world; this.sh = sh; }
  get task(): LabTask | undefined { return this.lab.tasks[this.at]; }
  before(shell: Shell, columns = 80) { this.pending.set(shell, this.task?.check.out ? twin(shell, columns) : null); }
  // After a typed line: whether it finished the task (and then moves on).
  async after(line: string, shell: Shell, out: string): Promise<boolean> {
    const { task } = this;
    if (!task) return false;
    let done = false;
    try { done = await judge(task.check, task, line, out, shell, this.pending.get(shell) ?? null); } catch (error) { if (!(error instanceof ExitShell)) console.error(error); }
    if (done) this.at++;
    return done;
  }
}
