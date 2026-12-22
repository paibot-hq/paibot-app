// The commands bash runs itself: directories, variables, jobs, history, control flow.
import { escapes, parse } from './parse.ts';
import { signalText } from './life.ts';
import { SIGNALS } from './machine.ts';
import { builtins, BUILTINS, Buffer, ExitShell, Fault, hasBuiltin, LoopJump, quoted, ReturnFrom, type Ctx, type Job, type Shell, type Variable } from './shell.ts';
import { FsError, normalize, rejoin } from './vfs.ts';

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const OPTIONS: Record<string, string> = { a: 'allexport', e: 'errexit', f: 'noglob', n: 'noexec', u: 'nounset', v: 'verbose', x: 'xtrace', C: 'noclobber', m: 'monitor', b: 'notify', h: 'hashall', B: 'braceexpand', H: 'histexpand' };
const RESERVED = ['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in', 'function', '{', '}', '!', '[[', ']]', 'time', 'select', 'coproc'];
// bash's own errors start with "bash: name:".
const complain = (ctx: Ctx, message: string, status = 1) => { ctx.err(`${ctx.sh.prefix()}${ctx.name}: ${message}\n`); return status; };
// dash says it in its own words, and an error of a special builtin (`end`) ends a script.
const dashly = (ctx: Ctx, message: string, { status = 2, end = false } = {}) => { if (end) throw new Fault(`${ctx.name}: ${message}`, status); return complain(ctx, message, status); };

function cd(ctx: Ctx, args: string[]) {
  const { sh, m } = ctx;
  const physical = args[0] === '-P';
  if (args[0] === '-P' || args[0] === '-L' || args[0] === '--') args = args.slice(1);
  if (args.length > 1 && !sh.dash) return complain(ctx, 'too many arguments');
  let target = args[0] ?? sh.get('HOME') ?? '/';
  if (target === '-') { const old = sh.get('OLDPWD'); if (!old) return complain(ctx, 'OLDPWD not set'); target = old; ctx.out(`${old}\n`); }
  let path = normalize(target, sh.cwd);
  try {
    const found = m.fs.resolve(target || '.', sh.cred, sh.cwd);
    if (found.node.type !== 'd') throw new FsError('ENOTDIR');
    if (!m.fs.can(found.node, 1, sh.cred)) throw new FsError('EACCES');
    if (physical || !m.fs.has(path)) path = found.path;
  } catch (error) { if (error instanceof FsError) return sh.dash ? dashly(ctx, `can't cd to ${target}`) : complain(ctx, `${/[\r\n]/.test(target) ? quoted(target) : args[0] ?? target}: ${error.message}`); throw error; }
  sh.set('OLDPWD', sh.cwd, true);
  sh.cwd = path;
  sh.set('PWD', path, true);
}

export function printf(ctx: { err(text: string): void }, format: string, args: string[], dash = false): { text: string; status: number } {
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
        if (Number.isNaN(n)) { ctx.err(`printf: ${raw}: ${dash ? 'expected numeric value' : 'invalid number'}\n`); status = 1; return parseFloat(raw) || 0; }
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
        case 'q': if (dash) throw new Fault('printf: %q: invalid directive'); body = !arg || /[\u0000-\u001f\u007f]/.test(arg) ? quoted(arg ?? '') : arg.replace(/[\s'"\\|&;()<>!{}*[\]?^$`,]|^[~#]/g, '\\$&'); break;
        default: body = precision === undefined ? arg ?? '' : (arg ?? '').slice(0, precision);
      }
      out += flags.includes('-') ? body.padEnd(width) : flags.includes('0') && 'dixXofFeu'.includes(m[4]) ? body.replace(/^([-+]?)(.*)$/, (_, sign: string, rest: string) => sign + rest.padStart(width - sign.length, '0')) : body.padStart(width);
    }
    return true;
  };
  do { const before = at; if (!once() || at === before) break; } while (at < args.length);
  return { text: rejoin(out), status };
}

function echo(ctx: Ctx, args: string[]) {
  let newline = true, escaped = ctx.sh.dash;
  if (ctx.sh.dash) { if (args[0] === '-n') { newline = false; args = args.slice(1); } }
  else while (args.length && /^-[neE]+$/.test(args[0])) { for (const c of args[0].slice(1)) { if (c === 'n') newline = false; if (c === 'e') escaped = true; if (c === 'E') escaped = false; } args = args.slice(1); }
  let text = args.join(' ');
  if (escaped) { text = escapes(ctx.sh.dash ? text.replace(/\\(x|u|0?[0-7]{1,3}|.)/g, (whole, c: string) => c === 'x' || c === 'u' ? `\\${whole}` : whole) : text, true); if (text.endsWith('\u0000')) { text = text.slice(0, -1); newline = false; } }
  ctx.out(text + (newline ? '\n' : ''));
}

async function read(ctx: Ctx, args: string[]) {
  const { sh } = ctx;
  if (sh.dash) for (const arg of args) { if (!/^-./.test(arg)) break; const bad = /[^-rp]/.exec(arg); if (bad) return dashly(ctx, `Illegal option -${bad[0]}`); if (arg.endsWith('p')) break; }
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

function findJob(sh: Shell, spec: string | undefined, jobs = sh.jobs): Job | undefined {
  sh.look();
  if (spec === undefined || ['%%', '%+', '%', '+'].includes(spec)) return jobs.find(job => job === sh.current);
  if (spec === '%-') return jobs.find(job => job === sh.previous);
  const key = spec.replace(/^%/, '');
  return jobs.find(job => /^\d+$/.test(key) ? spec.startsWith('%') ? job.id === Number(key) : job.id === Number(key) || job.process.pid === Number(key) : key.startsWith('?') ? job.src.includes(key.slice(1)) : job.src.startsWith(key));
}
// Those of the shell it came from, for one in a pipe or $( ).
const jobsOf = (sh: Shell) => sh.jobs.length ? sh.jobs : sh.inherited;
export const resolveJob = findJob;

async function fg(ctx: Ctx, args: string[]) {
  const { sh } = ctx;
  const job = findJob(sh, args[0]);
  if (!job) return complain(ctx, `${args[0] ?? 'current'}: no such job`);
  ctx.out(`${job.src}\n`);
  if (job.copied) { sh.m.procs.delete(job.process.pid); sh.dropJob(job); sh.host.write('^C\n'); return 130; }
  const stopped = new Promise<'stopped'>(resolve => { job.stop = () => resolve('stopped'); });
  const outer = sh.frontJob;
  job.behind = false; sh.frontJob = job; sh.setCurrent(job);
  // Waking makes what already runs look again: in front it hears the keys.
  for (const life of [...job.lives ?? []]) if (life.stopped) life.receive(18); else { if (life.p) life.p.stat += '+'; life.wake(); }
  const result = await Promise.race([job.done, stopped]);
  sh.frontJob = outer;
  if (result === 'stopped') { job.behind = true; job.told = true; sh.host.write(`\n${sh.jobLine(job)}`); return 148; }
  sh.dropJob(job);
  if (job.killed && job.killed !== 13) sh.host.write(`${job.killed === 2 ? sh.caret : signalText(job.killed)}\n`);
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
    const { text, status } = printf({ err: message => ctx.err(ctx.sh.prefix() + message) }, args[0], args.slice(1), ctx.sh.dash);
    if (into) ctx.sh.set(into, text); else ctx.out(text);
    return status;
  },
  test: (ctx, args) => ctx.sh.test(args),
  '['(ctx, args) {
    if (args.at(-1) !== ']') return complain(ctx, ctx.sh.dash ? 'missing ]' : "missing `]'", 2);
    return ctx.sh.test(args.slice(0, -1), '[');
  },
  async exit(ctx, args) {
    if (ctx.sh.dash && args[0] !== undefined && !/^\d+$/.test(args[0])) return dashly(ctx, `Illegal number: ${args[0]}`, { end: true });
    if (args[0] !== undefined && !/^-?\d+$/.test(args[0])) { complain(ctx, `${args[0]}: numeric argument required`); throw new ExitShell(2); }
    if (ctx.sh.interactive) {
      ctx.sh.look();
      if (ctx.sh.jobs.some(job => job.state === 'Stopped') && !ctx.sh.warned) { ctx.sh.warned = true; ctx.err(`${ctx.sh.login ? 'logout' : 'exit'}\nThere are stopped jobs.\n`); return 1; }
      for (const job of ctx.sh.jobs) if (job.state === 'Stopped') ctx.sh.signalJob(job, 15);
      if (!ctx.sh.dash) ctx.err(ctx.sh.login ? 'logout\n' : 'exit\n');
    }
    const { status } = ctx.sh;
    if (ctx.sh.login) { ctx.sh.status = status; await ctx.sh.goodbye(); }
    throw new ExitShell(args[0] === undefined ? ctx.sh.status : Number(args[0]) & 255);
  },
  async logout(ctx) {
    if (!ctx.sh.login) return complain(ctx, "not login shell: use `exit'");
    await ctx.sh.goodbye();
    throw new ExitShell(ctx.sh.status);
  },
  return(ctx, args) {
    if (ctx.sh.dash && !ctx.sh.scopes.length && !ctx.sh.sourcing) throw new ExitShell(args[0] === undefined ? ctx.sh.status : Number(args[0]) & 255);
    if (!ctx.sh.scopes.length && !ctx.sh.sourcing) return complain(ctx, "can only `return' from a function or sourced script");
    throw new ReturnFrom(args[0] === undefined ? ctx.sh.status : Number(args[0]) & 255);
  },
  break: (ctx, args) => outside(ctx) ?? jump('break', args),
  continue: (ctx, args) => outside(ctx) ?? jump('continue', args),
  shift(ctx, args) {
    const n = Number(args[0] ?? 1);
    if (n > ctx.sh.args.length) return ctx.sh.dash ? dashly(ctx, "can't shift that many", { end: true }) : 1;
    ctx.sh.args = ctx.sh.args.slice(n);
  },
  export(ctx, args) {
    if (!args.length || args[0] === '-p') {
      const marked = [...ctx.sh.vars].filter(([, v]) => v.exported).sort(([a], [b]) => a < b ? -1 : 1);
      for (const [name, v] of marked) ctx.out(ctx.sh.dash ? `export ${name}${v.unset ? '' : `='${v.value.replace(/'/g, "'\"'\"'")}'`}\n` : `declare -${letters(v)} ${name}${v.unset ? '' : `=${inQuotes(v.value)}`}\n`);
      return;
    }
    let status = 0;
    if (args[0] === '-f') { for (const name of args.slice(1)) { const fn = ctx.sh.functions.get(name); if (fn) fn.exported = true; else status = complain(ctx, `${name}: not a function`); } return status; }
    const drop = args[0] === '-n';
    if (drop) args = args.slice(1);
    for (const arg of args) {
      const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
      if (!NAME.test(name)) { if (ctx.sh.dash) return dashly(ctx, `${name}: bad variable name`, { end: true }); status = complain(ctx, `\`${arg}': not a valid identifier`); continue; }
      if (at >= 0) { ctx.sh.set(name, arg.slice(at + 1), !drop); ctx.sh.checkLocale(name); }
      else { const v = ctx.sh.vars.get(name); if (v) v.exported = !drop; else if (!drop) ctx.sh.vars.set(name, { value: '', exported: true, unset: true }); }
    }
    return status;
  },
  unset(ctx, args) {
    const functions = args[0] === '-f';
    if (args[0] === '-f' || args[0] === '-v') args = args.slice(1);
    for (const name of args) {
      if (ctx.sh.dash && !NAME.test(name)) return dashly(ctx, `${name}: bad variable name`, { end: true });
      const element = /^(\w+)\[(.*)\]$/.exec(name), list = element && ctx.sh.vars.get(element[1])?.list;
      if (element && list) { const at = ctx.sh.compute(element[2]); delete list[at < 0 ? list.length + at : at]; while (list.length && list.at(-1) === undefined) list.pop(); continue; }
      if (ctx.sh.vars.get(name)?.readonly) return complain(ctx, `${name}: cannot unset: readonly variable`);
      if (functions || (!ctx.sh.vars.has(name) && ctx.sh.functions.has(name))) ctx.sh.functions.delete(name); else ctx.sh.vars.delete(name);
      if (name === 'PATH') ctx.sh.hashed.clear();
    }
  },
  readonly(ctx, args) {
    if (!args.length || args[0] === '-p') { for (const [name, v] of ctx.sh.vars) if (v.readonly) ctx.out(ctx.sh.dash ? `readonly ${name}${v.unset ? '' : `='${v.value}'`}\n` : `${declared(name, v)}\n`); return; }
    for (const arg of args) {
      const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
      if (at >= 0) ctx.sh.set(name, arg.slice(at + 1));
      ctx.sh.vars.set(name, { ...ctx.sh.vars.get(name) ?? { value: '', unset: true }, readonly: true });
    }
  },
  local(ctx, args) {
    if (!ctx.sh.scopes.length) return ctx.sh.dash ? dashly(ctx, 'not in a function', { end: true }) : complain(ctx, 'can only be used in a function');
    return declare(ctx, args, true);
  },
  declare: (ctx, args) => declare(ctx, args, ctx.sh.scopes.length > 0 && !args.includes('-g')),
  typeset: (ctx, args) => declare(ctx, args, ctx.sh.scopes.length > 0),
  let(ctx, args) { let v = 0; for (const arg of args) v = ctx.sh.compute(arg); return v !== 0 ? 0 : 1; },
  set(ctx, args) {
    const { sh } = ctx;
    if (!args.length) {
      const names = [...sh.vars].filter(([, v]) => !v.unset && (!v.list || v.list.length)).sort(([a], [b]) => a < b ? -1 : 1);
      for (const [name, v] of names) ctx.out(`${name}=${v.list ? inList(v.list) : v.value && quoted(v.value)}\n`);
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
        if (!name) { for (const option of [...new Set([...Object.values(OPTIONS), 'pipefail', 'emacs', 'vi', 'ignoreeof', 'history'])].sort()) ctx.out(on ? `${option.padEnd(15)}\t${sh.options.has(option) || ['braceexpand', 'hashall', ...sh.interactive || sh.talks ? ['monitor', 'emacs', 'history'] : []].includes(option) || (option === 'histexpand' && (sh.interactive || sh.talks) && !sh.noBang) ? 'on' : 'off'}\n` : `set ${sh.options.has(option) ? '-' : '+'}o ${option}\n`); return; }
        if (sh.dash && !Object.values(OPTIONS).includes(name)) return dashly(ctx, `Illegal option ${arg} ${name}`, { end: true });
        args = args.slice(1);
        if (name === 'histexpand') sh.noBang = !on;
        if (on) sh.options.add(name); else sh.options.delete(name);
        continue;
      }
      for (const c of arg.slice(1)) {
        if (!OPTIONS[c]) return sh.dash ? dashly(ctx, `Illegal option ${arg[0]}${c}`, { end: true }) : complain(ctx, `${arg[0]}${c}: invalid option`, 2);
        if (c === 'H') sh.noBang = !on;
        if (on) sh.options.add(OPTIONS[c]); else sh.options.delete(OPTIONS[c]);
      }
    }
  },
  shopt(ctx, args) {
    const on = args[0] === '-s', off = args[0] === '-u';
    if (on || off) { for (const name of args.slice(1)) { if (name === 'login_shell') continue; if (!(name in shopts)) return complain(ctx, `${name}: invalid shell option name`); if (on) ctx.sh.shopt.add(name); else ctx.sh.shopt.delete(name); } return; }
    const quiet = args[0] === '-q', plain = args[0] === '-p';
    if (quiet || plain) args = args.slice(1);
    let status = 0;
    for (const name of args.length ? args : Object.keys(shopts).sort()) {
      if (!(name in shopts)) { status = complain(ctx, `${name}: invalid shell option name`); continue; }
      const set = name === 'login_shell' ? ctx.sh.login : ctx.sh.shopt.has(name) || (shopts[name] && name !== 'expand_aliases');
      if (args.length && !set) status = 1;
      if (!quiet) ctx.out(plain ? `shopt -${set ? 's' : 'u'} ${name}\n` : `${name.padEnd(15)}\t${set ? 'on' : 'off'}\n`);
    }
    return status;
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
  async eval(ctx, args) { ctx.sh.nest++; try { return await ctx.sh.runText(args.join(' '), 'eval'); } finally { ctx.sh.nest--; } },
  async exec(ctx, args) {
    if (!args.length) return;
    const found = ctx.sh.find(args[0]);
    if (typeof found === 'string' && args[0].includes('/') && !ctx.sh.dash) { ctx.err(`${ctx.sh.prefix()}${normalize(args[0], ctx.sh.cwd)}${found.slice(args[0].length)}\n`); const status = found.endsWith('No such file or directory') || found.endsWith('not found') ? 127 : 126; if (ctx.sh.interactive) return status; throw new ExitShell(status); }
    if (typeof found === 'string') { const status = complain(ctx, ctx.sh.dash ? found.replace(/(command not found|No such file or directory)$/, 'not found') : found.replace(/command not found$/, 'not found'), found.endsWith('denied') || found.endsWith('directory') && !found.includes('No such') ? 126 : 127); if (ctx.sh.interactive) return status; throw new ExitShell(status); }
    // The program takes the shell's place, as the same process.
    if (ctx.sh.life.owner === ctx.sh) ctx.sh.only = ctx.sh.life.p;
    throw new ExitShell(await ctx.sh.invoke(args, { functions: false, builtin: false }));
  },
  async command(ctx, args) {
    if (args[0] === '-v' || args[0] === '-V') {
      let status = ctx.sh.dash ? 127 : 1;
      for (const name of ctx.sh.dash ? args.slice(1, 2) : args.slice(1)) {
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
    if (!hasBuiltin(ctx.sh, args[0])) return complain(ctx, `${args[0]}: not a shell builtin`);
    return ctx.sh.invoke(args, { functions: false });
  },
  type(ctx, args) {
    let form: 'long' | 't' | 'p' = 'long', all = false, forced = false;
    while (args[0]?.startsWith('-')) { const f = args.shift()!; if (f.includes('t')) form = 't'; if (/p/i.test(f)) form = 'p'; if (f.includes('P')) forced = true; if (f.includes('a')) all = true; }
    let status = 0;
    for (const name of args) {
      const lines = all ? describeAll(ctx.sh, name) : [forced ? pathOf(ctx.sh, name) : describe(ctx.sh, name, form)].filter(text => text !== null);
      if (!lines.length && ctx.sh.dash) { status = 127; ctx.out(`${name}: not found\n`); }
      else if (!lines.length) { status = 1; if (form === 'long') complain(ctx, `${name}: not found`); } else for (const line of lines) if (line) ctx.out(`${line}\n`);
    }
    return status;
  },
  hash(ctx, args) {
    const { hashed } = ctx.sh, flags = args.filter(arg => /^-./.test(arg)).join('').replace(/-/g, ''), names = args.filter(arg => !/^-./.test(arg)), bad = /[^dlrt]/.exec(flags);
    if (bad && ctx.sh.dash) return dashly(ctx, `Illegal option -${bad[0]}`);
    if (bad) { complain(ctx, `-${bad[0]}: invalid option`); ctx.err('hash: usage: hash [-lr] [-p pathname] [-dt] [name ...]\n'); return 2; }
    if (flags.includes('r')) hashed.clear();
    let status = 0;
    for (const name of names) {
      const entry = hashed.get(name);
      if (flags.includes('d')) { if (!hashed.delete(name)) status = complain(ctx, `${name}: not found`); }
      else if (flags.includes('t')) { if (entry) ctx.out(names.length > 1 ? `${name}\t${entry.path}\n` : `${entry.path}\n`); else status = complain(ctx, `${name}: not found`); }
      else if (!hasBuiltin(ctx.sh, name) && !name.includes('/')) { const found = ctx.sh.find(name, false); if (typeof found === 'string') status = complain(ctx, `${name}: not found`); else hashed.set(name, { path: found.path, hits: 0 }); }
    }
    if (names.length || flags.includes('r')) return status;
    if (!hashed.size) { ctx.out('hash: hash table empty\n'); return; }
    if (!flags.includes('l')) ctx.out('hits\tcommand\n');
    for (const [name, { path, hits }] of hashed) ctx.out(flags.includes('l') ? `builtin hash -p ${path} ${name}\n` : `${String(hits).padStart(4)}\t${path}\n`);
  },
  history(ctx, args) {
    const { sh } = ctx;
    if (args[0] === '-c') { sh.history.length = 0; sh.historyBase = sh.historySaved = 0; return; }
    if (/^-[wanr]$/.test(args[0] ?? '')) {
      const file = args[1] ?? sh.get('HISTFILE') ?? `${sh.get('HOME')}/.bash_history`, add = args[0] === '-a';
      if (args[0] === '-n' || args[0] === '-r') { sh.history.push(...sh.m.fs.read(file, sh.cred, sh.cwd).split('\n').filter(Boolean).slice(args[0] === '-n' ? sh.historySaved : 0)); sh.historySaved = sh.history.length; return; }
      sh.m.fs.write(file, sh.history.slice(add ? sh.historySaved : 0).map(line => `${line}\n`).join(''), sh.cred, sh.cwd, { mode: 0o600, append: add });
      sh.historySaved = sh.history.length;
      return;
    }
    if (args[0] === '-d') {
      const n = Number(args[1]), at = n < 0 ? sh.history.length + n : n - 1 - sh.historyBase;
      if (!/^-?\d+$/.test(args[1] ?? '') || at < 0 || at >= sh.history.length) return complain(ctx, args[1] === undefined ? '-d: option requires an argument' : `${args[1]}: history position out of range`, args[1] === undefined ? 2 : 1);
      sh.history.splice(at, 1);
      return;
    }
    if (args[0] !== undefined && !/^\d+$/.test(args[0])) { complain(ctx, args[0].startsWith('-') ? `${args[0]}: invalid option` : `${args[0]}: numeric argument required`); if (args[0].startsWith('-')) ctx.err('history: usage: history [-c] [-d offset] [n] or history -anrw [filename] or history -ps arg [arg...]\n'); return args[0].startsWith('-') ? 2 : 1; }
    const from = args[0] === undefined ? 0 : Math.max(0, sh.history.length - Number(args[0]));
    sh.history.forEach((line, i) => { if (i >= from) ctx.out(`${String(sh.historyBase + i + 1).padStart(5)}  ${line}\n`); });
  },
  fc,
  jobs(ctx, args) {
    const { sh } = ctx, flags = args.filter(arg => /^-./.test(arg)).join(''), specs = args.filter(arg => !/^-./.test(arg));
    const wrong = /[^-lprsn]/.exec(flags);
    if (wrong) { ctx.err(`${sh.prefix()}jobs: -${wrong[0]}: invalid option\njobs: usage: jobs [-lnprs] [jobspec ...] or jobs -x command [args]\n`); return 2; }
    sh.look();
    let status = 0;
    for (const job of specs.length ? specs.map(spec => findJob(sh, spec, jobsOf(sh)) ?? spec) : [...jobsOf(sh)]) {
      if (typeof job === 'string') { status = complain(ctx, `${job}: no such job`); continue; }
      if ((flags.includes('r') && job.state !== 'Running') || (flags.includes('s') && job.state !== 'Stopped')) continue;
      ctx.out(flags.includes('p') ? `${job.process.pid}\n` : sh.jobLine(job, { long: flags.includes('l') }));
      job.told = true;
      if (job.state === 'Done') sh.dropJob(job);
    }
    return status;
  },
  fg,
  async bg(ctx, args) {
    const { sh } = ctx;
    const job = findJob(sh, args[0]);
    if (!job) return complain(ctx, `${args[0] ?? 'current'}: no such job`);
    if (job.state === 'Running') { ctx.err(`${sh.prefix()}bg: job ${job.id} already in background\n`); return 0; }
    ctx.out(`[${job.id}]${job === sh.current ? '+' : job === sh.previous ? '-' : ' '} ${job.src} &\n`);
    job.behind = true;
    sh.signalJob(job, 18);
    sh.resetCurrent();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    return 0;
  },
  async wait(ctx, args) {
    const { sh } = ctx, any = args[0] === '-n', specs = any ? args.slice(1) : args;
    const jobs = specs.length ? specs.map(arg => sh.jobs.find(job => arg.startsWith('%') ? job === findJob(sh, arg) : job.process.pid === Number(arg))) : [...sh.jobs];
    let status = 0;
    for (const [k, job] of (any ? [undefined] : jobs).entries()) {
      if (any) {
        const some = jobs.filter(entry => entry !== undefined);
        if (!some.length) return 127;
        if (!some.find(entry => entry.state === 'Done') && !await sh.until(Promise.race(some.map(entry => entry.done)))) return 128 + sh.life.pending[0];
        const first = some.find(entry => entry.state === 'Done');
        if (first) { status = first.status; if (!sh.interactive) sh.dropJob(first); }
        continue;
      }
      if (!job) { const arg = specs[k]; status = /^\d+$/.test(arg) ? complain(ctx, `pid ${arg} is not a child of this shell`, 127) : arg.startsWith('%') ? complain(ctx, `${arg}: no such job`, 127) : complain(ctx, `\`${arg}': not a pid or valid job spec`); continue; }
      if (job.state !== 'Done' && !await sh.until(job.done)) return 128 + sh.life.pending[0];
      if (specs.length) status = job.status;
      if (!sh.interactive) sh.dropJob(job);
    }
    if (sh.interactive) sh.reportJobs();
    return status;
  },
  disown(ctx, args) {
    const noHup = args[0] === '-h';
    const job = findJob(ctx.sh, noHup ? args[1] : args[0]);
    if (!job) return complain(ctx, `${args.at(-1) ?? 'current'}: no such job`);
    if (!noHup) ctx.sh.dropJob(job);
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
    const named = first === '-s' || first === '-n' ? args[1] ?? '' : first.slice(1);
    if (first === '-s' || first === '-n') { signal = signalNumber(args[1] ?? ''); args = args.slice(2); } else if (/^-./.test(first) && first !== '--') { signal = signalNumber(first.slice(1)); args = args.slice(1); } else if (first === '--') args = args.slice(1);
    if (signal < 0) return complain(ctx, `${named}: invalid signal specification`);
    if (args[0] === '--') args = args.slice(1);
    if (!args.length) { ctx.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n'); return 2; }
    let status = 0;
    for (const arg of args) {
      const job = arg.startsWith('%') ? findJob(sh, arg, jobsOf(sh)) : undefined;
      if (arg.startsWith('%') && !job) { status = complain(ctx, `${arg}: no such job`); continue; }
      if (!job && !/^-?\d+$/.test(arg)) { status = complain(ctx, `${arg}: arguments must be process or job IDs`); continue; }
      const pid = job?.process.pid ?? Number(arg);
      // -123: all of the process group 123.
      const targets = pid < 0 ? [...m.procs.values()].filter(p => p.pgid === -pid).reverse() : [m.procs.get(pid)].filter(p => p !== undefined);
      if (!targets.length) { status = complain(ctx, `(${pid}) - No such process`); continue; }
      const mine = targets.filter(p => sh.cred.uid === 0 || p.uid === sh.cred.uid);
      if (!mine.length) { status = complain(ctx, `(${pid}) - Operation not permitted`); continue; }
      if (signal === 0) continue;
      if (job) { job.told = false; (job.table ?? sh).signalJob(job, signal); } else for (const p of mine) m.kill(p.pid, signal);
    }
    return status;
  },
  umask(ctx, args) {
    const { sh } = ctx;
    let symbolic = false, reusable = false;
    while (/^-./.test(args[0] ?? '')) {
      const flags = args[0].slice(1), bad = (sh.dash ? /[^S]/ : /[^Sp]/).exec(flags);
      if (bad && sh.dash) return dashly(ctx, `Illegal option -${bad[0]}`);
      if (bad) { complain(ctx, `-${bad[0]}: invalid option`); ctx.err('umask: usage: umask [-p] [-S] [mode]\n'); return 2; }
      symbolic ||= flags.includes('S'); reusable ||= flags.includes('p');
      args = args.slice(1);
    }
    const show = () => {
      const part = (shift: number) => ['r', 'w', 'x'].filter((_, i) => !((sh.umask >> shift) & (4 >> i))).join('');
      ctx.out(`${reusable ? `umask ${symbolic ? '-S ' : ''}` : ''}${symbolic ? `u=${part(6)},g=${part(3)},o=${part(0)}` : sh.umask.toString(8).padStart(4, '0')}\n`);
    };
    if (!args.length) { show(); return; }
    if (/^[0-7]{1,4}$/.test(args[0])) { sh.umask = parseInt(args[0], 8) & 0o777; if (symbolic) show(); return; }
    if (/^\d+$/.test(args[0])) return complain(ctx, `${args[0]}: octal number out of range`);
    let mode = 0o777 & ~sh.umask;
    for (const clause of args[0].split(',')) {
      const m2 = /^([ugoa]*)([-+=])([rwx]*)$/.exec(clause);
      if (!m2 && sh.dash) return dashly(ctx, `Illegal mode: ${args[0]}`);
      if (!m2) { const [, op, rest] = /^[ugoa]*([-+=]?)(.*)$/.exec(clause)!; return complain(ctx, `\`${(op ? rest.replace(/^[rwx]*/, '') : rest)[0] ?? ''}': invalid symbolic mode ${op ? 'character' : 'operator'}`); }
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
    const most = (key: string, fallback: string) => ctx.sh.limits.get(`H${key}`) ?? (key === 'n' ? '1048576' : key === 's' || key === 'c' ? 'unlimited' : fallback);
    const get = (key: string, fallback: string) => hard ? most(key, fallback) : ctx.sh.limits.get(`S${key}`) ?? fallback;
    if (flags.includes('a')) { for (const [key, label, fallback] of LIMITS) ctx.out(`${label}${get(key, fallback)}\n`); return; }
    const key = flags.replace(/[SH]/g, '') || 'f';
    const row = LIMITS.find(entry => entry[0] === key);
    if (!row) { complain(ctx, `-${key}: invalid option`); ctx.err('ulimit: usage: ulimit [-SHabcdefiklmnpqrstuvxPRT] [limit]\n'); return 2; }
    if (value === undefined) { ctx.out(`${get(key, row[2])}\n`); return; }
    const now = ctx.sh.limits.get(`S${key}`) ?? row[2], max = most(key, row[2]), wanted = value === 'hard' ? max : value === 'soft' ? now : value;
    if (wanted !== 'unlimited' && !/^\d+$/.test(wanted)) return complain(ctx, `${value}: invalid number`);
    const n = (text: string) => text === 'unlimited' ? Infinity : Number(text), soft = flags.includes('S') || !hard, both = !hard && !flags.includes('S');
    const refuse = (why: string) => complain(ctx, `${row[1].split(/\s{2,}|\(/)[0].trim()}: cannot modify limit: ${why}`);
    if ((hard || both) && ctx.sh.cred.uid !== 0 && n(wanted) > n(max)) return refuse('Operation not permitted');
    if (soft && !both && n(wanted) > n(max)) return refuse('Invalid argument');
    if (!soft && n(wanted) < n(now)) return refuse('Invalid argument');
    if (hard || both) ctx.sh.limits.set(`H${key}`, wanted);
    if (soft) ctx.sh.limits.set(`S${key}`, wanted);
  },
  trap(ctx, args) {
    const { sh } = ctx;
    if (args[0] === '-l') return BUILTINS.get('kill')!(ctx, ['-l']);
    if (!args.length || args[0] === '-p') { for (const [name, body] of [...sh.traps].sort((a, b) => SIGNALS.indexOf(a[0]) - SIGNALS.indexOf(b[0]))) ctx.out(`trap -- '${body.replace(/'/g, "'\\''")}' ${name === 'EXIT' || name === 'ERR' ? name : `SIG${name}`}\n`); return; }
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
    const brief = args.includes('-s'), names = args.filter(arg => !/^-[dms]+$/.test(arg));
    for (const name of names) {
      if (USE[name]) ctx.out(`${name}: ${USE[name][0]}\n${brief ? '' : `    ${USE[name][1]}\n`}`);
      else if (BUILTINS.has(name)) ctx.out(`${name}: シェルの組み込みコマンドです。「man bash」に説明があります。\n`);
      else { ctx.err(`${ctx.sh.name}: help: no help topics match \`${name}'.  Try \`help help' or \`man -k ${name}' or \`info ${name}'.\n`); if (names.length === 1) return 1; }
    }
    if (names.length) return;
    ctx.out('シェルの組み込みコマンド:\n');
    ctx.out(`${[...BUILTINS.keys()].filter(name => /^[a-z]/.test(name)).sort().join(' ')}\n`);
  },
});
builtins({ readarray: BUILTINS.get('mapfile')! });

const tilde = (sh: Shell, path: string) => { const home = sh.get('HOME') ?? ''; return home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path; };

// `help name`: how it is written, as bash says it, and what it does.
const USE: Record<string, [string, string]> = {
  '.': ['. filename [arguments]', 'ファイルのコマンドを、今のシェルの中で実行する。'],
  '[': ['[ arg... ]', '条件を調べる。test と同じで、最後に ] が要る。'],
  'alias': ['alias [-p] [name[=value] ... ]', 'コマンドに別名を付ける。引数がなければ、付いている別名を出す。'],
  'bg': ['bg [job_spec ...]', '止まっているジョブを裏で動かす。'],
  'break': ['break [n]', 'for や while のくり返しから抜ける。'],
  'case': ['case WORD in [PATTERN [| PATTERN]...) COMMANDS ;;]... esac', '言葉が合う形のコマンドを実行する。'],
  'cd': ['cd [-L|[-P [-e]] [-@]] [dir]', '今いる場所を dir に変える。省くとホーム、- なら前にいた場所。'],
  'command': ['command [-pVv] command [arg ...]', '関数をとばしてコマンドを実行する。-v なら、何が実行されるかを出す。'],
  'continue': ['continue [n]', 'くり返しの次の回へ進む。'],
  'declare': ['declare [-aAfFgiIlnrtux] [name[=value] ...] or declare -p [-aAfFilnrtux] [name ...]', '変数に値や性質を付ける。-p なら中身を出す。'],
  'echo': ['echo [-neE] [arg ...]', '引数を1行にして出す。-n で改行なし、-e で \\n などを読みかえる。'],
  'eval': ['eval [arg ...]', '引数をつなげて、コマンドとして実行する。'],
  'exec': ['exec [-cl] [-a name] [command [argument ...]] [redirection ...]', 'シェルをそのコマンドに置きかえる。'],
  'exit': ['exit [n]', 'シェルを終える。n が終了ステータスになる。'],
  'export': ['export [-fn] [name[=value] ...] or export -p', '変数を環境変数にして、このあと実行するコマンドへ渡す。'],
  'false': ['false', '何もせずに失敗（1）を返す。'],
  'fc': ['fc [-e ename] [-lnr] [first] [last] or fc -s [pat=rep] [command]', '履歴のコマンドを出したり、もう一度実行したりする。'],
  'fg': ['fg [job_spec]', 'ジョブを前に出す。'],
  'for': ['for NAME [in WORDS ... ] ; do COMMANDS; done', '言葉を1つずつ変数に入れて、くり返す。'],
  'getopts': ['getopts optstring name [arg ...]', 'スクリプトに渡されたオプションを1つずつ読む。'],
  'hash': ['hash [-lr] [-p pathname] [-dt] [name ...]', 'コマンドの場所の覚えを見る。-r で忘れる。'],
  'help': ['help [-dms] [pattern ...]', '組み込みコマンドの説明を出す。'],
  'history': ['history [-c] [-d offset] [n] or history -anrw [filename] or history -ps arg [arg...]', '打ったコマンドの履歴を出す。-c で消す。'],
  'if': ['if COMMANDS; then COMMANDS; [ elif COMMANDS; then COMMANDS; ]... [ else COMMANDS; ] fi', 'コマンドが成功したかどうかで、実行するものを変える。'],
  'jobs': ['jobs [-lnprs] [jobspec ...] or jobs -x command [args]', 'このシェルのジョブを出す。-l で PID も出す。'],
  'kill': ['kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]', 'プロセスやジョブにシグナルを送る。省くと TERM。'],
  'let': ['let arg [arg ...]', '引数を式として計算する。'],
  'local': ['local [option] name[=value] ...', '関数の中だけの変数を作る。'],
  'logout': ['logout [n]', 'ログインシェルを終える。'],
  'popd': ['popd [-n] [+N | -N]', 'pushd で積んだ場所へもどる。'],
  'printf': ['printf [-v var] format [arguments]', '形を決めて出す。'],
  'pushd': ['pushd [-n] [+N | -N | dir]', '今いる場所を積んでから移動する。'],
  'pwd': ['pwd [-LP]', '今いる場所を出す。-P ならリンクをたどった本当の場所。'],
  'read': ['read [-ers] [-a array] [-d delim] [-i text] [-n nchars] [-N nchars] [-p prompt] [-t timeout] [-u fd] [name ...]', '標準入力から1行読み、変数に入れる。'],
  'readonly': ['readonly [-aAf] [name[=value] ...] or readonly -p', '変数を、あとから変えられないようにする。'],
  'return': ['return [n]', '関数を終える。n が終了ステータスになる。'],
  'set': ['set [-abefhkmnptuvxBCEHPT] [-o option-name] [--] [-] [arg ...]', 'シェルの動きや $1 からの引数を変える。引数がなければ、変数を全部出す。'],
  'shift': ['shift [n]', '$2 を $1 に、と引数を前へずらす。'],
  'shopt': ['shopt [-pqsu] [-o] [optname ...]', 'bash の追加の動きを見る・変える。'],
  'source': ['source filename [arguments]', 'ファイルのコマンドを、今のシェルの中で実行する。'],
  'test': ['test [expr]', '条件を調べ、合えば 0、合わなければ 1 を返す。'],
  'times': ['times', '使った CPU の時間を出す。'],
  'trap': ['trap [-lp] [[arg] signal_spec ...]', 'シグナルが来たときに実行するコマンドを決める。'],
  'true': ['true', '何もせずに成功（0）を返す。'],
  'type': ['type [-afptP] name [name ...]', 'その名前で何が実行されるかを出す。'],
  'ulimit': ['ulimit [-SHabcdefiklmnpqrstuvxPRT] [limit]', '使える資源の上限を見る・変える。-a で全部出す。'],
  'umask': ['umask [-p] [-S] [mode]', '新しいファイルから外す許可を見る・変える。'],
  'unalias': ['unalias [-a] name [name ...]', '別名を消す。'],
  'unset': ['unset [-f] [-v] [-n] [name ...]', '変数や関数を消す。'],
  'wait': ['wait [-fn] [-p var] [id ...]', '裏のジョブが終わるのを待つ。'],
  'while': ['while COMMANDS; do COMMANDS-2; done', '成功するあいだ、くり返す。'],
};

export function signalNumber(spec: string): number {
  if (/^\d+$/.test(spec)) return Number(spec) < 65 ? Number(spec) : -1;
  return SIGNALS.indexOf(spec.toUpperCase().replace(/^SIG/, ''));
}
// A signal to a process, wherever it runs.
export const signalProcess = (sh: Shell, pid: number, signal: number) => { sh.m.kill(pid, signal); };

const outside = (ctx: Ctx) => { if (ctx.sh.loops) return null; if (!ctx.sh.dash) complain(ctx, "only meaningful in a `for', `while', or `until' loop"); return 0; };
const jump = (kind: 'break' | 'continue', args: string[]): never => { throw new LoopJump(kind, Number(args[0] ?? 1)); };
const inQuotes = (text: string) => /[\u0000-\u001f\u007f]/.test(text) ? quoted(text) : `"${text.replace(/(["\\$`])/g, '\\$1')}"`;
const inList = (list: string[]) => `(${list.flatMap((item, i) => item === undefined ? [] : [`[${i}]=${inQuotes(item)}`]).join(' ')})`;
const letters = (v: Variable) => `${v.list ? 'a' : ''}${v.integer ? 'i' : ''}${v.readonly ? 'r' : ''}${v.exported ? 'x' : ''}` || '-';
const declared = (name: string, v: Variable) => `declare -${letters(v)} ${name}${v.unset ? '' : `=${v.list ? inList(v.list) : inQuotes(v.value)}`}`;

// fc: the history as a list (-l), a line of it run again (-s), or some of it changed in an editor and run.
async function fc(ctx: Ctx, args: string[]): Promise<number> {
  const { sh, m } = ctx;
  let list = false, plain = false, back = false, again = false, editor = '';
  while (/^-[^\d]/.test(args[0] ?? '')) {
    const flags = args.shift()!.slice(1);
    for (let i = 0; i < flags.length; i++) {
      const c = flags[i];
      if (c === 'l') list = true; else if (c === 'n') plain = true; else if (c === 'r') back = true; else if (c === 's') again = true;
      else if (c === 'e') { editor = flags.slice(i + 1) || (args.shift() ?? ''); if (editor === '-') again = true; break; }
      else { complain(ctx, `-${c}: invalid option`); ctx.err('fc: usage: fc [-e ename] [-lnr] [first] [last] or fc -s [pat=rep] [command]\n'); return 2; }
    }
  }
  // The fc itself, just typed, does not count.
  const own = sh.interactive && /(^|[\s;&|(])fc\b/.test(sh.history.at(-1) ?? ''), lines = own && sh.history.length > 1 ? sh.history.slice(0, -1) : sh.history;
  const at = (text: string) => { if (/^-?\d+$/.test(text)) { const n = Number(text); return Math.max(0, n < 0 ? lines.length + n : n - 1 - sh.historyBase); } return lines.findLastIndex(line => line.startsWith(text)); };
  if (again) {
    const change = args[0]?.includes('=') ? args.shift()! : '', cut = change.indexOf('='), found = lines[args[0] === undefined ? lines.length - 1 : at(args[0])];
    if (found === undefined) return complain(ctx, 'no command found');
    const line = change ? found.split(change.slice(0, cut)).join(change.slice(cut + 1)) : found;
    if (own) sh.history.pop();
    sh.remember(line);
    ctx.err(`${line}\n`);
    return sh.runText(line, 'fc');
  }
  if (!lines.length) return 0;
  let first = args[0] === undefined ? list ? Math.max(0, lines.length - 16) : lines.length - 1 : at(args[0]), last = args[1] !== undefined ? at(args[1]) : list || args[0] === undefined ? lines.length - 1 : first;
  if (first < 0 || last < 0) return complain(ctx, 'no command found');
  if (first >= lines.length) first = 0;
  last = Math.min(last, lines.length - 1);
  if (first > last) { [first, last] = [last, first]; back = !back; }
  const chosen = lines.slice(first, last + 1).map((line, k) => list ? `${plain ? '' : sh.historyBase + first + k + 1}\t ${line}` : line);
  if (back) chosen.reverse();
  if (list) { ctx.out(chosen.map(line => `${line}\n`).join('')); return 0; }
  const file = `/tmp/bash-fc.${Math.floor(m.world.random() * 0x7fffffff).toString(36).slice(0, 6).padEnd(6, 'x')}`;
  m.fs.write(file, chosen.map(line => `${line}\n`).join(''), sh.cred, '/', { mode: 0o600 });
  try {
    const status = await sh.invoke([...(editor || sh.get('FCEDIT') || sh.get('EDITOR') || 'vi').split(/\s+/), file]);
    if (status) return 1;
    const text = m.fs.read(file, sh.cred);
    if (own) sh.history.pop();
    for (const line of text.split('\n')) sh.remember(line);
    ctx.err(text);
    return await sh.runText(text, 'fc');
  } finally { if (m.fs.has(file)) m.fs.unlink(file, sh.cred); }
}

function declare(ctx: Ctx, args: string[], local: boolean): number {
  const { sh } = ctx;
  const flags = new Set<string>(), off = new Set<string>();
  while (args[0] && /^[-+][a-zA-Z]+$/.test(args[0])) {
    const arg = args.shift()!, bad = /[^aAfFgiIlnprtux]/.exec(arg.slice(1));
    if (bad) { complain(ctx, `${arg[0]}${bad[0]}: invalid option`); ctx.err(`${ctx.name}: usage: ${ctx.name} [-aAfFgiIlnrtux] [name[=value] ...] or ${ctx.name} -p [-aAfFilnrtux] [name ...]\n`); return 2; }
    for (const c of arg.slice(1)) (arg[0] === '-' ? flags : off).add(c);
  }
  if (flags.has('A') || flags.has('n')) { ctx.err(`${ctx.name}: このオプション（-${flags.has('A') ? 'A。名前で引く配列' : 'n'}）は練習用の環境では使えません\n`); return 2; }
  const show = (name: string) => {
    const v = sh.vars.get(name);
    if (!v) return complain(ctx, `${name}: not found`);
    ctx.out(`${declared(name, v)}\n`);
    return 0;
  };
  if (flags.has('f') || flags.has('F')) {
    for (const [name, fn] of sh.functions) if (!args.length || args.includes(name)) ctx.out(flags.has('F') ? (args.length ? `${name}\n` : `declare -f ${name}\n`) : `${name} () \n${pretty(fn.src)}\n`);
    return args.some(name => !sh.functions.has(name)) ? 1 : 0;
  }
  if (!args.length && !flags.size && !off.size && !local) return BUILTINS.get('set')!(ctx, []) as number;
  if (flags.has('p') || !args.length) {
    // Only those with every mark that is asked for.
    const marks = [...flags].filter(c => 'airx'.includes(c));
    let status = 0;
    for (const name of args.length ? args : [...sh.vars.keys()].filter(key => marks.every(c => letters(sh.vars.get(key)!).includes(c))).sort()) status = show(name) || status;
    return status;
  }
  for (const arg of args) {
    const at = arg.indexOf('='), name = at < 0 ? arg : arg.slice(0, at);
    if (!NAME.test(name)) return sh.dash ? dashly(ctx, `${name}: bad variable name`, { end: true }) : complain(ctx, `\`${arg}': not a valid identifier`);
    if (local) sh.local(name);
    const old = local && at < 0 ? undefined : sh.vars.get(name);
    if (old?.readonly && (at >= 0 || off.has('r'))) return complain(ctx, `${name}: readonly variable`);
    let value = at < 0 ? old?.value ?? '' : arg.slice(at + 1);
    if (flags.has('i') && value) value = String(sh.compute(value));
    if (flags.has('u')) value = value.toUpperCase();
    if (flags.has('l')) value = value.toLowerCase();
    const mark = (c: string, was: boolean | undefined) => !off.has(c) && (flags.has(c) || was);
    sh.vars.set(name, { value, ...(at < 0 && (!old || old.unset) && { unset: true }), ...((flags.has('a') || (at < 0 && old?.list)) && { list: old?.list ?? [] }), exported: mark('x', old?.exported), readonly: mark('r', old?.readonly), integer: mark('i', old?.integer) });
  }
  return 0;
}
const pretty = (src: string) => src.includes('\n') ? src : src.replace(/^\{\s*/, '{ \n    ').replace(/;?\s*\}$/, '\n}').replace(/;\s*/g, ';\n    ');

async function source(ctx: Ctx, args: string[]) {
  const { sh, m } = ctx;
  if (!args.length) { ctx.err(`${sh.prefix()}${ctx.name}: filename argument required\n`); return 2; }
  let path = args[0];
  if (!path.includes('/')) path = (sh.get('PATH') ?? '').split(':').map(dir => `${dir}/${path}`).find(p => m.fs.has(p, sh.cred)?.type === 'f') ?? (sh.dash ? '' : path);
  let text: string;
  if (path === '/dev/stdin') text = await ctx.in.all();
  else try { text = m.fs.read(path, sh.cred, sh.cwd); } catch (error) {
    if (sh.dash) throw new Fault(`${ctx.name}: ${args[0].includes('/') ? `cannot open ${args[0]}: ${error instanceof FsError && error.code === 'ENOENT' ? 'No such file' : (error as Error).message}` : `${args[0]}: not found`}`);
    ctx.err(`${sh.prefix()}${error instanceof FsError && error.code === 'EISDIR' ? `${ctx.name}: ` : ''}${args[0]}: ${(error as Error).message.toLowerCase().replace(/^./, c => error instanceof FsError && error.code === 'EISDIR' ? c : c.toUpperCase())}\n`); if (sh.options.has('posix') && !sh.interactive) throw new ExitShell(1); return 1; }
  const saved = { args: sh.args, script: sh.script, line: sh.line };
  if (args.length > 1) sh.args = args.slice(1);
  sh.script = args[0]; sh.sourcing++; sh.nest++;
  try { return await sh.runText(text); } catch (error) { if (error instanceof ReturnFrom) return error.status; throw error; } finally { if (args.length > 1) sh.args = saved.args; sh.script = saved.script; sh.line = saved.line; sh.sourcing--; sh.nest--; }
}

const pathOf = (sh: Shell, name: string) => { const found = sh.hashed.get(name) ?? sh.find(name, false); return typeof found === 'string' ? null : found.path; };
export function describe(sh: Shell, name: string, form: 'long' | 'v' | 't' | 'p'): string | null {
  const alias = sh.interactive || sh.root().interactive ? sh.aliases.get(name) : undefined;
  if (alias !== undefined) return form === 'p' ? '' : form === 'v' ? `alias ${name}='${alias}'` : form === 't' ? 'alias' : `${name} is aliased to \`${alias}'`;
  if (RESERVED.includes(name) && !(sh.dash && ['function', '[[', ']]', 'time', 'select', 'coproc', 'in'].includes(name))) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'keyword' : `${name} is a shell keyword`;
  const fn = sh.functions.get(name);
  if (fn) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'function' : `${name} is a function\n${name} () \n${pretty(fn.src)}`;
  if (hasBuiltin(sh, name)) return form === 'p' ? '' : form === 'v' ? name : form === 't' ? 'builtin' : `${name} is a shell builtin`;
  const known = sh.hashed.get(name);
  if (known) return form === 'v' || form === 'p' ? known.path : form === 't' ? 'file' : `${name} is hashed (${known.path})`;
  const found = sh.find(name, false);
  if (typeof found === 'string') return null;
  return form === 'v' || form === 'p' ? found.path : form === 't' ? 'file' : `${name} is ${found.path}`;
}
function describeAll(sh: Shell, name: string): string[] {
  const out: string[] = [];
  const first = describe(sh, name, 'long');
  if (first && !/ is (\/|hashed \()/.test(first)) out.push(first);
  if (first?.includes('aliased') && BUILTINS.has(name)) out.push(`${name} is a shell builtin`);
  for (const dir of (sh.get('PATH') ?? '').split(':')) { const node = sh.m.fs.has(`${dir}/${name}`, sh.cred); if (node?.type === 'f' && sh.m.fs.can(node, 1, sh.cred)) out.push(`${name} is ${dir}/${name}`); }
  return out;
}

export { parse, Buffer };
