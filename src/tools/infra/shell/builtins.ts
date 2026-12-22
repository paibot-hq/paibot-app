// The commands bash runs itself: directories, variables, jobs, history, control flow.
import { escapes, parse } from './parse.ts';
import { SIGNALS } from './machine.ts';
import { builtins, BUILTINS, Buffer, ExitShell, Fault, LoopJump, quoted, ReturnFrom, type Ctx, type Job, type Shell } from './shell.ts';
import { FsError, normalize } from './vfs.ts';

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const OPTIONS: Record<string, string> = { a: 'allexport', e: 'errexit', f: 'noglob', n: 'noexec', u: 'nounset', v: 'verbose', x: 'xtrace', C: 'noclobber', m: 'monitor', b: 'notify', h: 'hashall', B: 'braceexpand', H: 'histexpand' };
const RESERVED = ['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in', 'function', '{', '}', '!', '[[', ']]', 'time', 'select', 'coproc'];
// bash's own errors start with "bash: name:".
const complain = (ctx: Ctx, message: string, status = 1) => { ctx.err(`${ctx.sh.prefix()}${ctx.name}: ${message}\n`); return status; };

function cd(ctx: Ctx, args: string[]) {
  const { sh, m } = ctx;
  const physical = args[0] === '-P';
  if (args[0] === '-P' || args[0] === '-L' || args[0] === '--') args = args.slice(1);
  if (args.length > 1) return complain(ctx, 'too many arguments');
  let target = args[0] ?? sh.get('HOME') ?? '/';
  if (target === '-') { const old = sh.get('OLDPWD'); if (!old) return complain(ctx, 'OLDPWD not set'); target = old; ctx.out(`${old}\n`); }
  let path = normalize(target, sh.cwd);
  try {
    const found = m.fs.resolve(target || '.', sh.cred, sh.cwd);
    if (found.node.type !== 'd') throw new FsError('ENOTDIR');
    if (!m.fs.can(found.node, 1, sh.cred)) throw new FsError('EACCES');
    if (physical || !m.fs.has(path)) path = found.path;
  } catch (error) { if (error instanceof FsError) return complain(ctx, `${args[0] ?? target}: ${error.message}`); throw error; }
  sh.set('OLDPWD', sh.cwd, true);
  sh.cwd = path;
  sh.set('PWD', path, true);
}

export function printf(ctx: { err(text: string): void }, format: string, args: string[]): { text: string; status: number } {
  let out = '', status = 0, at = 0;
  const once = () => {
    for (let i = 0; i < format.length; i++) {
      if (format[i] === '\\') { const m = /^\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|u[0-9a-fA-F]{1,4}|.)/.exec(format.slice(i)); if (m) { if (m[0] === '\\c') return false; out += escapes(m[0], true); i += m[0].length - 1; } else out += '\\'; continue; }
      if (format[i] !== '%') { out += format[i]; continue; }
      const m = /^%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+)?)?([a-zA-Z%])/.exec(format.slice(i));
      if (!m) { out += '%'; continue; }
      i += m[0].length - 1;
      if (m[4] === '%') { out += '%'; continue; }
      const flags = m[1], width = Number(m[2] === '*' ? args[at++] ?? 0 : m[2] ?? 0);
      const precision = m[0].includes('.') ? Number(m[3] === '*' ? args[at++] ?? 0 : m[3] ?? 0) : undefined;
      const arg = args[at++];
      const number = () => {
        const raw = arg ?? '0';
        if (/^["']/.test(raw)) return raw.codePointAt(1) ?? 0;
        const n = raw.trim() === '' ? 0 : Number(/^0\d+$/.test(raw) && 'dioxXu'.includes(m[4]) ? parseInt(raw, 8) : raw);
        if (Number.isNaN(n)) { ctx.err(`printf: ${raw}: invalid number\n`); status = 1; return parseFloat(raw) || 0; }
        return n;
      };
      let body: string;
      switch (m[4]) {
        case 'd': case 'i': case 'u': { const n = Math.trunc(number()); body = `${n < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : ''}${String(Math.abs(n)).padStart(precision ?? 0, '0')}`; break; }
        case 'x': body = `${flags.includes('#') ? '0x' : ''}${Math.trunc(number()).toString(16)}`; break;
        case 'X': body = Math.trunc(number()).toString(16).toUpperCase(); break;
        case 'o': body = Math.trunc(number()).toString(8); break;
        case 'f': case 'F': { const n = number(); body = `${flags.includes('+') && n >= 0 ? '+' : ''}${n.toFixed(precision ?? 6)}`; break; }
        case 'e': body = number().toExponential(precision ?? 6).replace(/e([-+])(\d)$/, 'e$10$2'); break;
        case 'g': body = String(Number(number().toPrecision(precision || 6))); break;
        case 'c': body = (arg ?? '').slice(0, 1); break;
        case 'b': body = escapes(arg ?? '', true); if (body.endsWith('\u0000')) { out += body.slice(0, -1); return false; } break;
        case 'q': body = quoted(arg ?? ''); break;
        default: body = precision === undefined ? arg ?? '' : (arg ?? '').slice(0, precision);
      }
      out += flags.includes('-') ? body.padEnd(width) : flags.includes('0') && 'dixXofFeu'.includes(m[4]) ? body.replace(/^([-+]?)(.*)$/, (_, sign: string, rest: string) => sign + rest.padStart(width - sign.length, '0')) : body.padStart(width);
    }
    return true;
  };
  do { const before = at; if (!once() || at === before) break; } while (at < args.length);
  return { text: out, status };
}

function echo(ctx: Ctx, args: string[]) {
  let newline = true, escaped = false;
  while (args.length && /^-[neE]+$/.test(args[0])) { for (const c of args[0].slice(1)) { if (c === 'n') newline = false; if (c === 'e') escaped = true; if (c === 'E') escaped = false; } args = args.slice(1); }
  let text = args.join(' ');
  if (escaped) { text = escapes(text, true); if (text.endsWith('\u0000')) { text = text.slice(0, -1); newline = false; } }
  ctx.out(text + (newline ? '\n' : ''));
}

async function read(ctx: Ctx, args: string[]) {
  const { sh } = ctx;
  let raw = false, prompt = '', secret = false, count = 0, array = '', timeout = false;
  let delimiter: string | null = null;
  while (args[0]?.startsWith('-') && args[0].length > 1) {
    const flags = args.shift()!.slice(1);
    for (let i = 0; i < flags.length; i++) {
      const value = () => { const v = flags.slice(i + 1) || args.shift() || ''; i = flags.length; return v; };
      switch (flags[i]) {
        case 'r': raw = true; break; case 's': secret = true; break; case 'p': prompt = value(); break; case 'n': case 'N': count = Number(value()); break;
        case 'a': array = value(); break; case 't': value(); timeout = true; break; case 'd': delimiter = value(); break;
        case 'e': break;
        default: return complain(ctx, `-${flags[i]}: invalid option`, 2);
      }
    }
  }
  void timeout;
  let line: string | null;
  if (ctx.in.tty) line = await sh.host.ask(prompt, { secret });
  else if (delimiter !== null && delimiter !== '\n') {
    const rest = ctx.in.text.slice(ctx.in.pos), end = rest.indexOf(delimiter === '' ? '\u0000' : delimiter);
    line = rest === '' ? null : end < 0 ? rest : rest.slice(0, end);
    ctx.in.pos += end < 0 ? rest.length : end + 1;
  } else line = await ctx.in.readLine();
  // A last line without its newline is read, but counts as the end.
  const cut = line === null || (!ctx.in.tty && ctx.in.pos > ctx.in.text.length);
  let text = line ?? '';
  if (!raw) { while (/(^|[^\\])(\\\\)*\\$/.test(text)) { const more = await ctx.in.readLine(); if (more === null) break; text = text.slice(0, -1) + more; } text = text.replace(/\\(.)/g, '$1'); }
  if (count) text = text.slice(0, count);
  const ifs = sh.get('IFS') ?? ' \t\n';
  if (array) { sh.vars.set(array, { value: '', list: splitFields(text, ifs) }); return cut ? 1 : 0; }
  if (!args.length) { sh.set('REPLY', text); return cut ? 1 : 0; }
  const parts = splitFields(text, ifs, args.length);
  args.forEach((name, k) => sh.set(name, parts[k] ?? ''));
  return cut ? 1 : 0;
}
// A line cut at IFS, the last of `most` pieces keeping the rest.
export function splitFields(text: string, ifs: string, most = Infinity): string[] {
  const space = [...ifs].filter(c => ' \t\n'.includes(c)).join('');
  const isSpace = (c: string | undefined) => c !== undefined && space.includes(c);
  let i = 0;
  while (isSpace(text[i])) i++;
  let end = text.length;
  while (end > i && isSpace(text[end - 1])) end--;
  const out: string[] = [];
  while (i < end) {
    if (out.length === most - 1) { out.push(text.slice(i, end)); break; }
    let j = i;
    while (j < end && !ifs.includes(text[j])) j++;
    out.push(text.slice(i, j));
    while (j < end && isSpace(text[j])) j++;
    if (j < end && ifs.includes(text[j]) && !isSpace(text[j])) { j++; while (j < end && isSpace(text[j])) j++; }
    i = j;
  }
  return out;
}

function findJob(sh: Shell, spec: string | undefined): Job | undefined {
  if (spec === undefined || spec === '%%' || spec === '%+' || spec === '%' || spec === '+') return sh.jobs.findLast(job => job.state === 'Stopped') ?? sh.jobs.at(-1);
  if (spec === '%-') return sh.jobs.at(-2);
  const key = spec.replace(/^%/, '');
  return sh.jobs.find(job => /^\d+$/.test(key) ? spec.startsWith('%') ? job.id === Number(key) : job.id === Number(key) || job.process.pid === Number(key) : job.src.startsWith(key));
}
export const resolveJob = findJob;

async function fg(ctx: Ctx, args: string[]) {
  const { sh } = ctx;
  const job = findJob(sh, args[0]);
  if (!job) return complain(ctx, `${args[0] ?? 'current'}: no such job`);
  ctx.out(`${job.src}\n`);
  let stop: () => void = () => {};
  const stopped = new Promise<'stopped'>(resolve => { stop = () => resolve('stopped'); });
  job.behind = false; job.stop = () => stop();
  const outer = sh.frontJob;
  sh.frontJob = job;
  const { resume } = job;
  job.resume = undefined; job.state = 'Running';
  if (resume) resume(18);
  // While it is in front, the keys reach it.
  sh.signalFront ??= signal => job.process.signal?.(signal);
  if (sh.host.instant) for (let i = 0; i < 50 && job.state === 'Running'; i++) { const next = Math.min(...ctx.m.world.timers.map(timer => timer.at)); if (Number.isFinite(next)) await ctx.m.world.advance(next - ctx.m.now()); await Promise.resolve(); }
  const result = await Promise.race([job.done, stopped]);
  sh.frontJob = outer; sh.signalFront = null;
  if (result === 'stopped') { job.behind = true; job.told = true; sh.host.write(`^Z\n${sh.jobLine(job)}`); return 148; }
  sh.jobs = sh.jobs.filter(other => other !== job);
  if (job.killed === 2) sh.host.write('^C\n');
  return result;
}

const shopts: Record<string, boolean> = { cdspell: false, dotglob: false, expand_aliases: true, extglob: false, globstar: false, histappend: false, nocaseglob: false, nullglob: false, checkwinsize: true, login_shell: false };

builtins({
  ':': () => 0, true: () => 0, false: () => 1,
  cd, echo, read,
  chdir: cd,
  pwd(ctx, args) {
    if (args[0] === '-P') { ctx.out(`${ctx.m.fs.resolve(ctx.sh.cwd, ctx.sh.cred, '/').path}\n`); return; }
    ctx.out(`${ctx.sh.cwd}\n`);
  },
  printf(ctx, args) {
    if (args[0] === '--') args = args.slice(1);
    let into = '';
    if (args[0] === '-v') { into = args[1]; args = args.slice(2); }
    if (!args.length) { ctx.err(`${ctx.sh.prefix()}printf: usage: printf [-v var] format [arguments]\n`); return 2; }
    const { text, status } = printf({ err: message => ctx.err(ctx.sh.prefix() + message) }, args[0], args.slice(1));
    if (into) ctx.sh.set(into, text); else ctx.out(text);
    return status;
  },
  test: (ctx, args) => ctx.sh.test(args),
  '['(ctx, args) {
    if (args.at(-1) !== ']') return complain(ctx, "missing `]'", 2);
    return ctx.sh.test(args.slice(0, -1), '[');
  },
  exit(ctx, args) {
    if (args[0] !== undefined && !/^-?\d+$/.test(args[0])) { complain(ctx, `${args[0]}: numeric argument required`); throw new ExitShell(2); }
    if (ctx.sh.interactive) {
      if (ctx.sh.jobs.some(job => job.state === 'Stopped') && !ctx.sh.warned) { ctx.sh.warned = true; ctx.err('exit\nThere are stopped jobs.\n'); return 1; }
      ctx.err(ctx.sh.login ? 'logout\n' : 'exit\n');
    }
    throw new ExitShell(args[0] === undefined ? ctx.sh.status : Number(args[0]) & 255);
  },
  logout(ctx) {
    if (!ctx.sh.login) return complain(ctx, "not login shell: use `exit'");
    throw new ExitShell(ctx.sh.status);
  },
  return(ctx, args) {
    if (!ctx.sh.scopes.length && !ctx.sh.sourcing) return complain(ctx, "can only `return' from a function or sourced script");
    throw new ReturnFrom(args[0] === undefined ? ctx.sh.status : Number(args[0]) & 255);
  },
  break: (_, args) => { throw new LoopJump('break', Number(args[0] ?? 1)); },
  continue: (_, args) => { throw new LoopJump('continue', Number(args[0] ?? 1)); },
  shift(ctx, args) {
    const n = Number(args[0] ?? 1);
    if (n > ctx.sh.args.length) return 1;
    ctx.sh.args = ctx.sh.args.slice(n);
  },
  export(ctx, args) {
    if (!args.length || args[0] === '-p') { for (const [name, value] of ctx.sh.environment().sort(([a], [b]) => a < b ? -1 : 1)) ctx.out(`declare -x ${name}="${value.replace(/(["\\$`])/g, '\\$1')}"\n`); return; }
    let status = 0;
    const drop = args[0] === '-n';
    if (drop) args = args.slice(1);
    for (const arg of args) {
      const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
      if (!NAME.test(name)) { status = complain(ctx, `\`${arg}': not a valid identifier`); continue; }
      if (at >= 0) { ctx.sh.set(name, arg.slice(at + 1), !drop); ctx.sh.checkLocale(name); }
      else { const v = ctx.sh.vars.get(name); if (v) v.exported = !drop; }
    }
    return status;
  },
  unset(ctx, args) {
    const functions = args[0] === '-f';
    if (args[0] === '-f' || args[0] === '-v') args = args.slice(1);
    for (const name of args) {
      if (ctx.sh.vars.get(name)?.readonly) return complain(ctx, `${name}: cannot unset: readonly variable`);
      if (functions || (!ctx.sh.vars.has(name) && ctx.sh.functions.has(name))) ctx.sh.functions.delete(name); else ctx.sh.vars.delete(name);
    }
  },
  readonly(ctx, args) {
    if (!args.length || args[0] === '-p') { for (const [name, v] of ctx.sh.vars) if (v.readonly) ctx.out(`declare -r ${name}="${v.value}"\n`); return; }
    for (const arg of args) {
      const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
      if (at >= 0) ctx.sh.set(name, arg.slice(at + 1));
      ctx.sh.vars.set(name, { ...ctx.sh.vars.get(name) ?? { value: '' }, readonly: true });
    }
  },
  local(ctx, args) {
    if (!ctx.sh.scopes.length) return complain(ctx, 'can only be used in a function');
    return declare(ctx, args, true);
  },
  declare: (ctx, args) => declare(ctx, args, ctx.sh.scopes.length > 0 && !args.includes('-g')),
  typeset: (ctx, args) => declare(ctx, args, ctx.sh.scopes.length > 0),
  let(ctx, args) { let v = 0; for (const arg of args) v = ctx.sh.compute(arg); return v !== 0 ? 0 : 1; },
  set(ctx, args) {
    const { sh } = ctx;
    if (!args.length) {
      const names = [...sh.vars].filter(([, v]) => !v.list || v.list.length).sort(([a], [b]) => a < b ? -1 : 1);
      for (const [name, v] of names) ctx.out(`${name}=${v.list ? `(${v.list.map((item, i) => `[${i}]="${item}"`).join(' ')})` : v.value === '' ? '' : /[\n\t]/.test(v.value) ? `$'${v.value.replace(/\n/g, '\\n').replace(/\t/g, '\\t')}'` : quoted(v.value)}\n`);
      return;
    }
    while (args.length) {
      const arg = args[0];
      if (arg === '--') { sh.args = args.slice(1); return; }
      if (!/^[-+]./.test(arg)) { sh.args = args; return; }
      args = args.slice(1);
      const on = arg[0] === '-';
      if (arg[1] === 'o') {
        const name = args[0];
        if (!name) { for (const option of [...new Set([...Object.values(OPTIONS), 'pipefail', 'emacs', 'vi', 'ignoreeof', 'history'])].sort()) ctx.out(on ? `${option.padEnd(15)}\t${sh.options.has(option) || ['braceexpand', 'hashall', 'histexpand', 'monitor', 'emacs', 'history'].includes(option) ? 'on' : 'off'}\n` : `set ${sh.options.has(option) ? '-' : '+'}o ${option}\n`); return; }
        args = args.slice(1);
        if (on) sh.options.add(name); else sh.options.delete(name);
        continue;
      }
      for (const c of arg.slice(1)) {
        if (!OPTIONS[c]) return complain(ctx, `${arg[0]}${c}: invalid option`, 2);
        if (on) sh.options.add(OPTIONS[c]); else sh.options.delete(OPTIONS[c]);
      }
    }
  },
  shopt(ctx, args) {
    const on = args[0] === '-s', off = args[0] === '-u';
    if (on || off) { for (const name of args.slice(1)) { if (!(name in shopts)) return complain(ctx, `${name}: invalid shell option name`); if (on) ctx.sh.shopt.add(name); else ctx.sh.shopt.delete(name); } return; }
    for (const name of args.length ? args : Object.keys(shopts).sort()) ctx.out(`${name.padEnd(15)}\t${ctx.sh.shopt.has(name) || (shopts[name] && !(name in { expand_aliases: 1 })) ? 'on' : 'off'}\n`);
  },
  alias(ctx, args) {
    const show = (name: string, text: string) => ctx.out(`alias ${name}='${text.replace(/'/g, "'\\''")}'\n`);
    if (!args.length || args[0] === '-p') { for (const [name, text] of [...ctx.sh.aliases].sort(([a], [b]) => a < b ? -1 : 1)) show(name, text); return; }
    let status = 0;
    for (const arg of args) {
      const at = arg.indexOf('=');
      if (at > 0) ctx.sh.aliases.set(arg.slice(0, at), arg.slice(at + 1));
      else if (ctx.sh.aliases.has(arg)) show(arg, ctx.sh.aliases.get(arg)!);
      else status = complain(ctx, `${arg}: not found`);
    }
    return status;
  },
  unalias(ctx, args) {
    if (args[0] === '-a') { ctx.sh.aliases.clear(); return; }
    let status = 0;
    for (const arg of args) if (!ctx.sh.aliases.delete(arg)) status = complain(ctx, `${arg}: not found`);
    return status;
  },
  source: (ctx, args) => source(ctx, args), '.': (ctx, args) => source(ctx, args),
  async eval(ctx, args) { return ctx.sh.runText(args.join(' ')); },
  async exec(ctx, args) {
    if (!args.length) return;
    throw new ExitShell(await ctx.sh.invoke(args, { functions: false, builtin: false }));
  },
  async command(ctx, args) {
    if (args[0] === '-v' || args[0] === '-V') {
      let status = 1;
      for (const name of args.slice(1)) {
        const text = args[0] === '-v' ? describe(ctx.sh, name, 'v') : describe(ctx.sh, name, 'long');
        if (text) { ctx.out(`${text}\n`); status = 0; } else if (args[0] === '-V') complain(ctx, `${name}: not found`);
      }
      return status;
    }
    if (args[0] === '-p') args = args.slice(1);
    return args.length ? ctx.sh.invoke(args, { functions: false }) : 0;
  },
  async builtin(ctx, args) {
    if (!args.length) return 0;
    if (!BUILTINS.has(args[0])) return complain(ctx, `${args[0]}: not a shell builtin`);
    return ctx.sh.invoke(args, { functions: false });
  },
  type(ctx, args) {
    let form: 'long' | 't' | 'p' = 'long', all = false;
    while (args[0]?.startsWith('-')) { const f = args.shift()!; if (f.includes('t')) form = 't'; if (f.includes('p') || f.includes('P')) form = 'p'; if (f.includes('a')) all = true; }
    let status = 0;
    for (const name of args) {
      const lines = all ? describeAll(ctx.sh, name) : [describe(ctx.sh, name, form)].filter(text => text !== null);
      if (!lines.length) { status = 1; if (form === 'long') complain(ctx, `${name}: not found`); } else for (const line of lines) if (line) ctx.out(`${line}\n`);
    }
    return status;
  },
  hash(ctx, args) {
    if (args[0] === '-r') { ctx.sh.hashed.clear(); return; }
    if (!ctx.sh.hashed.size) { ctx.out('hash: hash table empty\n'); return; }
    ctx.out('hits\tcommand\n');
    for (const [path, hits] of ctx.sh.hashed) ctx.out(`${String(hits).padStart(4)}\t${path}\n`);
  },
  history(ctx, args) {
    const { sh } = ctx;
    if (args[0] === '-c') { sh.history.length = 0; return; }
    if (args[0] === '-w' || args[0] === '-a') { sh.m.fs.write(args[1] ?? `${sh.get('HOME')}/.bash_history`, sh.history.map(line => `${line}\n`).join(''), sh.cred, sh.cwd, { mode: 0o600 }); return; }
    if (args[0] === '-d') { sh.history.splice(Number(args[1]) - 1, 1); return; }
    if (args[0] !== undefined && !/^\d+$/.test(args[0])) return complain(ctx, args[0].startsWith('-') ? `${args[0]}: invalid option` : `${args[0]}: numeric argument required`, args[0].startsWith('-') ? 2 : 1);
    const from = args[0] === undefined ? 0 : Math.max(0, sh.history.length - Number(args[0]));
    sh.history.forEach((line, i) => { if (i >= from) ctx.out(`${String(i + 1).padStart(5)}  ${line}\n`); });
  },
  jobs(ctx, args) {
    const { sh } = ctx;
    for (const job of [...sh.jobs]) {
      if (args[0] === '-p') { ctx.out(`${job.process.pid}\n`); continue; }
      if (args[0] === '-r' && job.state !== 'Running') continue;
      if (args[0] === '-s' && job.state !== 'Stopped') continue;
      ctx.out(sh.jobLine(job, { long: args[0] === '-l' }));
      if (job.state === 'Done') sh.jobs = sh.jobs.filter(other => other !== job);
    }
  },
  fg,
  async bg(ctx, args) {
    const { sh } = ctx;
    const job = findJob(sh, args[0]);
    if (!job) return complain(ctx, `${args[0] ?? 'current'}: no such job`);
    if (job.state === 'Running') { ctx.err(`${sh.prefix()}bg: job ${job.id} already in background\n`); return 0; }
    const mark = job === sh.jobs.at(-1) ? '+' : job === sh.jobs.at(-2) ? '-' : ' ';
    ctx.out(`[${job.id}]${mark} ${job.src} &\n`);
    job.behind = true; job.state = 'Running';
    const { resume } = job;
    job.resume = undefined;
    resume?.(18);
    for (let i = 0; i < 20; i++) await Promise.resolve();
    return 0;
  },
  async wait(ctx, args) {
    const { sh } = ctx;
    const jobs = args.length ? args.map(arg => sh.jobs.find(job => arg.startsWith('%') ? job === findJob(sh, arg) : job.process.pid === Number(arg))) : [...sh.jobs];
    let status = 0;
    for (const [k, job] of jobs.entries()) {
      if (!job) { if (args[k]) status = complain(ctx, `pid ${args[k]} is not a child of this shell`, 127); continue; }
      while (job.state === 'Running') {
        const { world } = ctx.m;
        if (sh.host.instant) { const next = Math.min(...world.timers.map(timer => timer.at)); if (!Number.isFinite(next)) break; await world.advance(next - world.now()); } else await sh.wait(0.05);
      }
      if (args.length) status = job.status;
      if (!sh.interactive) sh.jobs = sh.jobs.filter(other => other !== job);
    }
    if (sh.interactive) sh.reportJobs();
    return status;
  },
  disown(ctx, args) {
    const noHup = args[0] === '-h';
    const job = findJob(ctx.sh, noHup ? args[1] : args[0]);
    if (!job) return complain(ctx, `${args.at(-1) ?? 'current'}: no such job`);
    if (!noHup) ctx.sh.jobs = ctx.sh.jobs.filter(other => other !== job);
  },
  kill(ctx, args) {
    const { sh, m } = ctx;
    if (args[0] === '-l' || args[0] === '-L') {
      if (args[1]) { const n = Number(args[1]); ctx.out(`${Number.isNaN(n) ? SIGNALS.indexOf(args[1].replace(/^SIG/, '').toUpperCase()) : SIGNALS[n > 128 ? n - 128 : n] ?? ''}\n`); return; }
      let text = '';
      SIGNALS.slice(1).forEach((name, i) => { text += `${String(i + 1).padStart(2)}) SIG${name}`; text += (i + 1) % 5 === 0 || i === SIGNALS.length - 2 ? '\n' : '\t'; if ((i + 1) % 5 !== 0 && `SIG${name}`.length < 4) text += '\t'; });
      ctx.out(text);
      return;
    }
    let signal = 15;
    const first = args[0] ?? '';
    if (first === '-s' || first === '-n') { signal = signalNumber(args[1] ?? ''); args = args.slice(2); } else if (/^-./.test(first) && first !== '--') { signal = signalNumber(first.slice(1)); args = args.slice(1); } else if (first === '--') args = args.slice(1);
    if (signal < 0) return complain(ctx, `${first === '-s' ? '' : first.slice(1)}: invalid signal specification`);
    if (!args.length) { ctx.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n'); return 2; }
    let status = 0;
    for (const arg of args) {
      const job = arg.startsWith('%') ? findJob(sh, arg) : sh.jobs.find(entry => entry.process.pid === Number(arg));
      if (arg.startsWith('%') && !job) { status = complain(ctx, `${arg}: no such job`); continue; }
      if (!job && !/^-?\d+$/.test(arg)) { status = complain(ctx, `${arg}: arguments must be process or job IDs`); continue; }
      const pid = job?.process.pid ?? Number(arg);
      const target = m.procs.get(pid);
      if (!target) { status = complain(ctx, `(${pid}) - No such process`); continue; }
      if (sh.cred.uid !== 0 && target.uid !== sh.cred.uid) { status = complain(ctx, `(${pid}) - Operation not permitted`); continue; }
      signalProcess(sh, pid, signal, job);
    }
    return status;
  },
  umask(ctx, args) {
    const { sh } = ctx;
    const symbolic = args[0] === '-S';
    if (symbolic) args = args.slice(1);
    if (!args.length) {
      const part = (shift: number) => ['r', 'w', 'x'].filter((_, i) => !((sh.umask >> shift) & (4 >> i))).join('');
      ctx.out(symbolic ? `u=${part(6)},g=${part(3)},o=${part(0)}\n` : `${sh.umask.toString(8).padStart(4, '0')}\n`);
      return;
    }
    if (/^[0-7]{1,4}$/.test(args[0])) { sh.umask = parseInt(args[0], 8) & 0o777; return; }
    if (/^\d+$/.test(args[0])) return complain(ctx, `${args[0]}: octal number out of range`);
    let mode = 0o777 & ~sh.umask;
    for (const clause of args[0].split(',')) {
      const m2 = /^([ugoa]*)([-+=])([rwx]*)$/.exec(clause);
      if (!m2) return complain(ctx, `\`${args[0][0]}': invalid symbolic mode character`);
      const bits = [...m2[3]].reduce((n, c) => n | { r: 4, w: 2, x: 1 }[c]!, 0);
      for (const who of m2[1].replace('a', 'ugo') || 'ugo') { const shift = { u: 6, g: 3, o: 0 }[who]!; if (m2[2] === '=') mode &= ~(7 << shift); mode = m2[2] === '-' ? mode & ~(bits << shift) : mode | (bits << shift); }
    }
    sh.umask = 0o777 & ~mode;
  },
  ulimit(ctx, args) {
    const LIMITS: [string, string, string][] = [
      ['R', 'real-time non-blocking time  (microseconds, -R) ', 'unlimited'], ['c', 'core file size              (blocks, -c) ', '0'], ['d', 'data seg size               (kbytes, -d) ', 'unlimited'], ['e', 'scheduling priority                 (-e) ', '0'],
      ['f', 'file size                   (blocks, -f) ', 'unlimited'], ['i', 'pending signals                     (-i) ', '15313'], ['l', 'max locked memory           (kbytes, -l) ', '499456'], ['m', 'max memory size             (kbytes, -m) ', 'unlimited'],
      ['n', 'open files                          (-n) ', '1024'], ['p', 'pipe size                (512 bytes, -p) ', '8'], ['q', 'POSIX message queues         (bytes, -q) ', '819200'], ['r', 'real-time priority                  (-r) ', '0'],
      ['s', 'stack size                  (kbytes, -s) ', '8192'], ['t', 'cpu time                   (seconds, -t) ', 'unlimited'], ['u', 'max user processes                  (-u) ', '15313'], ['v', 'virtual memory              (kbytes, -v) ', 'unlimited'], ['x', 'file locks                          (-x) ', 'unlimited'],
    ];
    const flags = args.filter(arg => arg.startsWith('-')).join('').replace(/-/g, ''), value = args.find(arg => !arg.startsWith('-'));
    const hard = flags.includes('H');
    const get = (key: string, fallback: string) => ctx.sh.limits.get((hard ? 'H' : 'S') + key) ?? ctx.sh.limits.get(`S${key}`) ?? (hard && key === 'n' ? '1048576' : hard && key === 's' ? 'unlimited' : fallback);
    if (flags.includes('a')) { for (const [key, label, fallback] of LIMITS) ctx.out(`${label}${get(key, fallback)}\n`); return; }
    const key = flags.replace(/[SH]/g, '') || 'f';
    const row = LIMITS.find(entry => entry[0] === key);
    if (!row) return complain(ctx, `-${key}: invalid option`, 2);
    if (value === undefined) { ctx.out(`${get(key, row[2])}\n`); return; }
    if (value !== 'unlimited' && !/^\d+$/.test(value)) return complain(ctx, `${value}: invalid number`);
    const max = ctx.sh.limits.get(`H${key}`) ?? (key === 'n' ? '1048576' : 'unlimited');
    const n = (text: string) => text === 'unlimited' ? Infinity : Number(text);
    if (ctx.sh.cred.uid !== 0 && n(value) > n(max)) return complain(ctx, `${row[1].split(/\s{2,}|\(/)[0].trim()}: cannot modify limit: Operation not permitted`);
    if (!flags.includes('H')) ctx.sh.limits.set(`S${key}`, value);
    else { ctx.sh.limits.set(`H${key}`, value); if (flags.includes('S')) ctx.sh.limits.set(`S${key}`, value); }
    if (!flags.includes('S') && !hard) { ctx.sh.limits.set(`H${key}`, value); ctx.sh.limits.set(`S${key}`, value); }
  },
  trap(ctx, args) {
    const { sh } = ctx;
    if (args[0] === '-l') return BUILTINS.get('kill')!(ctx, ['-l']);
    if (!args.length || args[0] === '-p') { for (const [name, body] of sh.traps) ctx.out(`trap -- '${body.replace(/'/g, "'\\''")}' ${name === 'EXIT' || name === 'ERR' ? name : `SIG${name}`}\n`); return; }
    const reset = args[0] === '-' || args.length === 1;
    for (const spec of args.length === 1 ? args : args.slice(1)) {
      const name = /^\d+$/.test(spec) ? SIGNALS[Number(spec)] : spec.toUpperCase().replace(/^SIG/, '');
      if (!name || (!SIGNALS.includes(name) && !['ERR', 'DEBUG', 'RETURN'].includes(name))) return complain(ctx, `${spec}: invalid signal specification`);
      if (reset) sh.traps.delete(name); else sh.traps.set(name, args[0]);
    }
  },
  dirs(ctx) { ctx.out(`${[ctx.sh.cwd, ...ctx.sh.dirs].map(dir => tilde(ctx.sh, dir)).join(' ')}\n`); },
  pushd(ctx, args) {
    const old = ctx.sh.cwd;
    if (!args.length) { const top = ctx.sh.dirs.shift(); if (!top) return complain(ctx, 'no other directory'); args = [top]; }
    const status = cd({ ...ctx, name: 'pushd' }, args);
    if (status) return status;
    ctx.sh.dirs.unshift(old);
    return BUILTINS.get('dirs')!(ctx, []);
  },
  popd(ctx) {
    const top = ctx.sh.dirs.shift();
    if (!top) return complain(ctx, 'directory stack empty');
    cd(ctx, [top]);
    return BUILTINS.get('dirs')!(ctx, []);
  },
  getopts(ctx, args) {
    const { sh } = ctx;
    const [spec, name, ...given] = args;
    const list = given.length ? given : sh.args;
    let index = Number(sh.get('OPTIND') ?? 1), sub = sh.optAt;
    const word = list[index - 1];
    if (!word || !/^-./.test(word) || word === '--') { if (word === '--') sh.set('OPTIND', String(index + 1)); sh.set(name, '?'); return 1; }
    const c = word[++sub];
    const at = spec.indexOf(c), quiet = spec.startsWith(':');
    const next = () => { if (sub >= word.length - 1) { index++; sub = 0; } };
    if (c === ':' || at < 0) { sh.set(name, '?'); if (quiet) sh.set('OPTARG', c); else { sh.vars.delete('OPTARG'); ctx.err(`${sh.name}: illegal option -- ${c}\n`); } next(); }
    else if (spec[at + 1] === ':') {
      let value: string | undefined = word.slice(sub + 1);
      if (!value) value = list[index++];
      index++; if (word.slice(sub + 1)) { /* attached */ } else index--;
      sub = 0;
      if (value === undefined) { sh.set(name, quiet ? ':' : '?'); if (quiet) sh.set('OPTARG', c); else ctx.err(`${sh.name}: option requires an argument -- ${c}\n`); }
      else { index = list.indexOf(word) + (word.slice(2) ? 2 : 3); sh.set(name, c); sh.set('OPTARG', value); }
    } else { sh.set(name, c); sh.vars.delete('OPTARG'); next(); }
    sh.optAt = sub;
    sh.set('OPTIND', String(index));
    return 0;
  },
  times: ctx => ctx.out('0m0.012s 0m0.008s\n0m0.031s 0m0.019s\n'),
  async mapfile(ctx, args) { const strip = args.includes('-t'), name = args.filter(arg => !arg.startsWith('-'))[0] ?? 'MAPFILE'; const text = await ctx.in.all(); ctx.sh.vars.set(name, { value: '', list: text === '' ? [] : text.replace(/\n$/, '').split('\n').map(line => strip ? line : `${line}\n`) }); },
  help(ctx, args) {
    if (args.length) { ctx.out(`${args[0]}: シェルの組み込みコマンドです。「man bash」に説明があります。\n`); return; }
    ctx.out('シェルの組み込みコマンド:\n');
    ctx.out(`${[...BUILTINS.keys()].filter(name => /^[a-z]/.test(name)).sort().join(' ')}\n`);
  },
});
builtins({ readarray: BUILTINS.get('mapfile')! });

const tilde = (sh: Shell, path: string) => { const home = sh.get('HOME') ?? ''; return home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path; };

export function signalNumber(spec: string): number {
  if (/^\d+$/.test(spec)) return Number(spec) < 65 ? Number(spec) : -1;
  return SIGNALS.indexOf(spec.toUpperCase().replace(/^SIG/, ''));
}
// A signal to a process that may be one of this shell's jobs, stopped or running.
export function signalProcess(sh: Shell, pid: number, signal: number, job = sh.root().jobs.find(entry => entry.process.pid === pid)) {
  if (job && job.state === 'Stopped') {
    if (signal === 18) { job.state = 'Running'; const { resume } = job; job.resume = undefined; resume?.(18); return; }
    // A stopped process gets TERM only once it goes on; KILL works at once.
    if (signal === 9 || signal === 15 || signal === 1) { job.killed = signal; job.resume?.(signal); return; }
    return;
  }
  sh.m.kill(pid, signal);
}

function declare(ctx: Ctx, args: string[], local: boolean): number {
  const { sh } = ctx;
  const flags = new Set<string>();
  while (args[0] && /^[-+][a-zA-Z]+$/.test(args[0])) { for (const c of args.shift()!.slice(1)) flags.add(c); }
  const show = (name: string) => {
    const v = sh.vars.get(name);
    if (!v) return complain(ctx, `${name}: not found`);
    ctx.out(`declare -${`${v.list ? 'a' : ''}${v.integer ? 'i' : ''}${v.readonly ? 'r' : ''}${v.exported ? 'x' : ''}` || '-'} ${name}=${v.list ? `(${v.list.map((item, i) => `[${i}]="${item}"`).join(' ')})` : `"${v.value}"`}\n`);
    return 0;
  };
  if (flags.has('f') || flags.has('F')) {
    for (const [name, fn] of sh.functions) if (!args.length || args.includes(name)) ctx.out(flags.has('F') ? (args.length ? `${name}\n` : `declare -f ${name}\n`) : `${name} () \n${pretty(fn.src)}\n`);
    return args.some(name => !sh.functions.has(name)) ? 1 : 0;
  }
  if (flags.has('p') || !args.length) { let status = 0; for (const name of args.length ? args : [...sh.vars.keys()].sort()) status = show(name) || status; return status; }
  for (const arg of args) {
    const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
    if (!NAME.test(name)) return complain(ctx, `\`${arg}': not a valid identifier`);
    if (local) sh.local(name);
    const old = local && at < 0 ? undefined : sh.vars.get(name);
    if (old?.readonly && at >= 0) throw new Fault(`${name}: readonly variable`);
    let value = at < 0 ? old?.value ?? '' : arg.slice(at + 1);
    if (flags.has('i') && value) value = String(sh.compute(value));
    if (flags.has('u')) value = value.toUpperCase();
    if (flags.has('l')) value = value.toLowerCase();
    sh.vars.set(name, { value, ...(flags.has('a') && { list: old?.list ?? [] }), exported: flags.has('x') || old?.exported, readonly: flags.has('r') || old?.readonly, integer: flags.has('i') || old?.integer });
  }
  return 0;
}
const pretty = (src: string) => src.includes('\n') ? src : src.replace(/^\{\s*/, '{ \n    ').replace(/;?\s*\}$/, '\n}').replace(/;\s*/g, ';\n    ');

async function source(ctx: Ctx, args: string[]) {
  const { sh, m } = ctx;
  if (!args.length) { ctx.err(`${sh.prefix()}${ctx.name}: filename argument required\n`); return 2; }
  let path = args[0];
  if (!path.includes('/')) path = (sh.get('PATH') ?? '').split(':').map(dir => `${dir}/${path}`).find(p => m.fs.has(p, sh.cred)?.type === 'f') ?? path;
  let text: string;
  try { text = m.fs.read(path, sh.cred, sh.cwd); } catch (error) { ctx.err(`${sh.prefix()}${error instanceof FsError && error.code === 'EISDIR' ? `${ctx.name}: ` : ''}${args[0]}: ${(error as Error).message.toLowerCase().replace(/^./, c => error instanceof FsError && error.code === 'EISDIR' ? c : c.toUpperCase())}\n`); return 1; }
  const saved = { args: sh.args, script: sh.script, line: sh.line };
  if (args.length > 1) sh.args = args.slice(1);
  sh.script = args[0]; sh.sourcing++;
  try { return await sh.runText(text); } catch (error) { if (error instanceof ReturnFrom) return error.status; throw error; } finally { if (args.length > 1) sh.args = saved.args; sh.script = saved.script; sh.line = saved.line; sh.sourcing--; }
}

export function describe(sh: Shell, name: string, form: 'long' | 'v' | 't' | 'p'): string | null {
  const alias = sh.interactive || sh.root().interactive ? sh.aliases.get(name) : undefined;
  if (alias !== undefined && form !== 'p') return form === 'v' ? `alias ${name}='${alias}'` : form === 't' ? 'alias' : `${name} is aliased to \`${alias}'`;
  if (RESERVED.includes(name)) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'keyword' : `${name} is a shell keyword`;
  const fn = sh.functions.get(name);
  if (fn) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'function' : `${name} is a function\n${name} () \n${pretty(fn.src)}`;
  if (BUILTINS.has(name)) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'builtin' : `${name} is a shell builtin`;
  const found = sh.find(name);
  if (typeof found === 'string') return null;
  return form === 'v' || form === 'p' ? found.path : form === 't' ? 'file' : `${name} is ${found.path}`;
}
function describeAll(sh: Shell, name: string): string[] {
  const out: string[] = [];
  const first = describe(sh, name, 'long');
  if (first && !first.includes(' is /')) out.push(first);
  if (first?.includes('aliased') && BUILTINS.has(name)) out.push(`${name} is a shell builtin`);
  for (const dir of (sh.get('PATH') ?? '').split(':')) { const node = sh.m.fs.has(`${dir}/${name}`, sh.cred); if (node?.type === 'f' && sh.m.fs.can(node, 1, sh.cred)) out.push(`${name} is ${dir}/${name}`); }
  return out;
}

export { parse, Buffer };
