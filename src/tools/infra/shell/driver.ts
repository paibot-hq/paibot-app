// Runs command lines on the practice shell without a page: for the tests, for checking a lab's model answer, and for finding what
// a learner's command should have printed. Waiting takes no time here.
import type { World } from './machine.ts';
import type { Host, Screen, Shell } from './shell.ts';
import { makeWorld, openShell } from './world.ts';

// `keys` in a script line: text for a prompt that asks (read, passwd), or keys for a program on the whole screen, as
// "ihello<Esc>:wq<Enter>".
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
    // Ctrl+D: the end of what is typed.
    if (answer === undefined || answer === '<C-d>') return null;
    this.out += '\n';
    return answer;
  }
  async screen(app: Screen): Promise<void> {
    const text = this.answers.shift() ?? 'q';
    this.lastView = app.view(24, 80).lines;
    for (const key of splitKeys(text)) { if (app.done) break; app.key(key); this.lastView = app.view(24, 80).lines; }
  }
  clear() {}
}
export const splitKeys = (text: string) => text.match(/<[A-Z][A-Za-z0-9-]*>|[\s\S]/gu)?.map(key => /^<[A-Z][A-Za-z0-9-]*>$/.test(key) ? key.slice(1, -1) : key === '\n' ? 'Enter' : key) ?? [];

// One typed line, and what its prompts are answered with.
export interface Line { run: string; type?: string[] }
export interface Result { run: string; out: string; status: number }
export const lineOf = (line: string | Line): Line => typeof line === 'string' ? { run: line } : line;

export async function openScript(world: World, { machine = 'pc01', user = 'student', cwd = '', login = false } = {}): Promise<{ sh: Shell; host: ScriptHost }> {
  const host = new ScriptHost();
  const m = world.find(machine);
  if (!m) throw new Error(`no machine ${machine}`);
  return { sh: await openShell(m, host, user, { cwd, login }), host };
}
export async function runLines(sh: Shell, host: ScriptHost, lines: readonly (string | Line)[]): Promise<Result[]> {
  const results: Result[] = [];
  for (const line of lines) {
    const { run, type = [] } = lineOf(line);
    host.out = ''; host.answers = [...type];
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
