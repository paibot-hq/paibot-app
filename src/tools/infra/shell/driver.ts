// Runs command lines on the practice shell without a page: for the tests, for checking a lab's model answer, and for finding what
// a learner's command should have printed. Waiting takes no time here.
import type { World } from './machine.ts';
import { Killed, type Host, type Screen, type Shell } from './shell.ts';
import { makeWorld, openShell } from './world.ts';

// `keys` in a script line: text for a prompt that asks (read, passwd), or keys for a program on the whole screen, as
// "ihello<Esc>:wq<Enter>", or a key for a command that runs: '<C-c>', '<C-z>'.
export class ScriptHost implements Host {
  out = '';
  columns = 80;
  instant = true;
  answers: string[] = [];
  // What the last screen program showed, for the tests.
  lastView: string[] = [];
  write(text: string) { this.out += text; }
  async ask(prompt: string, { command }: { secret?: boolean; command?: Shell } = {}): Promise<string | null> {
    // A shell inside the shell (su, sudo -i, bash) shows its prompt.
    if (command) { if (command.depth > 0 || command.origin) this.out += `${prompt}\n`; const more = this.answers.shift(); if (more === '<C-b>d' && command.root().detach) { command.root().detach!(); return new Promise(() => {}); } return more ?? null; }
    this.out += prompt;
    const answer = this.answers.shift();
    if (answer === '<C-c>') { this.out += '^C\n'; throw Object.assign(new Killed(2), { told: true }); }
    // Ctrl+D: the end of what is typed.
    if (answer === undefined || answer === '<C-d>') return null;
    this.out += '\n';
    return answer;
  }
  // Keys for a command that runs, as '<C-c>' or '<C-z>': each a moment after the last, as a person (./real/drive.py) would.
  idle = 0; gap = 350;
  press(within: number): { signal: 2 | 3 | 20; after: number } | null {
    const signal = ({ '<C-c>': 2, '<C-z>': 20, '<C-\\>': 3 } as const)[this.answers[0]];
    if (!signal) return null;
    if (this.idle + within < this.gap) { this.idle += within; return null; }
    const after = this.gap - this.idle;
    this.idle = 0; this.answers.shift();
    return { signal, after };
  }
  async screen(app: Screen): Promise<void> {
    const text = this.answers.shift() ?? 'q';
    this.lastView = app.view(24, 80).lines;
    for (const key of splitKeys(text)) { if (app.done) break; app.key(key); this.lastView = app.view(24, 80).lines; }
  }
  clear() {}
}
export const splitKeys = (text: string) => text.match(/<[A-Z][A-Za-z0-9-]*>|[\s\S]/gu)?.map(key => /^<[A-Z][A-Za-z0-9-]*>$/.test(key) ? key.slice(1, -1) : key === '\n' ? 'Enter' : key) ?? [];

// One typed line, what its prompts are answered with, and the seconds before each key for a command that runs.
export interface Line { run: string; type?: string[]; delay?: number }
export interface Result { run: string; out: string; status: number }
export const lineOf = (line: string | Line): Line => typeof line === 'string' ? { run: line } : line;

export async function openScript(world: World, { machine = 'pc01', user = 'student', cwd = '', login = false } = {}): Promise<{ sh: Shell; host: ScriptHost }> {
  const host = new ScriptHost();
  const m = world.machine(machine);
  if (!m) throw new Error(`no machine ${machine}`);
  return { sh: await openShell(m, host, user, { cwd, login }), host };
}
export async function runLines(sh: Shell, host: ScriptHost, lines: readonly (string | Line)[]): Promise<Result[]> {
  const results: Result[] = [];
  for (const line of lines) {
    const { run, type = [], delay = 0.35 } = lineOf(line);
    host.out = ''; host.answers = [...type]; host.idle = 0; host.gap = delay * 1000;
    sh.reportJobs();
    await sh.enter(run);
    results.push({ run, out: host.out, status: sh.status });
  }
  return results;
}
// A setup script, run as root and silently, as a file would be.
export async function runSetup(world: World, script: string, machine = 'pc01'): Promise<string> {
  const { sh, host } = await openScript(world, { machine, user: 'root' });
  sh.interactive = false; host.out = '';
  await sh.isolated(() => sh.runText(script));
  sh.m.procs.delete(sh.pid);
  return host.out;
}
export { makeWorld };
