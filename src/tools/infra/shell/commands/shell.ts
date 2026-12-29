// Programs about the shell and its processes' lives: bash and sh themselves, env, sleep, nohup, time limits.
import { parse } from '../parse.ts';
import { BUILTINS, programs, quoted, Usage, type Ctx, type Shell } from '../shell.ts';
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

// Whether the text is one program and nothing more.
function onlyProgram(text: string): boolean {
  try {
    const [item, ...more] = parse(text), c = item?.first.commands[0], head = c?.t === 'simple' && c.words[0]?.every(seg => seg.t === 'lit') ? c.words[0].map(seg => seg.t === 'lit' ? seg.v : '').join('') : '';
    return !more.length && !item.rest.length && !item.background && !item.first.time && item.first.commands.length === 1 && head !== '' && !BUILTINS.has(head);
  } catch { return false; }
}
const USAGE = `Usage:\tbash [GNU long option] [option] ...\n\tbash [GNU long option] [option] script-file ...\nGNU long options:\n${['debug', 'debugger', 'dump-po-strings', 'dump-strings', 'help', 'init-file', 'login', 'noediting', 'noprofile', 'norc', 'posix', 'pretty-print', 'rcfile', 'restricted', 'verbose', 'version'].map(name => `\t--${name}\n`).join('')}Shell options:\n\t-ilrsD or -c command or -O shopt_option\t\t(invocation only)\n\t-abefhkmnptuvxBCEHPT or -o option\n`;
// bash, and Ubuntu's sh (dash). Which one it is, its file says; `ctx.called` is what it was called as.
async function bash(ctx: Ctx, args: string[]): Promise<number> {
  const { sh, m } = ctx, dash = ctx.name === 'dash' || (ctx.name === 'sh' && m.distro === 'ubuntu'), called = ctx.called ?? ctx.name;
  const options: string[] = dash ? ['dash'] : [];
  let command: string | null = null, login = false, interactive = false, rc = true, profile = true, rcfile = '', stdin = false;
  while (/^[-+]./.test(args[0] ?? '')) {
    const arg = args.shift()!;
    if (arg === '--') break;
    if (arg.startsWith('--') && !dash) {
      if (arg === '--version') { ctx.out(`GNU bash, version ${sh.get('BASH_VERSION') ?? '5.2.21(1)-release'} (x86_64-pc-linux-gnu)\nCopyright (C) 2022 Free Software Foundation, Inc.\n`); return 0; }
      if (arg === '--login') login = true;
      else if (arg === '--norc') rc = false;
      else if (arg === '--noprofile') profile = false;
      else if (arg === '--rcfile' || arg === '--init-file') rcfile = args.shift() ?? '';
      else if (arg === '--posix' || arg === '--noediting' || arg === '--restricted') { ctx.err(`${called}: このオプション（${arg}）は練習用の環境では使えません\n`); return 2; }
      else { ctx.err(`${called}: ${arg}: invalid option\n${USAGE}`); return 2; }
      continue;
    }
    if (arg === '-o' || arg === '+o') { const name = args.shift() ?? ''; if (arg === '-o') options.push(name); continue; }
    for (const c of arg.slice(1)) {
      if (c === 'c') command = '';
      else if (c === 'l') login = true;
      else if (c === 'i') interactive = true;
      else if (c === 's') stdin = true;
      else if (c === 'p') { /* keeps a set-user-ID bash's rights (Shell.exec) */ }
      else {
        const name = ({ x: 'xtrace', v: 'verbose', e: 'errexit', u: 'nounset', n: 'noexec', f: 'noglob', a: 'allexport', C: 'noclobber' } as Record<string, string>)[c];
        if (!name) { ctx.err(dash ? `${called}: 0: Illegal option -${c}\n` : `${called}: -${c}: invalid option\n${USAGE}`); return 2; }
        if (arg[0] === '-') options.push(name);
      }
    }
  }
  if (command !== null) {
    if (!args.length) { ctx.err(dash ? `${called}: 0: -c requires an argument\n` : `${called}: -c: option requires an argument\n`); return 2; }
    command = args.shift()!;
  }
  const child = sh.child();
  child.name = called; child.login = login && !dash;
  // Its start-up files, and only then the options that would show in them.
  const begin = async (shell: Shell) => {
    if (interactive) { shell.interactive = true; shell.shopt.add('expand_aliases'); }
    if (dash) shell.options.add('dash');
    // bash called as sh (AlmaLinux) keeps closer to POSIX.
    else if (/(^|\/)sh$/.test(called)) shell.options.add('posix');
    if (dash && login) { shell.login = true; await startup(shell); shell.login = false; }
    else if (login ? profile : interactive && rc && !dash) await startup(shell, rcfile);
    else if (interactive) shell.set('PS1', dash ? sh.cred.uid === 0 ? '# ' : '$ ' : '\\s-\\v\\$ ');
    const env = shell.env('BASH_ENV');
    if (!interactive && !dash && env && m.fs.has(env, sh.cred, sh.cwd)?.type === 'f') await shell.invoke(['source', env.includes('/') ? env : `./${env}`]);
    for (const option of options) shell.options.add(option);
    shell.status = 0;
  };
  child.io = new Map(ctx.io);
  // bash is running already: its process is the new shell's.
  const me = sh.running!;
  const run = (fn: () => Promise<number>) => {
    me.stat = me.stat.replace(/^R/, 'S'); child.pid = me.pid;
    child.adopt(me);
    return child.isolated(async () => { await begin(child); return fn(); });
  };
  if (command !== null) {
    const text = command;
    if (args.length) { child.name = args[0]; child.args = args.slice(1); if (/^-/.test(args[0])) child.login = true; }
    return run(async () => {
      child.line = 1; child.commandText = true;
      child.history = []; child.historySaved = 0;
      // The only command takes the shell's place.
      if (!interactive && onlyProgram(text)) child.only = me;
      return child.runText(text);
    });
  }
  if (args.length && !stdin) {
    const [file, ...rest] = args;
    let text: string;
    try { text = m.fs.read(file, sh.cred, sh.cwd); } catch (error) {
      if (dash) { const missing = error instanceof FsError && error.code === 'ENOENT'; if (error instanceof FsError && error.code === 'EISDIR') return 0; ctx.err(`${called}: 0: cannot open ${file}: ${missing ? 'No such file' : (error as Error).message}\n`); return 2; }
      if (error instanceof FsError && error.code === 'EISDIR') { ctx.err(`${file}: ${file}: Is a directory\n`); return 126; }
      ctx.err(`${called}: ${file}: ${(error as Error).message}\n`); return error instanceof FsError && error.code === 'EACCES' ? 126 : 127;
    }
    return sh.runFile(text, file, rest, options, { as: me, before: async shell => { shell.login = child.login; await begin(shell); } });
  }
  child.args = args;
  if (!ctx.in.tty) {
    child.fromStdin = true;
    return run(async () => {
      child.line = 1;
      const text = await ctx.in.all();
      if (interactive) child.stderr(child.prompt());
      const status = await child.runText(text);
      if (interactive && !dash) child.stderr(login ? 'logout\n' : 'exit\n');
      return status;
    });
  }
  interactive = true; child.base = child;
  return run(() => child.interact(sh));
}

programs({
  // `sh`: a file of its own only in containers; elsewhere it is a link.
  bash, dash: bash, sh: bash,
  clear: ctx => { ctx.out('\x1b[H\x1b[2J\x1b[3J'); },
  reset: ctx => { ctx.out('\x1b[H\x1b[2J\x1b[3J'); },
  async sleep(ctx, args) {
    if (!args.length) { ctx.err("sleep: missing operand\nTry 'sleep --help' for more information.\n"); return 1; }
    await ctx.sh.wait(args.reduce((n, arg) => n + duration(ctx, arg), 0));
  },
  async env(ctx, args) {
    const child = ctx.sh.child();
    child.pid = ctx.sh.pid; child.name = ctx.sh.name;
    // It is no shell: these stay as they are.
    for (const name of ['SHLVL', 'PWD']) { const v = ctx.sh.vars.get(name); if (v?.exported && !v.unset) child.vars.set(name, { ...v }); else child.vars.delete(name); }
    while (args.length) {
      if (args[0] === '-i' || args[0] === '-') { for (const [name, v] of [...child.vars]) if (v.exported) child.vars.delete(name); args = args.slice(1); continue; }
      if (args[0] === '-u') { child.vars.delete(args[1]); args = args.slice(2); continue; }
      const m = /^([^=]+)=([\s\S]*)$/.exec(args[0]);
      if (!m) break;
      child.set(m[1], m[2], true);
      args = args.slice(1);
    }
    if (!args.length) { for (const [name, value] of child.environment()) ctx.out(`${name}=${value}\n`); return 0; }
    // Without PATH the C library looks in /bin and /usr/bin.
    const none = !child.vars.has('PATH');
    if (none) child.vars.set('PATH', { value: '/bin:/usr/bin' });
    const found = child.find(args[0]);
    if (typeof found !== 'string' && none) child.vars.delete('PATH');
    if (typeof found === 'string') { ctx.err(`env: ‘${args[0]}’: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return found.endsWith('denied') ? 126 : 127; }
    child.only = ctx.sh.running;
    return child.isolated(() => child.exec(found.node, args[0], args));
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
    let then = Infinity;
    while (args[0]?.startsWith('-')) { const arg = args.shift()!; if (arg === '-s') signal = signalNumber(args.shift() ?? ''); else if (/^-s./.test(arg) || arg.startsWith('--signal=')) signal = signalNumber(arg.replace(/^-s|^--signal=/, '')); else if (arg === '-k') then = duration(ctx, args.shift() ?? ''); else if (arg.startsWith('--kill-after=')) then = duration(ctx, arg.slice(13)); }
    if (signal < 0 || args.length < 2) { ctx.err(`timeout: ${args.length < 2 ? 'missing operand' : 'invalid signal'}\nTry 'timeout --help' for more information.\n`); return 125; }
    const limit = duration(ctx, args.shift()!), { sh } = ctx, { world } = ctx.m, child = sh.fork(), pid = sh.running!.pid;
    const found = child.find(args[0]);
    if (typeof found === 'string') { ctx.err(`timeout: failed to run command ‘${args[0]}’: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return found.endsWith('denied') ? 126 : 127; }
    let sent = 0;
    const later = (seconds: number, n: number, next?: () => void) => { if (Number.isFinite(seconds) && seconds > 0) timers.push(Object.assign(world.at(world.now() + seconds * 1000, () => { sent = n; for (const p of [...ctx.m.procs.values()]) if (p.ppid === pid) ctx.m.kill(p.pid, n); next?.(); }), { rouses: true })); };
    const timers: ReturnType<typeof world.at>[] = [];
    later(limit, signal, () => later(then, 9));
    try {
      const status = await child.isolated(() => child.invoke(args, { functions: false, builtin: false }));
      if (sent !== 9) return sent ? 124 : status;
    } finally { for (const timer of timers) world.cancel(timer); }
    // It ends itself in the same way.
    ctx.m.kill(pid, 9);
    await sh.breathe();
    return 137;
  },
  true: () => 0, false: () => 1,
});
void quoted;
