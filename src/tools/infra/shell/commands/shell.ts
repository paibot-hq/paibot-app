// Programs about the shell and its processes' lives: bash and sh themselves, env, sleep, nohup, time limits.
import { programs, quoted, Usage, type Ctx } from '../shell.ts';
import { startup } from '../world.ts';
import { FsError } from '../vfs.ts';
import { signalNumber } from '../builtins.ts';

const DURATION: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
export function duration(ctx: Ctx, text: string): number {
  if (text === 'infinity') return Infinity;
  const m = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/.exec(text);
  if (!m) throw new Usage(`${ctx.name}: invalid time interval ‘${text}’\nTry '${ctx.name} --help' for more information.\n`);
  return Number(m[1]) * DURATION[m[2] || 's'];
}

async function bash(ctx: Ctx, args: string[]): Promise<number> {
  const { sh, m } = ctx;
  const options: string[] = [];
  let command: string | null = null, login = false, interactive = false, rc = true, stdin = false;
  while (args[0]?.startsWith('-') || args[0]?.startsWith('+')) {
    const arg = args.shift()!;
    if (arg === '--') break;
    if (arg === '--version') { ctx.out(`GNU bash, version ${sh.get('BASH_VERSION')} (x86_64-pc-linux-gnu)\nCopyright (C) 2022 Free Software Foundation, Inc.\n`); return 0; }
    if (arg === '--login') { login = true; continue; }
    if (arg === '--norc' || arg === '--noprofile') { rc = false; continue; }
    if (arg === '-o') { options.push(args.shift() ?? ''); continue; }
    for (const c of arg.slice(1)) {
      if (c === 'c') command = '';
      else if (c === 'l') login = true;
      else if (c === 'i') interactive = true;
      else if (c === 's') stdin = true;
      else { const name = ({ x: 'xtrace', v: 'verbose', e: 'errexit', u: 'nounset', n: 'noexec', f: 'noglob' } as Record<string, string>)[c]; if (!name) { ctx.err(`${ctx.name}: -${c}: invalid option\n`); return 2; } options.push(name); }
    }
  }
  if (command !== null) command = args.shift() ?? '';
  const child = sh.child();
  if (m.distro === 'ubuntu' && !/bash$/.test(ctx.name)) options.push('dash');
  for (const option of options) child.options.add(option);
  child.io = new Map(ctx.io);
  const run = async (args_: string, fn: () => Promise<number>) => {
    const p = m.spawn({ pid: child.pid, args: args_, comm: ctx.name, ppid: sh.pid, uid: sh.cred.uid, tty: sh.tty, stat: 'S+' });
    child.process = p; p.look = () => child.holding();
    try { return await child.isolated(fn); } finally { m.procs.delete(p.pid); }
  };
  if (command !== null) {
    if (args.length) { child.name = args[0]; child.args = args.slice(1); }
    child.script = options.includes('dash') ? args[0] ?? ctx.name : '';
    return run(`${ctx.name} -c ${command}`, async () => { child.line = 1; child.commandText = true; return child.runText(command!); });
  }
  if (args.length && !stdin) {
    const [file, ...rest] = args;
    let text: string;
    try { text = m.fs.read(file, sh.cred, sh.cwd); } catch (error) {
      if (error instanceof FsError && error.code === 'EISDIR') { ctx.err(`${file}: ${file}: Is a directory\n`); return 126; }
      ctx.err(`${ctx.name}: ${file}: ${(error as Error).message}\n`); return error instanceof FsError && error.code === 'EACCES' ? 126 : 127;
    }
    return sh.runFile(text, file, rest, options);
  }
  if (!ctx.in.tty && !interactive) return run(ctx.name, async () => { child.script = ''; return child.runText(await ctx.in.all()); });
  child.interactive = true; child.login = login; child.base = child;
  if (rc) await startup(child); else child.set('PS1', '\\s-\\v\\$ ');
  return run(login ? '-bash' : ctx.name, () => child.interact());
}

programs({
  bash, sh: bash, dash: bash,
  clear: ctx => { ctx.out('\x1b[H\x1b[2J\x1b[3J'); },
  reset: ctx => { ctx.out('\x1b[H\x1b[2J\x1b[3J'); },
  async sleep(ctx, args) {
    if (!args.length) { ctx.err("sleep: missing operand\nTry 'sleep --help' for more information.\n"); return 1; }
    await ctx.sh.wait(args.reduce((n, arg) => n + duration(ctx, arg), 0));
  },
  async env(ctx, args) {
    const child = ctx.sh.child();
    child.pid = ctx.sh.pid; child.name = ctx.sh.name;
    while (args.length) {
      if (args[0] === '-i' || args[0] === '-') { for (const [name, v] of [...child.vars]) if (v.exported) child.vars.delete(name); args = args.slice(1); continue; }
      if (args[0] === '-u') { child.vars.delete(args[1]); args = args.slice(2); continue; }
      const m = /^([^=]+)=([\s\S]*)$/.exec(args[0]);
      if (!m) break;
      child.set(m[1], m[2], true);
      args = args.slice(1);
    }
    if (!args.length) { for (const [name, value] of child.environment()) ctx.out(`${name}=${value}\n`); return 0; }
    const found = child.find(args[0]);
    if (typeof found === 'string') { ctx.err(`env: ‘${args[0]}’: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return found.endsWith('denied') ? 126 : 127; }
    return child.isolated(() => child.invoke(args, { functions: false, builtin: false }));
  },
  printenv(ctx, args) {
    if (!args.length) { for (const [name, value] of ctx.sh.environment()) ctx.out(`${name}=${value}\n`); return 0; }
    let status = 0;
    for (const name of args) { const value = ctx.sh.env(name); if (value === undefined) status = 1; else ctx.out(`${value}\n`); }
    return status;
  },
  async nohup(ctx, args) {
    if (!args.length) { ctx.err("nohup: missing operand\nTry 'nohup --help' for more information.\n"); return 125; }
    const child = ctx.sh.fork();
    child.noHup = true;
    const input = ctx.in.tty || ctx.in.idle;
    if (ctx.outTty) {
      let name = 'nohup.out';
      try { child.io.set(1, child.open(name, true)); } catch { name = `${ctx.sh.get('HOME')}/nohup.out`; child.io.set(1, child.open(name, true)); }
      const node = ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd);
      if (node) node.mode = 0o600;
      child.io.set(2, child.io.get(1)!);
      ctx.err(`nohup: ${input ? 'ignoring input and ' : ''}appending output to '${name}'\n`);
    } else {
      const errors = (ctx.io.get(2) as { tty?: boolean } | undefined)?.tty;
      if (input || errors) ctx.err(`nohup: ${[input ? 'ignoring input' : '', errors ? 'redirecting stderr to stdout' : ''].filter(Boolean).join(' and ')}\n`);
      if (errors) child.io.set(2, child.io.get(1)!);
    }
    const found = child.find(args[0]);
    if (typeof found === 'string') { ctx.err(`nohup: failed to run command '${args[0]}': ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return found.endsWith('denied') ? 126 : 127; }
    // It becomes the command: one process.
    child.only = ctx.sh.running;
    if (ctx.sh.running) { ctx.sh.running.args = args.join(' '); ctx.sh.running.comm = args[0].split('/').pop()!.slice(0, 15); }
    return child.isolated(() => child.invoke(args, { functions: false, builtin: false }));
  },
  async nice(ctx, args) {
    let n = 10;
    if (!args.length) { ctx.out('0\n'); return 0; }
    if (args[0] === '-n') { n = Number(args[1]); args = args.slice(2); } else if (/^-n?-?\d+$/.test(args[0])) { n = Number(args[0].replace(/^-n?/, '')); args = args.slice(1); }
    if (n < 0 && ctx.sh.cred.uid !== 0) { ctx.err('nice: cannot set niceness: Permission denied\n'); n = 0; }
    if (ctx.sh.running) ctx.sh.running.nice = n;
    const child = ctx.sh.fork();
    child.only = ctx.sh.running;
    if (ctx.sh.running) { ctx.sh.running.args = args.join(' '); ctx.sh.running.comm = args[0]?.split('/').pop() ?? ''; }
    return child.isolated(() => child.invoke(args, { functions: false, builtin: false }));
  },
  async timeout(ctx, args) {
    let signal = 15;
    while (args[0]?.startsWith('-')) { const arg = args.shift()!; if (arg === '-s') signal = signalNumber(args.shift() ?? ''); else if (arg === '-k') args.shift(); }
    const limit = duration(ctx, args.shift() ?? '');
    const child = ctx.sh.fork();
    // Only sleep takes time here, so only it can run out of it.
    if (args[0] === 'sleep' && duration({ ...ctx, name: 'sleep' }, args[1]) > limit) { await ctx.sh.wait(limit); return signal === 9 ? 137 : 124; }
    return child.isolated(() => child.invoke(args, { functions: false, builtin: false }));
  },
  true: () => 0, false: () => 1,
});
void quoted;
