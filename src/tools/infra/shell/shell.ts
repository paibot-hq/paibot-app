// The practice shell: runs what ./parse.ts read, on a Machine (./machine.ts). It imitates bash closely enough for the lessons and
// for small scripts: expansion, pipes, redirections, jobs, functions, options. Commands are in ./builtins.ts and ./commands/*.
// Nothing outside the page is reached: files, processes and other computers are all part of the imitation.
import { arithmetic, ArithError, globRegex, hasGlob, unescapeGlob } from './expand.ts';
import { SIGNALS, type Held, type Machine, type Process, type User, type Wake, type Work } from './machine.ts';
import { parse, SyntaxFault, type AndOr, type Command, type Pipeline, type Redirect, type Script, type Seg, type Simple, type Word } from './parse.ts';
import { dirname, FsError, joinPath, normalize, type Cred, type Inode } from './vfs.ts';
import { localeName, locales } from './zone.ts';

// What a command reads: text with a position, shared by the commands of a loop. The keyboard is read a line at a time.
export class Input {
  text: string; pos = 0; tty: boolean;
  // The terminal, as a command behind has it: nothing comes from it.
  idle?: boolean;
  // Opened with < from a regular file, not a pipe (wc sets its columns by it).
  file = false;
  line?: () => Promise<string | null>;
  constructor(text = '', tty = false, line?: () => Promise<string | null>) { this.text = text; this.tty = tty; this.line = line; }
  async all(): Promise<string> {
    if (this.tty && this.line) { let out = ''; for (;;) { const line = await this.line(); if (line === null) return out; out += `${line}\n`; } }
    const rest = this.text.slice(this.pos); this.pos = this.text.length; return rest;
  }
  async readLine(): Promise<string | null> {
    if (this.tty) return this.line ? this.line() : null;
    if (this.pos >= this.text.length) return null;
    let end = this.text.indexOf('\n', this.pos);
    if (end < 0) end = this.text.length;
    const line = this.text.slice(this.pos, end);
    this.pos = end + 1;
    return line;
  }
}
// `ino`: the regular file it goes to (cat and grep refuse to read the file they write).
export interface Output { write(text: string): void; tty: boolean; ino?: number; path?: string }
export class Buffer implements Output { text = ''; tty = false; write(text: string) { this.text += text; } }
export type Fd = Input | Output;
export type Io = Map<number, Fd>;

// A program that takes the whole screen (vi, less, top).
// `live`: what it shows changes with the clock, so it is drawn again every second.
export interface Screen { key(key: string): void; view(rows: number, cols: number): { lines: string[]; cursor?: [number, number] }; done: boolean; live?: boolean }
// The terminal the shell talks to: the page's (../terminal.tsx) or a test's.
export interface Host {
  write(text: string): void;
  // A line typed at a prompt (null: Ctrl+D). `secret` does not show it.
  ask(prompt: string, options?: { secret?: boolean; command?: Shell }): Promise<string | null>;
  screen(app: Screen): Promise<void>;
  clear(): void;
  columns: number;
  // True where waiting takes no real time (tests): the clock jumps instead.
  instant?: boolean;
  // Around each command line typed at a prompt.
  before?(line: string, shell: Shell): void | Promise<void>;
  after?(line: string, shell: Shell): void | Promise<void>;
}

export class ExitShell extends Error { status: number; constructor(status: number) { super('exit'); this.status = status; } }
export class ReturnFrom extends Error { status: number; constructor(status: number) { super('return'); this.status = status; } }
export class LoopJump extends Error { kind: 'break' | 'continue'; depth: number; constructor(kind: 'break' | 'continue', depth: number) { super(kind); this.kind = kind; this.depth = depth; } }
export class Killed extends Error { signal: number; constructor(signal: number) { super('killed'); this.signal = signal; } }
// An error that ends the command line (a failed ${x:?}, an unset variable under set -u).
export class Fault extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

export interface Variable { value: string; exported?: boolean; readonly?: boolean; list?: string[]; integer?: boolean }
export interface Job {
  id: number; src: string; process: Process; state: 'Running' | 'Stopped' | 'Done'; status: number; done: Promise<number>;
  // The signal that ended it.
  killed?: number;
  // Not (or no longer) in the foreground, so Ctrl+C does not reach it.
  behind: boolean;
  // Set while it stands stopped: carries it on (CONT) or ends it.
  resume?: (signal: number) => void;
  // Tells whoever waits for it that it has stopped.
  stop?: () => void;
  // That it stopped has been printed.
  told?: boolean;
}

export interface Ctx {
  sh: Shell; m: Machine; name: string; io: Io;
  // Standard input, and writers for the outputs.
  in: Input;
  out(text: string): void;
  err(text: string): void;
  // Prints "name: message" as an error and returns the status.
  fail(message: string, status?: number): number;
  outTty: boolean;
}
export type CommandFn = (ctx: Ctx, args: string[]) => number | void | Promise<number | void>;
// Programs, by the name in their file's `bin`; and what the shell itself runs.
export const PROGRAMS = new Map<string, CommandFn>();
export const BUILTINS = new Map<string, CommandFn>();
export const programs = (table: Record<string, CommandFn>) => { for (const [name, fn] of Object.entries(table)) PROGRAMS.set(name, fn); };
export const builtins = (table: Record<string, CommandFn>) => { for (const [name, fn] of Object.entries(table)) BUILTINS.set(name, fn); };

const SPECIAL = new Set([':', '.', 'break', 'continue', 'eval', 'exec', 'exit', 'export', 'readonly', 'return', 'set', 'shift', 'source', 'trap', 'unset']);
let steps = 0;

export class Shell {
  m: Machine;
  host: Host;
  cred: Cred;
  cwd = '/';
  vars = new Map<string, Variable>();
  scopes: Map<string, Variable | undefined>[] = [];
  functions = new Map<string, { body: Command; src: string }>();
  aliases = new Map<string, string>();
  options = new Set<string>();
  shopt = new Set<string>(['expand_aliases']);
  traps = new Map<string, string>();
  args: string[] = [];
  name = 'bash';
  // Set in a script: errors say "file: line N:".
  script = '';
  line = 0;
  status = 0;
  interactive = false;
  login = false;
  jobs: Job[] = [];
  lastPid = 0;
  history: string[] = [];
  umask = 0o022;
  limits = new Map<string, string>();
  pid: number;
  ppid = 1;
  tty = 'pts/0';
  io: Io;
  guarded = 0;
  depth = 0;
  // The process now running in the foreground, for Ctrl+C and Ctrl+Z.
  front: Process | null = null;
  stopFront: (() => void) | null = null;
  process: Process | null = null;
  interrupted = false;
  // Set in a tmux session: Ctrl+b d calls it (the terminal drops the line being typed) and the shell before it is back, while
  // this one goes on.
  detach?: () => void;
  // Where `ssh` or `su` came from.
  origin?: Shell;
  hashed = new Map<string, number>();
  dirs: string[] = [];
  // `exit` has warned of stopped jobs; how many `source`d files are being read; getopts' place in a word.
  warned = false;
  sourcing = 0;
  optAt = 0;

  constructor(m: Machine, host: Host, user: User, { home = true } = {}) {
    this.m = m; this.host = host; this.cred = m.cred(user);
    this.pid = m.nextPid++;
    this.io = new Map<number, Fd>([[0, this.keyboard()], [1, { write: text => this.host.write(text), tty: true }], [2, { write: text => this.host.write(text), tty: true }]]);
    this.identity(user);
    if (home) this.cwd = m.fs.has(user.home)?.type === 'd' ? user.home : '/';
    this.set('PWD', this.cwd, true);
    this.set('IFS', ' \t\n');
    this.set('PS2', '> '); this.set('PS4', '+ ');
  }
  keyboard() { return new Input('', true, () => this.host.ask('')); }
  identity(user: User) {
    this.set('HOME', user.home, true); this.set('USER', user.name, true); this.set('LOGNAME', user.name, true); this.set('SHELL', user.shell || '/bin/bash', true);
    this.set('PATH', user.uid === 0 ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' : '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games', true);
    this.set('TERM', 'xterm-256color', true); this.set('LANG', 'C.UTF-8', true);
    // The locale set for the whole system (update-locale, localectl).
    for (const [, name, value] of this.m.text(this.m.distro === 'ubuntu' ? '/etc/default/locale' : '/etc/locale.conf').matchAll(/^(LANG|LANGUAGE|LC_\w+)=["']?([^"'\n]*)/gm)) this.set(name, value, true);
  }
  // A copy for ( ... ), $(...), pipelines and background jobs: its own variables and directory, the same computer.
  fork(): Shell {
    const copy = Object.create(Shell.prototype) as Shell;
    Object.assign(copy, this);
    copy.vars = new Map([...this.vars].map(([name, v]) => [name, { ...v, ...(v.list && { list: [...v.list] }) }]));
    copy.scopes = this.scopes.map(scope => new Map(scope));
    copy.functions = new Map(this.functions); copy.aliases = new Map(this.aliases);
    copy.options = new Set(this.options); copy.shopt = new Set(this.shopt); copy.traps = new Map();
    copy.args = [...this.args]; copy.io = new Map(this.io); copy.jobs = []; copy.interactive = false;
    copy.limits = new Map(this.limits); copy.base = this.root(); copy.only = null;
    return copy;
  }

  // Variables
  get(name: string): string | undefined {
    switch (name) {
      case '?': return String(this.status);
      case '#': return String(this.args.length);
      case '$': return String(this.pid);
      case '!': return this.lastPid ? String(this.lastPid) : '';
      case '0': return this.name;
      case '-': return `${this.options.has('errexit') ? 'e' : ''}h${this.interactive ? 'im' : ''}${this.options.has('nounset') ? 'u' : ''}${this.options.has('xtrace') ? 'x' : ''}B${this.interactive ? 'H' : ''}${this.commandText ? 'c' : this.interactive && !this.script ? 's' : ''}`;
      case '@': case '*': return this.args.join(name === '*' ? (this.vars.get('IFS')?.value ?? ' ')[0] ?? '' : ' ');
      case 'RANDOM': return String(Math.floor(this.m.world.random() * 32768));
      case 'SECONDS': return String(Math.floor((this.m.now() - (this.process?.start ?? this.m.now())) / 1000));
      case 'EPOCHSECONDS': return String(Math.floor(this.m.now() / 1000));
      case 'LINENO': return String(this.line);
      case 'UID': case 'EUID': return String(this.cred.uid);
      case 'PPID': return String(this.ppid);
      case 'HOSTNAME': return this.m.hostname;
      case 'BASH': return '/bin/bash';
      case 'BASH_VERSION': return this.m.distro === 'ubuntu' ? '5.2.21(1)-release' : '5.1.8(1)-release';
      case 'SHLVL': return this.vars.get('SHLVL')?.value ?? '1';
    }
    if (/^\d+$/.test(name)) return this.args[Number(name) - 1];
    const element = /^(\w+)\[(.*)\]$/.exec(name);
    if (element) {
      const list = this.list(element[1]);
      if (element[2] === '@' || element[2] === '*') return list?.join(' ');
      const at = arithmetic(element[2], this.arith());
      return list?.[at < 0 ? list.length + at : at];
    }
    const v = this.vars.get(name);
    return v?.list ? v.list[0] : v?.value;
  }
  list(name: string): string[] | undefined { const v = this.vars.get(name); return v?.list ?? (v ? [v.value] : undefined); }
  set(name: string, value: string, exported?: boolean) {
    const old = this.vars.get(name);
    if (old?.readonly) throw new Fault(`${name}: readonly variable`);
    if (old?.integer) value = String(arithmetic(value, this.arith()));
    this.vars.set(name, { ...old, value, list: undefined, exported: exported ?? old?.exported ?? this.options.has('allexport') });
  }
  arith() { return { get: (name: string) => this.get(name), set: (name: string, value: string) => this.set(name, value) }; }
  environment(): [string, string][] { return [...this.vars].filter(([, v]) => v.exported).map(([name, v]) => [name, v.value]); }
  env(name: string): string | undefined { const v = this.vars.get(name); return v?.exported ? v.value : undefined; }
  // Local variables of a function: remembered here, put back when it returns.
  local(name: string) { const scope = this.scopes.at(-1); if (scope && !scope.has(name)) { scope.set(name, this.vars.get(name)); } }

  path(path: string) { return normalize(path, this.cwd); }
  get user() { return this.m.userName(this.cred.uid); }
  // bash -c: errors say "bash: line 1:".
  commandText = false;
  // Ubuntu's sh is dash (the option 'dash' marks it), which words its errors in its own way.
  prefix() { return this.options.has('dash') ? `${this.script || 'sh'}: ${this.line}: ` : this.script ? `${this.script}: line ${this.line}: ` : this.commandText || (!this.interactive && !this.root().interactive) ? `bash: line ${this.line}: ` : 'bash: '; }
  stderr(text: string) { (this.io.get(2) as Output | undefined)?.write(text); }

  // Expansion. A field keeps two forms: the text, and the pattern in which quoted characters are escaped.
  async fields(words: Word[]): Promise<string[]> {
    const out: string[] = [];
    for (const word of words) for (const braced of braces(word)) out.push(...await this.expand(braced));
    return out;
  }
  async expand(word: Word, { split = true, glob = true } = {}): Promise<string[]> {
    interface Field { text: string; pattern: string; quoted: boolean }
    const fields: Field[] = [];
    let current: Field | null = null;
    const add = (text: string, quoted: boolean) => {
      current ??= { text: '', pattern: '', quoted: false };
      current.text += text;
      current.pattern += quoted ? text.replace(/[\\*?[\]!^-]/g, '\\$&') : text;
      if (quoted) current.quoted = true;
    };
    const end = () => { if (current) fields.push(current); current = null; };
    const ifs = this.get('IFS') ?? ' \t\n';
    const space = [...ifs].filter(c => ' \t\n'.includes(c)).join('');
    const addSplit = (text: string) => {
      if (!split || ifs === '') { add(text, false); return; }
      let i = 0;
      const n = text.length;
      if (i < n && space.includes(text[i])) { end(); while (i < n && space.includes(text[i])) i++; }
      while (i < n) {
        let j = i;
        while (j < n && !ifs.includes(text[j])) j++;
        add(text.slice(i, j), false);
        if (j >= n) break;
        while (j < n && space.includes(text[j])) j++;
        if (j < n && ifs.includes(text[j]) && !space.includes(text[j])) { j++; while (j < n && space.includes(text[j])) j++; }
        end();
        i = j;
      }
    };
    for (let at = 0; at < word.length; at++) {
      const seg = word[at];
      if (seg.t === 'lit') {
        let v = seg.v;
        if (at === 0 && !seg.q && v.startsWith('~')) {
          const m = /^~([A-Za-z0-9_.+-]*)(?=\/|$)/.exec(v);
          if (m && (m[0].length < v.length || word.length === 1 || word[1].t !== 'lit')) {
            const home = m[1] === '' ? this.get('HOME') : m[1] === '+' ? this.cwd : m[1] === '-' ? this.get('OLDPWD') : this.m.user(m[1])?.home;
            if (home !== undefined) { add(home, true); v = v.slice(m[0].length); }
          }
        }
        if (v || seg.q) add(v, seg.q);
      } else if (seg.t === 'var') {
        const all = seg.name === '@' || seg.name === '*' ? this.args : /\[[@*]\]$/.test(seg.name) ? this.list(seg.name.replace(/\[.*$/, '')) ?? [] : null;
        if (all && !seg.length && (seg.name === '@' || seg.name.endsWith('[@]') || !seg.q)) {
          const items = seg.op ? await Promise.all(all.map(item => this.operate(seg, item))) : all;
          items.forEach((item, k) => { if (k > 0) end(); if (seg.q) add(item, true); else addSplit(item); });
          continue;
        }
        const value = await this.variable(seg);
        if (seg.q) add(value, true); else addSplit(value);
      } else if (seg.t === 'cmd') {
        const value = await this.capture(seg.body);
        if (seg.q) add(value, true); else addSplit(value);
      } else {
        const expr = await this.text(seg.expr);
        const value = String(this.compute(expr));
        if (seg.q) add(value, true); else addSplit(value);
      }
    }
    end();
    const out: string[] = [];
    for (const field of fields) {
      const names = glob && !this.options.has('noglob') && hasGlob(field.pattern) ? this.glob(field.pattern) : [];
      if (names.length) out.push(...names); else out.push(field.text);
    }
    return out;
  }
  // A word as one string: no splitting, no file names (assignments, redirect targets, case words).
  async text(word: Word): Promise<string> { return (await this.expand(word, { split: false, glob: false })).join(' '); }
  // A word as a pattern, its quoted parts literal.
  async pattern(word: Word): Promise<string> {
    let out = '';
    for (const seg of word) out += seg.t === 'lit' ? seg.q ? seg.v.replace(/[\\*?[\]]/g, '\\$&') : seg.v
      : seg.q ? (await this.text([seg])).replace(/[\\*?[\]]/g, '\\$&') : await this.text([seg]);
    return out;
  }
  compute(expr: string): number {
    try { return arithmetic(expr, this.arith()); } catch (error) { if (error instanceof ArithError) throw new Fault(error.message); throw error; }
  }
  async variable(seg: Extract<Seg, { t: 'var' }>): Promise<string> {
    let value = this.get(seg.name);
    if (seg.length) return String(/^[@*]$/.test(seg.name) ? this.args.length : /\[[@*]\]$/.test(seg.name) ? this.list(seg.name.replace(/\[.*$/, ''))?.length ?? 0 : [...value ?? ''].length);
    if (!seg.op) {
      if (value === undefined && this.options.has('nounset') && !'@*'.includes(seg.name)) throw new Fault(`${seg.name}: unbound variable`, 127);
      return value ?? '';
    }
    const colon = seg.op.length === 2 && seg.op[0] === ':';
    const missing = value === undefined || (colon && value === '');
    switch (seg.op.replace(':', '') || ':') {
      case '-': return missing ? this.text(seg.arg!) : value!;
      case '=': if (missing) { value = await this.text(seg.arg!); this.set(seg.name, value); } return value!;
      case '+': return missing ? '' : this.text(seg.arg!);
      case '?': if (missing) throw new Fault(`${seg.name}: ${await this.text(seg.arg!) || 'parameter null or not set'}`, 127); return value!;
    }
    return this.operate(seg, value ?? '');
  }
  async operate(seg: Extract<Seg, { t: 'var' }>, value: string): Promise<string> {
    const arg = seg.arg ?? [];
    switch (seg.op) {
      case ':': {
        const from = this.compute(await this.text(arg)), chars = [...value];
        const start = from < 0 ? Math.max(0, chars.length + from) : from;
        if (!seg.arg2) return chars.slice(start).join('');
        const count = this.compute(await this.text(seg.arg2));
        return chars.slice(start, count < 0 ? chars.length + count : start + count).join('');
      }
      case '#': case '##': {
        const re = globRegex(await this.pattern(arg));
        const lengths = Array.from({ length: value.length + 1 }, (_, n) => seg.op === '#' ? n : value.length - n);
        const hit = lengths.find(n => re.test(value.slice(0, n)));
        return hit === undefined ? value : value.slice(hit);
      }
      case '%': case '%%': {
        const re = globRegex(await this.pattern(arg));
        const starts = Array.from({ length: value.length + 1 }, (_, n) => seg.op === '%' ? value.length - n : n);
        const hit = starts.find(n => re.test(value.slice(n)));
        return hit === undefined ? value : value.slice(0, hit);
      }
      case '/': case '//': {
        const pattern = await this.pattern(arg), to = seg.arg2 ? await this.text(seg.arg2) : '';
        const anchored = /^[#%]/.exec(pattern)?.[0];
        const source = globRegex(anchored ? pattern.slice(1) : pattern).source.slice(4, -2);
        const re = new RegExp(anchored === '#' ? `^(?:${source})` : anchored === '%' ? `(?:${source})$` : source, seg.op === '//' ? 'gu' : 'u');
        return value.replace(re, () => to);
      }
      case '^^': return value.toUpperCase();
      case ',,': return value.toLowerCase();
      case '^': return value.slice(0, 1).toUpperCase() + value.slice(1);
      case ',': return value.slice(0, 1).toLowerCase() + value.slice(1);
    }
    return value;
  }
  // File names that fit a pattern, sorted; dot files only when the pattern says the dot.
  glob(pattern: string): string[] {
    const parts = pattern.split('/');
    let found: { shown: string; at: string }[] = [pattern.startsWith('/') ? { shown: '/', at: '/' } : { shown: '', at: this.cwd }];
    parts.forEach((part, index) => {
      if (part === '') { if (index === parts.length - 1 && index > 0) found = found.filter(entry => this.m.fs.has(entry.at, this.cred)?.type === 'd').map(entry => ({ ...entry, shown: `${entry.shown}/` })); return; }
      const next: typeof found = [];
      const literal = !hasGlob(part);
      const re = literal ? null : globRegex(part);
      for (const { shown, at } of found) {
        const join = (name: string) => ({ shown: shown === '' || shown.endsWith('/') ? shown + name : `${shown}/${name}`, at: name === '..' ? dirname(at) : name === '.' ? at : joinPath(at, name) });
        if (literal) { const name = unescapeGlob(part); if (name === '.' || name === '..' || this.m.fs.has(joinPath(at, name), this.cred, '/', false)) next.push(join(name)); continue; }
        const dir = this.m.fs.has(at, this.cred);
        if (dir?.type !== 'd' || !this.m.fs.can(dir, 4, this.cred)) continue;
        for (const name of this.m.fs.list(dir)) if ((!name.startsWith('.') || part.startsWith('.') || part.startsWith('\\.') || this.shopt.has('dotglob')) && re!.test(name)) next.push(join(name));
      }
      found = next;
    });
    return found.map(entry => entry.shown).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  }
  async capture(body: Script): Promise<string> {
    const child = this.fork();
    const buffer = new Buffer();
    child.io.set(1, buffer);
    this.status = await child.isolated(() => child.runScript(body));
    return buffer.text.replace(/\n+$/, '');
  }

  // Runs something in a forked shell: an exit there ends only it.
  async isolated(run: () => Promise<number>): Promise<number> {
    let status: number;
    try { status = await run(); } catch (error) {
      if (error instanceof ExitShell) status = error.status;
      else if (error instanceof LoopJump) status = 0;
      else if (error instanceof ReturnFrom) status = error.status;
      else if (error instanceof Fault) { this.stderr(`${this.prefix()}${error.message}\n`); status = error.status; }
      else throw error;
    }
    const trap = this.traps.get('EXIT');
    if (trap) { this.traps.delete('EXIT'); this.status = status; try { await this.runScript(parse(trap, this.aliases)); } catch (error) { if (error instanceof ExitShell) status = error.status; else throw error; } }
    return status;
  }

  async runScript(script: Script): Promise<number> {
    for (const item of script) await this.andOr(item);
    return this.status;
  }
  async andOr(item: AndOr): Promise<number> {
    this.line = item.line;
    if (item.background) return this.background(item);
    return this.status = await this.list_(item);
  }
  private async list_(item: AndOr): Promise<number> {
    if (this.options.has('verbose') && this.script) { /* printed as lines are read (runText) */ }
    if (this.options.has('noexec') && !this.interactive) return this.status;
    const last = item.rest.length - 1;
    if (item.rest.length) this.guarded++;
    try { this.status = await this.pipeline(item.first); } finally { if (item.rest.length) this.guarded--; }
    for (let k = 0; k <= last; k++) {
      const { op, pipeline } = item.rest[k];
      if ((op === '&&') !== (this.status === 0)) continue;
      if (k < last) this.guarded++;
      try { this.status = await this.pipeline(pipeline); } finally { if (k < last) this.guarded--; }
      if (k === last) this.errexit(pipeline);
    }
    if (!item.rest.length) this.errexit(item.first);
    return this.status;
  }
  errexit(pipeline: Pipeline) {
    if (this.status !== 0 && !pipeline.not && this.guarded === 0 && this.options.has('errexit') && !this.interactive) throw new ExitShell(this.status);
  }

  async pipeline(p: Pipeline): Promise<number> {
    const started = this.m.now(), pids = this.m.nextPid;
    if (p.not) this.guarded++;
    let status = 0;
    try {
      if (p.commands.length === 1) status = await this.command(p.commands[0]);
      else {
        const statuses: number[] = [];
        let input: Fd | undefined;
        for (let k = 0; k < p.commands.length; k++) {
          const child = this.fork();
          if (input) child.io.set(0, input);
          const last = k === p.commands.length - 1;
          const buffer = new Buffer();
          if (!last) { child.io.set(1, buffer); if (p.both[k]) child.io.set(2, buffer); }
          child.piped = !last;
          child.later = p.commands.slice(k + 1);
          statuses.push(await child.isolated(() => child.command(p.commands[k])));
          input = new Input(buffer.text);
        }
        status = this.options.has('pipefail') ? statuses.findLast(s => s !== 0) ?? 0 : statuses[statuses.length - 1];
        this.vars.set('PIPESTATUS', { value: '', list: statuses.map(String) });
        await this.meanwhile();
      }
    } finally { if (p.not) this.guarded--; }
    if (p.not) status = status === 0 ? 1 : 0;
    if (p.time) {
      // What the shell does itself takes no time to speak of; starting a program takes a little.
      const cost = this.m.nextPid === pids ? 0 : 0.001, real = (this.m.now() - started) / 1000 + cost * 2;
      const show = (s: number) => `${Math.floor(s / 60)}m${(s % 60).toFixed(3)}s`;
      this.stderr(`\nreal\t${show(real)}\nuser\t${show(cost)}\nsys\t${show(cost)}\n`);
    }
    return status;
  }
  // Its output goes into a pipe, so a command that never ends by itself (yes) must stop by itself.
  piped = false;
  // The commands after it in the pipe: here they run one after another, but ps shows them as running too.
  later: Command[] = [];

  // Every so often, lets the page breathe and Ctrl+C in.
  async breathe() {
    if (++steps % 200 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    if (this.root().interrupted) throw new Killed(2);
    // Behind: it ends when its process is gone.
    if (this.job?.behind && !this.m.procs.has(this.job.process.pid)) throw new Killed(this.job.killed ?? 15);
  }
  // Rounds of a `while true` behind since it last waited: past some number it is taken to be endless.
  private turns = 0;
  // Keeps a CPU busy until a signal comes, as `yes > /dev/null` or an endless loop does, without doing so really.
  async spin(): Promise<never> {
    const p = this.running ?? this.process, front = !(this.job ?? this.root().frontJob)?.behind;
    if (p) { p.cpu = 99.2; p.stat = p.stat.replace(/^[SD]/, 'R'); }
    if (this.host.instant && front) throw new Killed(2);
    await this.wait(Infinity);
    throw new Killed(15);
  }
  root(): Shell { return this.base ?? this; }
  base?: Shell;

  async command(c: Command): Promise<number> {
    await this.breathe();
    if (c.t === 'simple') return this.simple(c);
    if (c.t === 'function') { this.functions.set(c.name, { body: c.body, src: c.src }); return 0; }
    return this.redirected(c.redirects, () => this.compound(c));
  }
  async redirected(redirects: Redirect[], run: () => Promise<number>): Promise<number> {
    if (!redirects.length) return run();
    const saved = new Map(this.io);
    try {
      const failed = await this.redirect(redirects);
      return failed ?? await run();
    } finally { this.io = saved; }
  }
  private async compound(c: Exclude<Command, Simple | { t: 'function' }>): Promise<number> {
    switch (c.t) {
      case 'group': {
        if (!c.sub) return this.runScript(c.body);
        const child = this.fork(), status = await child.isolated(() => child.runScript(c.body));
        await this.meanwhile();
        return status;
      }
      case 'if': {
        for (const arm of c.arms) if (await this.condition(arm.cond)) return this.runScript(arm.body);
        return c.otherwise ? this.runScript(c.otherwise) : 0;
      }
      case 'while': {
        let status = 0;
        const always = !c.until && c.cond.length === 1 && /^(:|true)$/.test(c.cond[0].src.trim());
        while (await this.condition(c.cond) !== c.until) {
          await this.breathe();
          if (always && this.job?.behind && ++this.turns > 500) await this.spin();
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
        }
        return status;
      }
      case 'for': {
        const items = c.words ? await this.fields(c.words) : [...this.args];
        let status = 0;
        for (const item of items) {
          await this.breathe();
          this.set(c.name, item);
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
        }
        return status;
      }
      case 'cfor': {
        let status = 0;
        if (c.init.trim()) this.compute(c.init);
        while (!c.cond.trim() || this.compute(c.cond) !== 0) {
          await this.breathe();
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
          if (c.step.trim()) this.compute(c.step);
        }
        return status;
      }
      case 'case': {
        const subject = await this.text(c.word);
        let falling = false, status = 0;
        for (const arm of c.arms) {
          if (!falling) {
            let hit = false;
            for (const pattern of arm.patterns) if (globRegex(await this.pattern(pattern)).test(subject)) { hit = true; break; }
            if (!hit) continue;
          }
          status = arm.body.length ? await this.runScript(arm.body) : 0;
          if (arm.end === ';;') return status;
          falling = arm.end === ';&';
        }
        return status;
      }
      case 'cond': return await this.cond(c.words) ? 0 : 1;
      case 'arith': return this.compute(await this.text([{ t: 'lit', v: c.expr.replace(/\$(\w+|\{\w+\})/g, (_, n: string) => this.get(n.replace(/[{}]/g, '')) ?? '0'), q: true }])) !== 0 ? 0 : 1;
    }
  }
  private async condition(cond: Script): Promise<boolean> {
    this.guarded++;
    try { return await this.runScript(cond) === 0; } finally { this.guarded--; }
  }
  private async body(body: Script): Promise<'break' | null> {
    try { await this.runScript(body); return null; } catch (error) {
      if (!(error instanceof LoopJump)) throw error;
      if (error.depth > 1) throw new LoopJump(error.kind, error.depth - 1);
      this.status = 0;
      return error.kind === 'break' ? 'break' : null;
    }
  }

  // [[ ... ]]
  private async cond(words: Word[]): Promise<boolean> {
    let i = 0;
    const bare = (word: Word | undefined) => word?.length === 1 && word[0].t === 'lit' && !word[0].q ? word[0].v : null;
    const or = async (): Promise<boolean> => { let v = await and(); while (bare(words[i]) === '||') { i++; const r = await and(); v = v || r; } return v; };
    const and = async (): Promise<boolean> => { let v = await not(); while (bare(words[i]) === '&&') { i++; const r = await not(); v = v && r; } return v; };
    const not = async (): Promise<boolean> => {
      const word = bare(words[i]);
      if (word === '!') { i++; return !await not(); }
      if (word === '(') { i++; const v = await or(); i++; return v; }
      if (word && /^-[a-zA-Z]$/.test(word) && words[i + 1] && !['&&', '||', '==', '=', '!='].includes(bare(words[i + 1]) ?? '')) { i += 2; return this.test([word, await this.text(words[i - 1])]) === 0; }
      const left = await this.text(words[i++]);
      const op = bare(words[i]);
      if (op === null || ['&&', '||', ')'].includes(op)) return left !== '';
      const right = words[++i]; i++;
      if (!right) throw new Fault('syntax error in conditional expression', 2);
      if (op === '=' || op === '==' || op === '!=') return globRegex(await this.pattern(right)).test(left) === (op !== '!=');
      if (op === '=~') {
        const { toRegex } = await import('./regex.ts');
        let source = '';
        for (const seg of right) source += seg.q ? (await this.text([seg])).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') : await this.text([seg]);
        let m: RegExpExecArray | null = null;
        try { m = toRegex(source, { extended: true }).exec(left); } catch { /* a wrong pattern matches nothing */ }
        this.vars.set('BASH_REMATCH', { value: m?.[0] ?? '', list: m ? [...m].map(part => part ?? '') : [] });
        return m !== null;
      }
      if (op === '<') return left < await this.text(right);
      if (op === '>') return left > await this.text(right);
      if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) return this.test([String(this.compute(left)), op, String(this.compute(await this.text(right)))]) === 0;
      return this.test([left, op, await this.text(right)]) === 0;
    };
    return or();
  }
  // test, [ : 0 true, 1 false, 2 an error (after printing it).
  test(args: string[], name = 'test'): number {
    const bad = (message: string) => { this.stderr(`${this.prefix()}${name}: ${message}\n`); return 2; };
    const stat = (path: string, follow = true) => path === '' ? null : this.m.fs.has(path, this.cred, this.cwd, follow);
    const unary = (op: string, v: string): boolean | null => {
      switch (op) {
        case '-n': return v !== ''; case '-z': return v === '';
        case '-e': case '-a': return stat(v) !== null;
        case '-f': return stat(v)?.type === 'f'; case '-d': return stat(v)?.type === 'd';
        case '-L': case '-h': return stat(v, false)?.type === 'l';
        case '-b': return stat(v)?.type === 'b'; case '-c': return stat(v)?.type === 'c'; case '-S': return stat(v)?.type === 's'; case '-p': return stat(v)?.type === 'p';
        case '-s': { const n = stat(v); return n !== null && this.m.fs.sizeOf(n) > 0; }
        case '-r': case '-w': case '-x': { const n = stat(v); return n !== null && this.m.fs.can(n, op === '-r' ? 4 : op === '-w' ? 2 : 1, this.cred); }
        case '-u': return ((stat(v)?.mode ?? 0) & 0o4000) !== 0; case '-g': return ((stat(v)?.mode ?? 0) & 0o2000) !== 0; case '-k': return ((stat(v)?.mode ?? 0) & 0o1000) !== 0;
        case '-O': return stat(v)?.uid === this.cred.uid; case '-G': return stat(v)?.gid === this.cred.gid;
        case '-t': return Boolean((this.io.get(Number(v)) as { tty?: boolean } | undefined)?.tty);
        case '-v': return this.get(v) !== undefined;
        case '-o': return this.options.has(v);
      }
      return null;
    };
    const evaluate = (a: string[]): number => {
      if (a.length === 0) return 1;
      if (a.length === 1) return a[0] !== '' ? 0 : 1;
      if (a[0] === '!' && a.length !== 3) { const r = evaluate(a.slice(1)); return r > 1 ? r : 1 - r; }
      if (a.length === 2) { const r = unary(a[0], a[1]); return r === null ? bad(`${a[0]}: unary operator expected`) : r ? 0 : 1; }
      if (a.length === 3) {
        const [x, op, y] = a;
        if (op === '=' || op === '==') return x === y ? 0 : 1;
        if (op === '!=') return x !== y ? 0 : 1;
        if (op === '<') return x < y ? 0 : 1;
        if (op === '>') return x > y ? 0 : 1;
        if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) {
          for (const v of [x, y]) if (!/^\s*[-+]?\d+\s*$/.test(v)) return bad(`${v}: integer expression expected`);
          const p = Number(x), q = Number(y);
          return ({ '-eq': p === q, '-ne': p !== q, '-lt': p < q, '-le': p <= q, '-gt': p > q, '-ge': p >= q })[op] ? 0 : 1;
        }
        if (op === '-nt' || op === '-ot' || op === '-ef') {
          const p = stat(x), q = stat(y);
          if (op === '-ef') return p && q && p.ino === q.ino ? 0 : 1;
          const [new_, old] = op === '-nt' ? [p, q] : [q, p];
          return new_ && (!old || new_.mtime > old.mtime) ? 0 : 1;
        }
        if (a[0] === '!') { const r = evaluate(a.slice(1)); return r > 1 ? r : 1 - r; }
        if (op === '-a') return evaluate([x]) === 0 && evaluate([y]) === 0 ? 0 : 1;
        if (op === '-o') return evaluate([x]) === 0 || evaluate([y]) === 0 ? 0 : 1;
        if (x === '(' && y === ')') return evaluate([op]);
        return bad(`${op}: binary operator expected`);
      }
      const or = a.indexOf('-o', 1);
      if (or > 0) { const l = evaluate(a.slice(0, or)), r = evaluate(a.slice(or + 1)); return l > 1 || r > 1 ? 2 : l === 0 || r === 0 ? 0 : 1; }
      const and = a.indexOf('-a', 1);
      if (and > 0) { const l = evaluate(a.slice(0, and)), r = evaluate(a.slice(and + 1)); return l > 1 || r > 1 ? 2 : l === 0 && r === 0 ? 0 : 1; }
      return bad('too many arguments');
    };
    return evaluate(args);
  }

  // Applies redirections to this.io. Returns a status when one fails.
  async redirect(redirects: Redirect[]): Promise<number | null> {
    for (const r of redirects) {
      if (r.op === '<<') { this.io.set(r.fd, new Input(await this.text(r.target))); continue; }
      if (r.op === '<<<') { this.io.set(r.fd, new Input(`${await this.text(r.target)}\n`)); continue; }
      const names = await this.expand(r.target);
      if (names.length !== 1) { this.stderr(`${this.prefix()}${r.target.map(seg => seg.t === 'lit' ? seg.v : seg.t === 'var' ? `$${seg.name}` : '').join('')}: ambiguous redirect\n`); return 1; }
      const name = names[0];
      if (r.op === '>&' || r.op === '<&') {
        if (name === '-') { this.io.delete(r.fd); continue; }
        if (/^\d+$/.test(name)) {
          const from = this.io.get(Number(name));
          if (!from) { this.stderr(`${this.prefix()}${name}: Bad file descriptor\n`); return 1; }
          this.io.set(r.fd, from);
          continue;
        }
      }
      try {
        if (r.op === '<') {
          const node = this.m.fs.resolve(name, this.cred, this.cwd).node;
          if (node.type === 'd') throw new FsError('EISDIR');
          this.io.set(r.fd, node.type === 'c' ? this.device(node, name) as Fd : Object.assign(new Input(this.m.fs.read(name, this.cred, this.cwd)), { file: true, path: this.m.fs.resolve(name, this.cred, this.cwd).path }));
          continue;
        }
        if (r.op === '>' && this.options.has('noclobber') && this.m.fs.has(name, this.cred, this.cwd)?.type === 'f') { this.stderr(`${this.prefix()}${name}: cannot overwrite existing file\n`); return 1; }
        const append = r.op === '>>' || r.op === '&>>';
        const out = this.open(name, append);
        this.io.set(r.op.startsWith('&') || (r.op === '>&') ? 1 : r.fd, out);
        if (r.op.startsWith('&') || r.op === '>&') this.io.set(2, out);
      } catch (error) {
        if (!(error instanceof FsError)) throw error;
        this.stderr(`${this.prefix()}${this.options.has('dash') ? `cannot ${r.op.includes('<') ? 'open' : 'create'} ${name}: ${error.code !== 'ENOENT' ? error.message : r.op.includes('<') ? 'No such file' : 'Directory nonexistent'}` : `${name}: ${error.message}`}\n`);
        return 1;
      }
    }
    return null;
  }
  open(name: string, append: boolean): Output {
    const node = this.m.fs.write(name, '', this.cred, this.cwd, { append, mode: 0o666 & ~this.umask });
    if (node.type === 'c') return this.device(node, name) as Output;
    return { tty: false, ino: node.ino, path: this.m.fs.resolve(name, this.cred, this.cwd).path, write: text => { if (!text) return; delete node.size; node.data += text; node.mtime = node.ctime = this.m.now(); } };
  }
  // The directory and files its commands hold.
  holding(): Held {
    return { cwd: this.cwd, files: [...this.io].flatMap(([fd, at]) => { const { path } = at as { path?: string }; return path === undefined ? [] : [{ fd, path, write: 'write' in at }]; }) };
  }
  device(node: Inode, name: string): Fd {
    const kind = `${node.rdev?.[0]}:${node.rdev?.[1]}`;
    if (kind === '5:0' || name.startsWith('/dev/pts') || name.startsWith('/dev/tty')) { const input = this.keyboard() as Input & Output; input.write = text => this.host.write(text); return input; }
    // /dev/zero and /dev/(u)random never end; here they give some bytes and stop.
    const random = () => Array.from({ length: 4096 }, () => String.fromCharCode(Math.floor(this.m.world.random() * 256))).join('');
    const input = new Input(kind === '1:5' ? '\u0000'.repeat(65536) : kind === '1:8' || kind === '1:9' ? random() : '') as Input & Output;
    input.write = () => { if (kind === '1:7') throw new FsError('ENOSPC'); };
    return input;
  }

  // bash says so when it is told to use a locale the computer does not have.
  checkLocale(name: string) {
    const value = this.env(name) ?? this.get(name) ?? '';
    if (!name.startsWith('LC_') || /^(C|POSIX)?$/.test(value) || locales(this.m).includes(localeName(value)) || (this.get('LC_ALL') && name !== 'LC_ALL')) return;
    this.stderr(`${this.prefix()}warning: setlocale: ${name}: cannot change locale (${value}): No such file or directory\n${this.m.distro === 'rhel' && name === 'LC_ALL' ? `${this.prefix()}warning: setlocale: LC_ALL: cannot change locale (${value})\n` : ''}`);
  }
  private async simple(c: Simple): Promise<number> {
    this.line = c.line;
    const substituted = this.status;
    const words = await this.fields(c.words);
    if (!words.length) {
      // Only assignments (and redirections).
      const saved = new Map(this.io);
      this.status = 0;
      try {
        for (const assign of c.assigns) { await this.assign(assign); this.checkLocale(assign.name); }
        const failed = await this.redirect(c.redirects);
        if (failed !== null) return failed;
      } finally { this.io = saved; }
      return c.words.length || c.assigns.some(a => a.value.some(seg => seg.t === 'cmd')) ? this.status : substituted === undefined ? 0 : 0;
    }
    const name = words[0];
    const keep = SPECIAL.has(name) && name === 'exec' && words.length === 1;
    const saved = new Map(this.io);
    const shadowed: [string, Variable | undefined][] = [];
    try {
      const failed = await this.redirect(c.redirects);
      if (failed !== null) return failed;
      for (const assign of c.assigns) {
        shadowed.push([assign.name, this.vars.get(assign.name)]);
        await this.assign(assign);
        this.vars.set(assign.name, { ...this.vars.get(assign.name)!, exported: true });
      }
      if (this.options.has('xtrace')) this.stderr(`${(this.get('PS4') ?? '+ ')}${words.map(quoted).join(' ')}\n`);
      return await this.invoke(words);
    } finally {
      if (!keep) this.io = saved;
      for (const [key, old] of shadowed.reverse()) if (old) this.vars.set(key, old); else this.vars.delete(key);
    }
  }
  private async assign({ name, value, append, list }: Simple['assigns'][number]) {
    if (list) { const items = await this.fields(list); this.vars.set(name, { ...this.vars.get(name), value: '', list: append ? [...this.list(name) ?? [], ...items] : items }); return; }
    // A ~ after = or : is a home directory here too.
    const tilded = value.map((seg, at) => seg.t === 'lit' && !seg.q ? { ...seg, v: seg.v.replace(at === 0 ? /(^|:)~(?=\/|:|$)/g : /(:)~(?=\/|:|$)/g, `$1${this.get('HOME') ?? '~'}`) } : seg);
    const text = await this.text(tilded);
    if (this.options.has('xtrace')) this.stderr(`${this.get('PS4') ?? '+ '}${name}${append ? '+' : ''}=${quoted(text)}\n`);
    this.set(name, append ? (this.vars.get(name)?.integer ? `${this.get(name) || 0}+${text}` : (this.get(name) ?? '') + text) : text);
  }

  // Runs a command by its words: a function, a builtin, or a program found through PATH.
  async invoke(words: string[], { functions = true, builtin = true } = {}): Promise<number> {
    const [name, ...args] = words;
    const fn = functions ? this.functions.get(name) : undefined;
    if (fn) return this.call(fn.body, name, args);
    if (builtin && BUILTINS.has(name)) return this.run(BUILTINS.get(name)!, name, args, name);
    const found = this.find(name);
    if (typeof found === 'string') { this.stderr(`${this.prefix()}${this.options.has('dash') ? found.replace(/(command not found|No such file or directory)$/, 'not found') : found}\n`); return found.endsWith('not found') || found.endsWith('No such file or directory') ? 127 : 126; }
    return this.exec(found.node, found.path, words);
  }
  // The program a name stands for, or what bash says when there is none.
  find(name: string): { node: Inode; path: string } | string {
    if (name.includes('/')) {
      try {
        const node = this.m.fs.resolve(name, this.cred, this.cwd).node;
        if (node.type === 'd') return `${name}: Is a directory`;
        return this.m.fs.can(node, 1, this.cred) && !this.m.fs.noExec.has(this.m.fs.rootOf(this.path(name))) ? { node, path: name } : `${name}: Permission denied`;
      } catch (error) { return `${name}: ${(error as Error).message}`; }
    }
    if (name === '') return ': command not found';
    let denied = '';
    for (const dir of (this.get('PATH') ?? '').split(':')) {
      const path = joinPath(dir || '.', name);
      const node = this.m.fs.has(path, this.cred, this.cwd);
      if (node?.type !== 'f') continue;
      if (this.m.fs.can(node, 1, this.cred)) return { node, path };
      denied ||= path;
    }
    return denied ? `${denied}: Permission denied` : `${name}: command not found`;
  }
  async call(body: Command, name: string, args: string[]): Promise<number> {
    if (this.scopes.length > 500) throw new Fault(`${name}: maximum function nesting level exceeded`);
    const saved = this.args;
    this.args = args;
    this.scopes.push(new Map());
    try { return await this.command(body); } catch (error) { if (error instanceof ReturnFrom) return error.status; throw error; } finally {
      this.args = saved;
      for (const [key, old] of this.scopes.pop()!) if (old) this.vars.set(key, old); else this.vars.delete(key);
    }
  }
  // Runs a program's file: one of ./commands, or a script (its first line says what runs it).
  async exec(node: Inode, path: string, words: string[]): Promise<number> {
    if (node.bin) {
      const fn = PROGRAMS.get(node.bin);
      if (!fn) { this.stderr(`${words[0]}: このコマンドは練習用の環境では動きません。\n`); return 126; }
      const p = this.only ?? this.m.spawn({ args: words.join(' '), comm: node.bin.slice(0, 15), ppid: this.job && !this.job.stop ? this.job.process.pid : this.pid, uid: this.cred.uid, tty: this.tty, stat: this.job ? 'R' : 'R+', cpu: 0 });
      p.look ??= () => this.holding();
      const previous = this.running;
      this.running = p;
      // set-user-ID programs run as the file's owner.
      const cred = this.cred;
      if ((node.mode & 0o4000) && node.uid !== cred.uid) this.cred = { ...cred, uid: node.uid };
      try { return await this.run(fn, words[0], words.slice(1), node.bin); } finally {
        if ((node.mode & 0o4000) && this.cred.uid === node.uid) this.cred = cred;
        this.running = previous; if (p !== this.only) this.m.procs.delete(p.pid);
        await this.meanwhile();
      }
    }
    const text = this.m.fs.text(node);
    if (/^\u007fELF|\u0000/.test(text)) { this.stderr(`${this.prefix()}${path}: cannot execute binary file: Exec format error\n`); return 126; }
    if (!this.m.fs.can(node, 4, this.cred)) { this.stderr(`/bin/bash: ${path}: Permission denied\n`); return 126; }
    const shebang = /^#!\s*(\S+)[ \t]*([^\n]*)/.exec(text);
    if (shebang) {
      let [, program, option] = shebang;
      const interpreter = this.m.fs.has(program, this.cred);
      if (!interpreter) { this.stderr(`${this.prefix()}${path}: cannot execute: required file not found\n`); return 127; }
      let rest = option.trim() ? [option.trim()] : [];
      if (interpreter.bin === 'env' && rest[0]) { program = rest[0]; rest = []; }
      return this.invoke([program, ...rest, path, ...words.slice(1)], { functions: false, builtin: false });
    }
    return this.runFile(text, path, words.slice(1));
  }
  // A script in a shell of its own.
  async runFile(text: string, name: string, args: string[], options: string[] = []): Promise<number> {
    const child = this.child();
    child.name = name; child.script = name; child.args = args;
    for (const option of options) child.options.add(option);
    const p = this.m.spawn({ pid: child.pid, args: `/bin/bash ${[name, ...args].join(' ')}`, comm: name.split('/').pop()!.slice(0, 15), ppid: this.pid, uid: this.cred.uid, tty: this.tty, stat: this.job ? 'S' : 'S+' });
    child.process = p; p.look = () => child.holding();
    try { return await child.isolated(() => child.runText(text)); } finally { this.m.procs.delete(p.pid); }
  }
  // A new shell process: only what is exported goes on.
  child(): Shell {
    const child = this.fork();
    child.vars = new Map([...this.vars].filter(([, v]) => v.exported).map(([name, v]) => [name, { value: v.value, exported: true }]));
    child.scopes = []; child.functions = new Map(); child.aliases = new Map(); child.options = new Set(); child.traps = new Map();
    child.vars.set('IFS', { value: ' \t\n' }); child.vars.set('PS2', { value: '> ' }); child.vars.set('PS4', { value: '+ ' });
    child.set('SHLVL', String(Number(this.get('SHLVL') ?? 0) + 1), true);
    child.pid = this.m.nextPid++; child.ppid = this.pid; child.status = 0; child.guarded = 0; child.script = ''; child.name = 'bash'; child.login = false; child.depth = this.depth + 1;
    if (child.depth > 40) throw new Fault('fork: retry: Resource temporarily unavailable', 254);
    return child;
  }
  // Runs program text command by command, so that a syntax error further down only shows when it is reached, as in bash.
  async runText(text: string): Promise<number> {
    let script: Script;
    try { script = parse(text, this.shopt.has('expand_aliases') && this.interactive ? this.aliases : undefined); } catch (error) {
      if (!(error instanceof SyntaxFault)) throw error;
      const lines = text.split('\n');
      // What stands before the fault still runs.
      for (let n = error.line - 1; n > 0; n--) {
        try { const good = parse(lines.slice(0, n).join('\n')); if (!this.options.has('noexec')) await this.runScript(good); break; } catch (inner) { if (!(inner instanceof SyntaxFault)) throw inner; }
      }
      const name = this.script || 'bash';
      this.stderr(`${name}: line ${error.line}: ${error.message}\n`);
      if (/near unexpected token/.test(error.message)) this.stderr(`${name}: line ${error.line}: \`${lines[error.line - 1] ?? ''}'\n`);
      return this.status = 2;
    }
    if (!this.options.has('verbose')) return this.runScript(script);
    const lines = text.replace(/\n$/, '').split('\n');
    let shown = 0;
    for (let k = 0; k < script.length; k++) {
      const until = script[k + 1] ? script[k + 1].line - 1 : lines.length;
      while (shown < Math.max(until, script[k].line)) this.stderr(`${lines[shown++]}\n`);
      await this.andOr(script[k]);
    }
    return this.status;
  }

  running: Process | null = null;
  private async run(fn: CommandFn, shown: string, args: string[], name: string): Promise<number> {
    const io = this.io;
    const stream = (fd: number) => io.get(fd) as Output | undefined;
    const ctx: Ctx = {
      sh: this, m: this.m, name, io,
      in: (io.get(0) as Input | undefined) ?? new Input(),
      out: text => { if (text) stream(1)?.write(text); },
      err: text => { if (text) stream(2)?.write(text); },
      fail: (message, status = 1) => { stream(2)?.write(`${name}: ${message}\n`); return status; },
      outTty: Boolean(stream(1)?.tty),
    };
    try { return (await fn(ctx, args)) ?? 0; } catch (error) {
      if (error instanceof FsError) { ctx.err(`${name}: ${error.message}\n`); return 1; }
      if (error instanceof Usage) { ctx.err(error.message.replace(/^@/, shown)); return error.status; }
      throw error;
    }
  }

  // Waits, as sleep does: until the clock gets there, or a signal comes. Throws when killed.
  async wait(seconds: number): Promise<void> {
    const world = this.m.world;
    this.turns = 0;
    const process = this.running ?? this.process;
    const job = this.job ?? this.root().frontJob;
    let left = seconds * 1000;
    for (;;) {
      const front = !job?.behind;
      if (this.host.instant && front) {
        // What runs behind goes on for a while first.
        if (this.root().jobs.some(other => other.state === 'Running' && !other.process.signal)) for (let i = 0; i < 30; i++) await new Promise(resolve => setTimeout(resolve, 0));
        await world.advance(left);
        return;
      }
      const began = world.now();
      if (this.work) this.work.waits++;
      const wake = await new Promise<number>(resolve => {
        const timer = Number.isFinite(left) ? world.at(began + left, () => resolve(-1)) : null;
        const on = (signal: number) => {
          if ([17, 18, 23, 28].includes(signal)) return;
          if (this.traps.get(SIGNALS[signal]) === '' || (signal === 1 && this.noHup)) return;
          if (timer) world.cancel(timer);
          resolve(signal);
        };
        if (process) process.signal = on;
        if (front) this.root().signalFront = on;
      });
      if (this.work) this.work.waits--;
      if (process) process.signal = undefined;
      if (front) this.root().signalFront = null;
      if (wake === -1) return;
      if (wake === 19 || wake === 20) {
        left -= world.now() - began;
        if (process) process.stat = 'T';
        await new Promise<void>((resolve, reject) => {
          const on = (signal: number) => { if (signal === 18) resolve(); else if (![17, 19, 20, 23, 28].includes(signal)) reject(new Killed(signal)); };
          if (process) process.signal = on;
          if (job) { job.resume = on; job.state = 'Stopped'; job.told = false; job.stop?.(); }
        });
        if (process) process.stat = process.cpu > 0 ? 'R' : 'S';
        continue;
      }
      throw new Killed(wake);
    }
  }
  signalFront: ((signal: number) => void) | null = null;
  // The background work this shell is part of, when a service or a timed job runs it (./commands/systemd.ts).
  work: Work | null = null;
  noHup = false;
  job: Job | null = null;
  frontJob: Job | null = null;

  addJob(job: Job) {
    job.id = Math.max(0, ...this.jobs.map(other => other.id)) + 1;
    job.behind = true;
    this.jobs.push(job);
    void job.done.then(status => { job.state = 'Done'; job.status = status; this.m.procs.delete(job.process.pid); });
  }
  // command & : starts it and goes on. It really runs on, whenever the clock moves.
  private async background(item: AndOr): Promise<number> {
    const child = this.fork();
    child.base = child;
    const single = !item.rest.length && item.first.commands.length === 1 && item.first.commands[0].t === 'simple';
    // Anything more than one program is run by a copy of the shell.
    const process = this.m.spawn({ ...single ? { args: item.src } : { args: this.process?.args ?? 'bash', comm: 'bash', rss: 3400, vsz: 8700 }, ppid: this.pid, uid: this.cred.uid, tty: this.tty, stat: 'S' });
    child.process = process; child.pid = this.pid; process.look = () => child.holding();
    if (!item.first.commands[0] || (this.io.get(0) as Input).tty) child.io.set(0, Object.assign(new Input(), { idle: true }));
    let finish: (status: number) => void = () => {};
    const done = new Promise<number>(resolve => { finish = resolve; });
    const job: Job = { id: 0, src: item.src.replace(/^\(\s*([^()\n]*?)\s*\)$/, '( $1 )'), process, state: 'Running', status: 0, done, behind: true };
    this.addJob(job);
    child.job = job;
    // A single program is the process itself, with no shell around it.
    child.running = null;
    child.only = single ? process : null;
    this.lastPid = process.pid;
    if (this.interactive) this.host.write(`[${job.id}] ${process.pid}\n`);
    void child.isolated(() => child.list_(item)).then(finish, error => finish(error instanceof Killed ? 128 + (job.killed = error.signal) : 1));
    for (let i = 0; i < 30; i++) await Promise.resolve();
    return this.status = 0;
  }
  only: Process | null = null;

  // Each time something in front ends, the jobs that ended meanwhile are told of.
  private async meanwhile() {
    if (!this.interactive || !this.jobs.length) return;
    for (let i = 0; i < 20; i++) await Promise.resolve();
    this.reportJobs();
  }
  // The line a job's state is told in: [1]+  Running                 sleep 100 &
  jobLine(job: Job, { long = false } = {}): string {
    const live = this.jobs;
    const mark = job === live.at(-1) ? '+' : job === live.at(-2) ? '-' : ' ';
    const { killed } = job;
    const state = job.state === 'Done' ? killed ? ({ 2: 'Interrupt', 9: 'Killed', 15: 'Terminated', 1: 'Hangup' } as Record<number, string>)[killed] ?? 'Terminated' : job.status ? `Exit ${job.status}` : 'Done' : job.state;
    return `[${job.id}]${mark}  ${long ? `${job.process.pid} ` : ''}${state.padEnd(24)}${job.src}${job.state === 'Running' ? ' &' : ''}\n`;
  }
  reportJobs() {
    for (const job of [...this.jobs]) {
      if (job.state === 'Stopped' && !job.told) { job.told = true; this.host.write(`\n${this.jobLine(job)}`); continue; }
      if (job.state !== 'Done') continue;
      this.host.write(this.jobLine(job));
      this.jobs = this.jobs.filter(other => other !== job);
    }
  }

  // Ctrl+C, Ctrl+Z at the terminal.
  key(signal: 2 | 20 | 3) {
    if (this.signalFront) this.signalFront(signal);
    else if (signal !== 20) this.interrupted = true;
  }

  prompt(name = 'PS1'): string {
    const ps = this.get(name) ?? '';
    const home = this.get('HOME') ?? '';
    const cwd = home && (this.cwd === home || this.cwd.startsWith(`${home}/`)) ? `~${this.cwd.slice(home.length)}` : this.cwd;
    const t = new Date(this.m.now() + 9 * 3600_000).toISOString();
    return ps.replace(/\\\[|\\\]/g, '').replace(/\\([uhHwWd$tTAnsv!#\\]|\d{3})/g, (_, c: string) => {
      switch (c) {
        case 'u': return this.user; case 'h': return this.m.hostname.split('.')[0]; case 'H': return this.m.hostname;
        case 'w': return cwd; case 'W': return cwd === '~' || cwd === '/' ? cwd : cwd.split('/').pop()!;
        case '$': return this.cred.uid === 0 ? '#' : '$'; case 't': return t.slice(11, 19); case 'A': return t.slice(11, 16); case 'T': return t.slice(11, 19);
        case 'd': return new Date(this.m.now()).toDateString().slice(0, 10); case 'n': return '\n'; case 's': return 'bash'; case 'v': return '5.2';
        case '!': return String(this.history.length + 1); case '#': return String(this.history.length + 1); case '\\': return '\\';
      }
      return String.fromCharCode(parseInt(c, 8));
    });
  }

  // Reads and runs command lines until exit or Ctrl+D.
  async interact(): Promise<number> {
    this.interactive = true;
    for (;;) {
      this.reportJobs();
      let text: string | null;
      try { text = await this.host.ask(this.prompt(), { command: this }); } catch (error) { if (error instanceof Killed) { this.status = 130; continue; } throw error; }
      if (text === null) { this.host.write(this.login ? 'logout\n' : 'exit\n'); return this.status; }
      const status = await this.enter(text);
      if (status !== null) return status;
    }
  }
  // One typed command (with its further lines, when it needs them). Returns a status when the shell ends.
  async enter(text: string): Promise<number | null> {
    this.interrupted = false;
    let script: Script;
    for (;;) {
      const expanded = this.recall(text);
      if (expanded === null) { this.remember(text); return null; }
      text = expanded;
      try { script = parse(text, this.aliases); break; } catch (error) {
        if (!(error instanceof SyntaxFault)) throw error;
        if (error.incomplete) {
          let more: string | null;
          try { more = await this.host.ask(this.prompt('PS2'), { command: this }); } catch (inner) { if (inner instanceof Killed) { this.status = 130; return null; } throw inner; }
          if (more === null) { this.stderr(`bash: ${error.message}\n`); this.remember(text); this.status = 2; return null; }
          text += `\n${more}`;
          continue;
        }
        this.stderr(`bash: ${error.message}\n`);
        this.remember(text); this.status = 2;
        return null;
      }
    }
    this.remember(text);
    if (!text.trim()) return null;
    await this.host.before?.(text, this);
    let ended: number | null = null;
    // The line runs as a job, so that Ctrl+Z can put it aside.
    let stop: () => void = () => {};
    const stopped = new Promise<'stopped'>(resolve => { stop = () => resolve('stopped'); });
    const process = { pid: 0 } as Process;
    const front: Job = { id: 0, src: text, process, state: 'Running', status: 0, done: Promise.resolve(0), behind: false, stop: () => stop() };
    this.frontJob = front;
    const work = this.runScript(script).then(() => null, (error: unknown) => {
      if (error instanceof ExitShell) return error.status;
      if (error instanceof Killed) { this.status = 128 + error.signal; if (error.signal === 2) this.host.write('^C\n'); else if (error.signal === 15) this.host.write('Terminated\n'); else if (error.signal === 9) this.host.write('Killed\n'); return null; }
      if (error instanceof Fault) { this.stderr(`bash: ${error.message}\n`); this.status = 1; return null; }
      if (error instanceof LoopJump || error instanceof ReturnFrom) return null;
      throw error;
    });
    const result = await Promise.race([work, stopped]);
    if (result === 'stopped') {
      const running = this.running;
      const real = this.m.procs.get(running?.pid ?? 0) ?? this.m.spawn({ args: text, ppid: this.pid, uid: this.cred.uid, tty: this.tty, stat: 'T' });
      Object.assign(front, { src: script.at(-1)?.src ?? text, process: real, done: work.then(() => this.status) });
      this.addJob(front); front.told = true;
      this.running = null;
      this.host.write(`^Z\n${this.jobLine(front)}`);
      this.status = 148;
    } else ended = result;
    if (this.frontJob === front) this.frontJob = null;
    await this.host.after?.(text, this);
    return ended;
  }
  remember(text: string) {
    if (!text.trim() || text.startsWith(' ') || this.history.at(-1) === text) return;
    this.history.push(text);
  }
  // !!, !n, !-n, !word: the line with what they stand for, or null after an error.
  recall(text: string): string | null {
    if (!text.includes('!') || /^\s*#/.test(text)) return text;
    let failed = '', changed = false;
    const out = text.replace(/'[^']*'|\\!|!(!|-?\d+|\$|[A-Za-z][\w./-]*)/g, (whole, what?: string) => {
      if (what === undefined) return whole;
      let found: string | undefined;
      if (what === '!') found = this.history.at(-1);
      else if (what === '$') found = this.history.at(-1)?.trim().split(/\s+/).pop();
      else if (/^-?\d+$/.test(what)) { const n = Number(what); found = n < 0 ? this.history.at(n) : this.history[n - 1]; }
      else found = this.history.findLast(line => line.startsWith(what));
      if (found === undefined) failed = `!${what}`;
      changed = true;
      return found ?? '';
    });
    if (failed) { this.stderr(`bash: ${failed}: event not found\n`); return null; }
    if (changed) this.host.write(`${out}\n`);
    return out;
  }
}
export class Usage extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

// Text as `set -x` and `export -p` show it: quoted when it must be.
export const quoted = (text: string) => /^[A-Za-z0-9_@%+=:,./^-]+$/.test(text) ? text : `'${text.replace(/'/g, "'\\''")}'`;

// {a,b} and {1..5}, before any other expansion: the words one word stands for.
function braces(word: Word): Word[] {
  if (!word.some(seg => seg.t === 'lit' && !seg.q && seg.v.includes('{'))) return [word];
  type Atom = string | Seg;
  const atoms: Atom[] = word.flatMap<Atom>(seg => seg.t === 'lit' && !seg.q ? [...seg.v] : [seg]);
  const expand = (list: Atom[]): Atom[][] => {
    for (let i = 0; i < list.length; i++) {
      if (list[i] !== '{') continue;
      let depth = 0, end = -1;
      const commas: number[] = [];
      for (let j = i; j < list.length; j++) {
        if (list[j] === '{') depth++;
        else if (list[j] === '}' && --depth === 0) { end = j; break; }
        else if (list[j] === ',' && depth === 1) commas.push(j);
      }
      if (end < 0) continue;
      const before = list.slice(0, i), after = expand(list.slice(end + 1));
      let middles: Atom[][] | null = null;
      if (commas.length) {
        const cuts = [i, ...commas, end];
        middles = cuts.slice(0, -1).flatMap((cut, k) => expand(list.slice(cut + 1, cuts[k + 1])));
      } else {
        const inner = list.slice(i + 1, end);
        const m = inner.every(atom => typeof atom === 'string') ? /^(-?\d+|[A-Za-z])\.\.(-?\d+|[A-Za-z])(?:\.\.(-?\d+))?$/.exec(inner.join('')) : null;
        if (m && /\d/.test(m[1]) === /\d/.test(m[2])) {
          const numeric = /\d/.test(m[1]);
          const [a, b] = [m[1], m[2]].map(x => numeric ? Number(x) : x.charCodeAt(0));
          const width = numeric && [m[1], m[2]].some(x => /^-?0\d/.test(x)) ? Math.max(m[1].length, m[2].length) : 0;
          const step = Math.max(1, Math.abs(Number(m[3] ?? 1)));
          middles = [];
          for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? step : -step) middles.push([...(numeric ? String(v).padStart(width, '0') : String.fromCharCode(v))]);
        }
      }
      if (!middles) { const rest = expand(list.slice(i + 1)); return rest.map(tail => [...before, '{', ...tail]); }
      return middles.flatMap(middle => after.map(tail => [...before, ...middle, ...tail]));
    }
    return [list];
  };
  return expand(atoms).map(list => {
    const out: Word = [];
    for (const atom of list) {
      const last = out.at(-1);
      if (typeof atom !== 'string') out.push(atom);
      else if (last?.t === 'lit' && !last.q) last.v += atom;
      else out.push({ t: 'lit', v: atom, q: false });
    }
    return out;
  }).filter(list => list.length);
}
