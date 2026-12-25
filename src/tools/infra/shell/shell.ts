// The practice shell: runs what ./parse.ts read, on a Machine (./machine.ts). It imitates bash closely enough for the lessons and
// for small scripts: expansion, pipes, redirections, jobs, functions, options. Commands are in ./builtins.ts and ./commands/*.
// Nothing outside the page is reached: files, processes and other computers are all part of the imitation.
import { arithmetic, ArithError, globRegex, hasGlob, unescapeGlob } from './expand.ts';
import { Life, signalText, upFrom } from './life.ts';
import { BEFORE_RUN, SIGNALS, type Held, type Machine, type Process, type User, type Wake, type Work } from './machine.ts';
import { parse, quotedWord, SyntaxFault, type AndOr, type Command, type Pipeline, type Redirect, type Script, type Seg, type Simple, type Word } from './parse.ts';
import { basename, bin, dirname, FsError, joinPath, normalize, rejoin, shown as readable, unbin, type Cred, type Inode } from './vfs.ts';
import { localeName, locales } from './zone.ts';
import { collation } from './commands/text-collate.ts';

// What a command reads: text with a position, shared by the commands of a loop. The keyboard is read a line at a time.
export class Input {
  text: string; pos = 0; tty: boolean;
  // The terminal, as a command behind has it: nothing comes from it.
  idle?: boolean;
  // Opened with < from a regular file, not a pipe (wc sets its columns by it).
  file = false;
  line?: () => Promise<string | null>;
  // A device that never ends (/dev/zero): makes as many bytes as are asked for. Who asks for all gets `want` of them.
  endless?: (n: number) => string;
  want = 65536;
  constructor(text = '', tty = false, line?: () => Promise<string | null>) { this.text = rejoin(text); this.tty = tty; this.line = line; }
  // The next n bytes, leaving the rest for the next command.
  async bytes(n: number): Promise<string> {
    if (this.endless) return this.endless(n);
    if (this.tty) return unbin(bin(await this.all()).slice(0, n));
    const next = bin(this.text.slice(this.pos, this.pos + n));
    this.text = unbin(next.slice(n)) + this.text.slice(this.pos + n); this.pos = 0;
    return unbin(next.slice(0, n));
  }
  async all(): Promise<string> {
    if (this.endless) return this.endless(this.want);
    if (this.tty && this.line) { let out = ''; for (;;) { const line = await this.line(); if (line === null) return out; out += `${line}\n`; } }
    const rest = this.text.slice(this.pos); this.pos = this.text.length; return rest;
  }
  async readLine(): Promise<string | null> {
    if (this.tty) return this.line ? this.line() : null;
    if (this.endless && !this.text) this.text = this.endless(this.want);
    if (this.pos >= this.text.length) return null;
    let end = this.text.indexOf('\n', this.pos);
    if (end < 0) end = this.text.length;
    const line = this.text.slice(this.pos, end);
    this.pos = end + 1;
    return line;
  }
}
// `nul`: /dev/null. `ino`: the regular file it goes to (cat and grep refuse to read the file they write).
export interface Output { write(text: string): void; tty: boolean; nul?: boolean; ino?: number; path?: string }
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
  // Where time jumps: a key (Ctrl+C, Ctrl+Z, Ctrl+\) pressed while a command runs, if one comes within so many milliseconds.
  press?(within: number): { signal: 2 | 3 | 20; after: number } | null;
}

export class ExitShell extends Error { status: number; constructor(status: number) { super('exit'); this.status = status; } }
export class ReturnFrom extends Error { status: number; constructor(status: number) { super('return'); this.status = status; } }
export class LoopJump extends Error { kind: 'break' | 'continue'; depth: number; constructor(kind: 'break' | 'continue', depth: number) { super(kind); this.kind = kind; this.depth = depth; } }
// Ended by a signal. `life`: the process it was sent to; without one, everything in front ends, as after Ctrl+C with nobody at the keys.
// `told`: the ^C stands on the screen already, with the prompt it was pressed at.
export class Killed extends Error { signal: number; life?: Life; told?: boolean; constructor(signal: number, life?: Life) { super('killed'); this.signal = signal; this.life = life; } }
// An error that ends the command line (a failed ${x:?}, an unset variable under set -u).
export class Fault extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

// `unset`: only marked so far (export x, local x), with no value yet.
export interface Variable { value: string; exported?: boolean; readonly?: boolean; list?: string[]; integer?: boolean; unset?: boolean }
export interface Job {
  id: number; src: string; process: Process; state: 'Running' | 'Stopped' | 'Done'; status: number; done: Promise<number>;
  // The signal that ended it.
  killed?: number;
  // Not (or no longer) in the foreground, so Ctrl+C does not reach it.
  behind: boolean;
  // Its processes, the first to start first (./life.ts), and the shell whose list it is on.
  lives?: Set<Life>;
  table?: Shell;
  // Told when something put aside with Ctrl+Z ends; and that this is only a copy of a job, for trying a command out (../lab.ts).
  ended?: (status: number) => void;
  copied?: boolean;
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
  // What it was called as: bash, /bin/bash, sh.
  called?: string;
  // Prints "name: message" as an error and returns the status.
  fail(message: string, status?: number): number;
  outTty: boolean;
}
// The most bytes that are really made for a file or a pipe; beyond it only the size counts.
export const LARGE = 1 << 26;
// Random bytes, as text: a quick sequence of its own, begun with the world's chance.
export function randomText(random: () => number, n: number): string {
  const bytes = new Uint8Array(n);
  let x = Math.floor(random() * 0xffffffff) | 1, out = '';
  for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; bytes[i] = x >>> 11; }
  for (let i = 0; i < n; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return unbin(out);
}
export type CommandFn = (ctx: Ctx, args: string[]) => number | void | Promise<number | void>;
// Programs, by the name in their file's `bin`; and what the shell itself runs.
export const PROGRAMS = new Map<string, CommandFn>();
export const BUILTINS = new Map<string, CommandFn>();
export const programs = (table: Record<string, CommandFn>) => { for (const [name, fn] of Object.entries(table)) PROGRAMS.set(name, fn); };
export const builtins = (table: Record<string, CommandFn>) => { for (const [name, fn] of Object.entries(table)) BUILTINS.set(name, fn); };

// The builtins of bash that dash does not have.
const NOT_DASH = new Set(['bind', 'builtin', 'caller', 'compgen', 'complete', 'compopt', 'declare', 'dirs', 'disown', 'enable', 'fc', 'help', 'history', 'let', 'logout', 'mapfile', 'popd', 'pushd', 'readarray', 'shopt', 'source', 'suspend', 'typeset']);
export const hasBuiltin = (sh: Shell, name: string) => BUILTINS.has(name) && !(sh.dash && NOT_DASH.has(name));
const SPECIAL = new Set([':', '.', 'break', 'continue', 'eval', 'exec', 'exit', 'export', 'readonly', 'return', 'set', 'shift', 'source', 'trap', 'unset']);
let steps = 0;

export class Shell {
  m: Machine;
  host: Host;
  cred: Cred;
  cwd = '/';
  vars = new Map<string, Variable>();
  scopes: Map<string, Variable | undefined>[] = [];
  functions = new Map<string, { body: Command; src: string; exported?: boolean }>();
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
  // How many lines HISTSIZE has pushed out of it, and how many are in the file already.
  historyBase = 0;
  historySaved = 0;
  // set +H: no ! at the prompt.
  noBang = false;
  // Lines typed so far (dash numbers them), the functions being run, and the loops around a command.
  typed = 0;
  calls: string[] = [];
  loops = 0;
  // How deep in $(...), eval and source: set -x repeats its + so often.
  nest = 0;
  // A copy made by fork: ( ... ), $(...), a part of a pipe; and that of a shell with a prompt.
  copied = false;
  talks = false;
  // Commands come from standard input.
  fromStdin = false;
  // The pipes of <(...) and >(...) of the commands being run; those of `exec` stay until the shell ends.
  pipes: { fd: number; node: Inode; feed?: { child: Shell; body: Script } }[] = [];
  kept: Shell['pipes'] = [];
  umask = 0o022;
  limits = new Map<string, string>();
  pid: number;
  ppid = 1;
  tty = 'pts/0';
  io: Io;
  guarded = 0;
  depth = 0;
  process: Process | null = null;
  // This shell as signals see it, or while it runs a program, that program.
  life: Life;
  interrupted = false;
  // The keys now go to a shell inside this one (su, ssh, bash), or to whatever it hands them on to (tmux).
  inner: Shell | null = null;
  relay: ((signal: 2 | 20 | 3) => void) | null = null;
  // Set in a tmux session: Ctrl+b d calls it (the terminal drops the line being typed) and the shell before it is back, while
  // this one goes on.
  detach?: () => void;
  // Where `ssh` or `su` came from.
  origin?: Shell;
  hashed = new Map<string, { path: string; hits: number }>();
  dirs: string[] = [];
  // `exit` has warned of stopped jobs; how many `source`d files are being read; getopts' place in a word.
  warned = false;
  sourcing = 0;
  optAt = 0;

  constructor(m: Machine, host: Host, user: User, { home = true } = {}) {
    this.m = m; this.host = host; this.cred = m.cred(user);
    this.pid = m.nextPid++;
    this.life = new Life(null, null, null); this.life.owner = this;
    this.io = new Map<number, Fd>([[0, this.keyboard()], [1, { write: text => this.host.write(text), tty: true }], [2, { write: text => this.host.write(text), tty: true }]]);
    this.identity(user);
    if (home) this.cwd = m.fs.has(user.home)?.type === 'd' ? user.home : '/';
    this.set('PWD', this.cwd, true); this.set('SHLVL', '1', true);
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
    copy.options = new Set(this.options); copy.shopt = new Set(this.shopt); copy.traps = new Map([...this.traps].filter(([name, body]) => body === '' && SIGNALS.includes(name) && name !== 'EXIT'));
    copy.args = [...this.args]; copy.io = new Map(this.io); copy.jobs = []; copy.inherited = this.jobs.length ? this.jobs : this.inherited; copy.interactive = false;
    copy.copied = true; copy.talks = this.talks || this.interactive; copy.pipes = []; copy.kept = []; copy.calls = [...this.calls]; copy.hashed = new Map([...this.hashed].map(([name, entry]) => [name, { ...entry }]));
    copy.limits = new Map(this.limits); copy.base = this.root(); copy.only = null;
    return copy;
  }

  // Ubuntu's sh.
  get dash() { return this.options.has('dash'); }

  // Variables
  get(name: string): string | undefined {
    // dash has none of these of its own.
    if (this.dash && /^(RANDOM|SECONDS|EPOCHSECONDS|E?UID|HOSTNAME|BASH\w*|SHLVL|FUNCNAME|LINENO)$/.test(name)) return this.vars.get(name)?.value;
    switch (name) {
      case '?': return String(this.status);
      case '#': return String(this.args.length);
      case '$': return String(this.pid);
      case '!': return this.lastPid ? String(this.lastPid) : '';
      case '0': return this.name;
      case '-': return this.dash ? ['errexit', 'interactive', 'nounset', 'xtrace'].filter(option => this.options.has(option)).map(option => ({ errexit: 'e', interactive: 'i', nounset: 'u', xtrace: 'x' })[option]).join('') : `${this.options.has('errexit') ? 'e' : ''}h${this.interactive ? 'im' : ''}${this.options.has('nounset') ? 'u' : ''}${this.options.has('xtrace') ? 'x' : ''}B${this.interactive ? 'H' : ''}${this.commandText ? 'c' : this.fromStdin || (this.interactive && !this.script) ? 's' : ''}`;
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
      case 'BASH_SOURCE': case 'FUNCNAME': return this.list(name)?.[0];
    }
    if (/^\d+$/.test(name)) return this.args[Number(name) - 1];
    const element = /^(\w+)\[(.*)\]$/.exec(name);
    if (element) {
      const list = this.list(element[1]);
      if (element[2] === '@' || element[2] === '*') return list?.filter(item => item !== undefined).join(' ');
      const at = this.compute(element[2].replace(/\$(\w+|\{\w+\})/g, (_, n: string) => this.get(n.replace(/[{}]/g, '')) ?? '0'));
      return list?.[at < 0 ? list.length + at : at];
    }
    const v = this.vars.get(name);
    return v?.unset ? undefined : v?.list ? v.list[0] : v?.value;
  }
  list(name: string): string[] | undefined {
    if (name === 'BASH_SOURCE') return this.script ? [this.script] : undefined;
    if (name === 'FUNCNAME') return this.calls.length ? [...this.calls].reverse() : undefined;
    const v = this.vars.get(name);
    return v?.list ?? (v && !v.unset ? [v.value] : undefined);
  }
  set(name: string, value: string, exported?: boolean) {
    const element = /^(\w+)\[(.*)\]$/.exec(name);
    if (element) {
      const held = this.vars.get(element[1]), list = [...held?.list ?? (held && !held.unset ? [held.value] : [])], at = this.compute(element[2].replace(/\$(\w+|\{\w+\})/g, (_, n: string) => this.get(n.replace(/[{}]/g, '')) ?? '0'));
      if (held?.readonly) throw new Fault(`${element[1]}: readonly variable`);
      if (at < -list.length) throw new Fault(`${name}: bad array subscript`);
      list[at < 0 ? list.length + at : at] = value;
      this.vars.set(element[1], { ...held, value: '', unset: undefined, list });
      return;
    }
    const old = this.vars.get(name);
    if (old?.readonly) throw new Fault(this.dash ? `${name}: is read only` : `${name}: readonly variable`);
    if (name === 'PATH') this.hashed.clear();
    if (old?.integer) value = String(arithmetic(value, this.arith()));
    this.vars.set(name, { ...old, value, list: undefined, unset: undefined, exported: exported ?? old?.exported ?? this.options.has('allexport') });
    if (name === 'HISTSIZE') this.trimHistory();
  }
  arith() { return { get: (name: string) => this.get(name), set: (name: string, value: string) => this.set(name, value) }; }
  environment(): [string, string][] { return [...this.vars].filter(([, v]) => v.exported && !v.unset).map(([name, v]) => [name, v.value]); }
  env(name: string): string | undefined { const v = this.vars.get(name); return v?.exported && !v.unset ? v.value : undefined; }
  // Local variables of a function: remembered here, put back when it returns.
  local(name: string) { const scope = this.scopes.at(-1); if (scope && !scope.has(name)) { scope.set(name, this.vars.get(name)); } }

  path(path: string) { return normalize(path, this.cwd); }
  get user() { return this.m.userName(this.cred.uid); }
  // bash -c: errors say "bash: line 1:".
  commandText = false;
  // Ubuntu's sh is dash (the option 'dash' marks it), which words its errors in its own way.
  prefix() {
    if (this.dash) return `${this.script || this.name}: ${this.line}: `;
    if (this.interactive || this.talks) return `${/bash$/.test(this.name) ? this.name : 'bash'}: `;
    // A function of `bash -c` has no file.
    return this.script ? `${this.script}: line ${this.line}: ` : `${this.commandText && this.calls.length ? 'environment' : this.name}: line ${this.line}: `;
  }
  stderr(text: string) { (this.io.get(2) as Output | undefined)?.write(text); }

  // Expansion. A field keeps two forms: the text, and the pattern in which quoted characters are escaped.
  async fields(words: Word[]): Promise<string[]> {
    const out: string[] = [];
    for (const word of words) for (const braced of this.dash ? [word] : braces(word)) out.push(...await this.expand(braced));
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
        const all = seg.name === '@' || seg.name === '*' ? this.args : /\[[@*]\]$/.test(seg.name) ? (this.list(seg.name.replace(/\[.*$/, '')) ?? []).flatMap((item, k) => item === undefined ? [] : [seg.indirect ? String(k) : item]) : null;
        if (all && seg.op === ':' && !seg.length && !this.dash) {
          // Some of the list: ${a[@]:1:2}; ${@:1} counts from $0.
          const own = seg.name.length > 1, whole = own ? all : [this.name, ...all], from = this.compute(await this.text(seg.arg!)), start = from < 0 ? whole.length + from : from, count = seg.arg2 ? this.compute(await this.text(seg.arg2)) : Infinity;
          const items = whole.slice(own || start > 0 ? start : 1, count === Infinity ? undefined : start + count);
          if (seg.q && !seg.name.includes('@')) add(items.join((this.get('IFS') ?? ' ')[0] ?? ''), true);
          else items.forEach((item, k) => { if (k > 0) end(); if (seg.q) add(item, true); else addSplit(item); });
          continue;
        }
        if (all && !seg.length && (seg.name === '@' || seg.name.endsWith('[@]') || !seg.q)) {
          const items = seg.op ? await Promise.all(all.map(item => this.operate(seg, item))) : all;
          items.forEach((item, k) => { if (k > 0) end(); if (seg.q) add(item, true); else addSplit(item); });
          continue;
        }
        const value = await this.variable(seg);
        if (seg.q) add(value, true); else addSplit(value);
      } else if (seg.t === 'cmd' && seg.proc) add(await this.pipeFor(seg.body, seg.proc), true);
      else if (seg.t === 'cmd') {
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
  async pattern(word: Word, every = false): Promise<string> {
    let out = '';
    if (every) { for (const seg of word) out += seg.q ? (await this.text([seg])).replace(/[\s\S]/gu, '\\$&') : await this.text([seg]); return out; }
    for (const seg of word) out += seg.t === 'lit' ? seg.q ? seg.v.replace(/[\\*?[\]]/g, '\\$&') : seg.v
      : seg.q ? (await this.text([seg])).replace(/[\\*?[\]]/g, '\\$&') : await this.text([seg]);
    return out;
  }
  compute(expr: string): number {
    const text = expr.trim(), vars = this.arith();
    if (this.dash) {
      if (/\*\*|\+\+|--|,/.test(expr)) throw new Fault(`arithmetic expression: expecting primary: "${text}"`);
      vars.get = name => { const value = this.get(name); if (value && !/^[-+]?(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)$/.test(value)) throw new Fault(`Illegal number: ${value}`); return value; };
    }
    try { return arithmetic(expr, vars); } catch (error) {
      if (!(error instanceof ArithError)) throw error;
      throw new Fault(!this.dash ? error.message : /division by 0/.test(error.message) ? `arithmetic expression: division by zero: "${text}"` : `arithmetic expression: expecting ${/in expression/.test(error.message) ? 'EOF' : 'primary'}: "${text}"`);
    }
  }
  async variable(seg: Extract<Seg, { t: 'var' }>): Promise<string> {
    if (this.dash && (/\[/.test(seg.name) || /^(:|\/\/?|\^\^?|,,?)$/.test(seg.op ?? ''))) throw new Fault('Bad substitution');
    let value = this.get(seg.name);
    if (seg.indirect) return /\]$/.test(seg.name) ? (this.list(seg.name.replace(/\[.*$/, '')) ?? []).flatMap((item, k) => item === undefined ? [] : [k]).join(' ') : value ? this.get(value) ?? '' : '';
    if (seg.length) return String(/^[@*]$/.test(seg.name) ? this.args.length : /\[[@*]\]$/.test(seg.name) ? this.list(seg.name.replace(/\[.*$/, ''))?.filter(item => item !== undefined).length ?? 0 : [...value ?? ''].length);
    if (!seg.op) {
      if (value === undefined && this.options.has('nounset') && !'@*'.includes(seg.name)) throw new Fault(this.dash ? `${seg.name}: parameter not set` : `${seg.name}: unbound variable`, 127);
      return value ?? '';
    }
    const colon = seg.op.length === 2 && seg.op[0] === ':';
    const missing = value === undefined || (colon && value === '');
    switch (seg.op.replace(':', '') || ':') {
      case '-': return missing ? this.text(seg.arg!) : value!;
      case '=': if (missing) { value = await this.text(seg.arg!); this.set(seg.name, value); } return value!;
      case '+': return missing ? '' : this.text(seg.arg!);
      case '?': if (missing) throw new Fault(`${seg.name}: ${await this.text(seg.arg!) || (colon ? 'parameter null or not set' : 'parameter not set')}`, 127); return value!;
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
    return found.map(entry => entry.shown).sort(collation(this.m, this));
  }
  // <(cmd) and >(cmd): the name of a pipe with what the command prints, or with what it is to read once this command is done.
  private async pipeFor(body: Script, way: '<' | '>'): Promise<string> {
    const { fs } = this.m, child = this.fork(), node = fs.create('p', 0o600, this.cred);
    fs.nodes.delete(node.ino);
    let fd = 63;
    while (fs.fds.has(fd)) fd--;
    fs.fds.set(fd, node);
    child.nest++;
    this.pipes.push({ fd, node, ...(way === '>' && { feed: { child, body } }) });
    if (way === '<') {
      const buffer = new Buffer();
      child.io.set(1, buffer); child.piped = true;
      await child.isolated(() => child.runScript(body));
      node.data = buffer.text;
    }
    return `/dev/fd/${fd}`;
  }
  private async release(pipes: Shell['pipes']) {
    for (const { fd, node, feed } of pipes) {
      if (feed) { feed.child.io.set(0, new Input(node.data)); await feed.child.isolated(() => feed.child.runScript(feed.body)); }
      this.m.fs.fds.delete(fd);
    }
  }
  // What set -x shows, on standard error (`io`: as it was before the command's own redirections).
  private async trace(text: string, io = this.io) {
    if (!this.options.has('xtrace') || !text) return;
    const { status, line } = this, ps4 = this.get('PS4') ?? '';
    this.options.delete('xtrace');
    let head = /[$`]/.test(ps4) ? await this.text(quotedWord(ps4)) : ps4;
    this.options.add('xtrace');
    this.status = status; this.line = line;
    if (!this.dash) head = head.slice(0, 1).repeat(this.nest) + head;
    (io.get(2) as Output | undefined)?.write(`${head}${text}\n`);
  }
  async capture(body: Script): Promise<string> {
    const child = this.fork(), { turn, frontJob } = this;
    child.nest++;
    const buffer = new Buffer();
    child.io.set(1, buffer);
    this.status = await this.still(turn, await child.isolated(() => child.runScript(body)), frontJob);
    return rejoin(buffer.text).replace(/\n+$/, '');
  }

  // Runs something in a forked shell: an exit there ends only it.
  async isolated(run: () => Promise<number>): Promise<number> {
    let status: number;
    try { status = await run(); } catch (error) {
      if (error instanceof ExitShell) status = error.status;
      else if (error instanceof LoopJump) status = 0;
      else if (error instanceof ReturnFrom) status = error.status;
      else if (error instanceof Fault) { this.stderr(`${this.prefix()}${error.message}\n`); status = this.dash ? 2 : error.status; }
      else {
        if (error instanceof Killed && error.signal !== 9 && error.life?.owner === this && this.traps.has('EXIT')) {
          // A signal without a trap ends the shell, but not before what it does on EXIT.
          error.life.killed = 0;
          await this.isolated(() => Promise.resolve(128 + error.signal));
        }
        throw error;
      }
    }
    await this.release(this.kept.splice(0));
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
          if (p.commands[k].t !== 'simple') child.inherited = [];
          const { turn, frontJob } = this;
          statuses.push(await this.still(turn, await child.isolated(() => child.command(p.commands[k])), frontJob));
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
    await this.heed(status);
    return status;
  }
  // Runs the traps of the signals that came meanwhile.
  private async heed(status: number) {
    const { pending } = this.life;
    if (this.life.owner !== this) return;
    while (pending.length) {
      const trap = this.traps.get(SIGNALS[pending.shift()!]);
      if (!trap) continue;
      this.status = status;
      await this.runScript(parse(trap, this.aliases));
      this.status = status;
    }
  }
  // Its output goes into a pipe, so a command that never ends by itself (yes) must stop by itself.
  piped = false;
  // The commands after it in the pipe: here they run one after another, but ps shows them as running too.
  later: Command[] = [];

  // Every so often, lets the page breathe and Ctrl+C in.
  async breathe() {
    if (++steps % 200 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    const job = this.theJob();
    if (this.root().interrupted && !job?.behind) throw new Killed(2);
    this.alive();
    while (this.halted()) { await this.change(); this.alive(); }
    // Behind: it ends when its process is gone.
    if (job?.behind && !this.m.procs.has(job.process.pid)) throw new Killed(job.killed ?? 15);
  }
  // The job this shell is part of, behind or in front.
  theJob(): Job | null { return this.job ?? this.frontJob ?? this.root().frontJob; }
  // Throws when a signal has ended what this shell runs, or any of the shells and programs that wait for it.
  private alive() {
    for (const life of upFrom(this.life)) {
      const signal = life.killed || life.knock;
      if (!signal) continue;
      // A program may take note of it and go on (ping, nc).
      if (!life.owner) life.killed = 0;
      life.knock = 0;
      throw new Killed(signal, life);
    }
  }
  private halted() { for (const life of upFrom(this.life)) if (life.stopped) return true; return false; }
  // Rounds of a `while true` behind since it last waited: past some number it is taken to be endless.
  private turns = 0;
  // Keeps a CPU busy until a signal comes, as `yes > /dev/null` or an endless loop does, without doing so really.
  async spin(): Promise<void> {
    const { p } = this.life;
    if (p) { p.cpu = 99.2; p.stat = p.stat.replace(/^[SD]/, 'R'); }
    try { await this.pause(Infinity, { heed: this.life.owner === this, busy: true }); } finally { if (p) p.cpu = 0; }
  }
  root(): Shell { return this.base ?? this; }
  base?: Shell;

  async command(c: Command): Promise<number> {
    await this.breathe();
    const before = this.pipes.length;
    try { return await this.perform(c); } finally { if (this.pipes.length > before) await this.release(this.pipes.splice(before)); }
  }
  private async perform(c: Command): Promise<number> {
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
        const child = this.fork(), { turn, frontJob } = this;
        child.inherited = [];
        const status = await this.still(turn, await child.isolated(() => child.runScript(c.body)), frontJob);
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
          if (always && (this.host.instant || this.theJob()?.behind || (this.work && this.m.parts.has('container'))) && ++this.turns > 5000) await this.spin();
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
        }
        return status;
      }
      case 'select': return this.select(c);
      case 'for': {
        if (!/^[A-Za-z_]\w*$/.test(c.name)) throw new Fault(`\`${c.name}': not a valid identifier`);
        this.line = c.line;
        const items = c.words ? await this.fields(c.words) : [...this.args];
        let status = 0;
        for (const item of items) {
          await this.breathe();
          this.line = c.line;
          if (!this.dash) await this.trace(c.src);
          this.set(c.name, item);
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
        }
        return status;
      }
      case 'cfor': {
        let status = 0;
        const step = async (expr: string) => {
          this.line = c.line;
          const text = await this.text(quotedWord(expr.trim()));
          await this.trace(`(( ${text} ))`);
          return this.compute(text);
        };
        if (c.init.trim()) await step(c.init);
        while (!c.cond.trim() || await step(c.cond) !== 0) {
          await this.breathe();
          const jump = await this.body(c.body);
          status = this.status;
          if (jump === 'break') break;
          if (c.step.trim()) await step(c.step);
        }
        return status;
      }
      case 'case': {
        this.line = c.line;
        const subject = await this.text(c.word);
        if (!this.dash) await this.trace(c.src);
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
      case 'cond': this.line = c.line; return await this.cond(c.words) ? 0 : 1;
      case 'arith': {
        this.line = c.line;
        const text = await this.text(quotedWord(c.expr));
        await this.trace(`(( ${text.trim()} ))`);
        return this.compute(text) !== 0 ? 0 : 1;
      }
    }
  }
  private async condition(cond: Script): Promise<boolean> {
    this.guarded++;
    try { return await this.runScript(cond) === 0; } finally { this.guarded--; }
  }
  private async body(body: Script): Promise<'break' | null> {
    this.loops++;
    try { await this.runScript(body); return null; } catch (error) {
      if (!(error instanceof LoopJump)) throw error;
      if (error.depth > 1 && this.loops > 1) throw new LoopJump(error.kind, error.depth - 1);
      this.status = 0;
      return error.kind === 'break' ? 'break' : null;
    } finally { this.loops--; }
  }
  // select: a numbered menu, and the answer to PS3, until break or the end of the input.
  private async select(c: Extract<Command, { t: 'for' | 'select' }>): Promise<number> {
    if (!/^[A-Za-z_]\w*$/.test(c.name)) throw new Fault(`\`${c.name}': not a valid identifier`);
    const items = c.words ? await this.fields(c.words) : [...this.args];
    await this.trace(c.src);
    if (!items.length) return 0;
    for (let menu = true; ;) {
      if (menu) this.stderr(columns(items, this.host.columns));
      const input = this.io.get(0) as Input, ps3 = this.get('PS3') ?? '#? ';
      if (!input.tty) this.stderr(ps3);
      const line = input.tty ? await this.host.ask(ps3) : await input.readLine();
      if (line === null) { this.stderr('\n'); return 1; }
      menu = line === '';
      if (menu) continue;
      this.set('REPLY', line);
      this.set(c.name, /^\s*\d+\s*$/.test(line) ? items[Number(line) - 1] ?? '' : '');
      if (await this.body(c.body) === 'break') return this.status;
    }
  }

  // [[ ... ]]
  private async cond(words: Word[]): Promise<boolean> {
    // `dead`: past an && or || that has settled it, where nothing is looked at any more.
    let i = 0, dead = 0;
    const bare = (word: Word | undefined) => word?.length === 1 && word[0].t === 'lit' && !word[0].q ? word[0].v : null;
    const or = async (): Promise<boolean> => { let v = await and(); while (bare(words[i]) === '||') { i++; if (v) dead++; const r = await and(); if (v) dead--; v = v || r; } return v; };
    const and = async (): Promise<boolean> => { let v = await not(); while (bare(words[i]) === '&&') { i++; if (!v) dead++; const r = await not(); if (!v) dead--; v = v && r; } return v; };
    const not = async (turned = false): Promise<boolean> => {
      const word = bare(words[i]);
      if (word === '!') { i++; return !await not(!turned); }
      if (word === '(') { i++; const v = await or(); i++; return v; }
      const not_ = turned ? '! ' : '';
      if (word && /^-[a-zA-Z]$/.test(word) && words[i + 1] && !['&&', '||', '==', '=', '!='].includes(bare(words[i + 1]) ?? '')) { i += 2; if (dead) return false; const value = await this.text(words[i - 1]); await this.trace(`[[ ${not_}${word} ${value || "''"} ]]`); return this.test([word, value]) === 0; }
      const left = dead ? '' : await this.text(words[i]);
      const op = bare(words[++i]);
      if (dead) { if (op !== null && !['&&', '||', ')'].includes(op)) i += 2; return false; }
      if (op === null || ['&&', '||', ')'].includes(op)) { await this.trace(`[[ ${not_}-n ${left || "''"} ]]`); return left !== ''; }
      const right = words[++i]; i++;
      if (!right) throw new Fault('syntax error in conditional expression', 2);
      if (this.options.has('xtrace')) await this.trace(`[[ ${not_}${left || "''"} ${op} ${(op === '=' || op === '==' || op === '!=' ? await this.pattern(right, true) : await this.text(right)) || "''"} ]]`);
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
    const bad = (message: string, dash = message) => { this.stderr(`${this.prefix()}${name}: ${this.dash ? dash : message}\n`); return 2; };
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
        case '-v': return this.dash ? null : this.get(v) !== undefined;
        case '-o': return this.options.has(v);
      }
      return null;
    };
    const evaluate = (a: string[]): number => {
      if (a.length === 0) return 1;
      if (a.length === 1) return a[0] !== '' ? 0 : 1;
      if (a[0] === '!' && a.length !== 3) { const r = evaluate(a.slice(1)); return r > 1 ? r : 1 - r; }
      if (a.length === 2) { const r = unary(a[0], a[1]); return r === null ? bad(`${a[0]}: unary operator expected`, /^(-(eq|ne|lt|le|gt|ge|nt|ot|ef|a|o)|!?=|[<>])$/.test(a[1]) && !/^(-|!?=)/.test(a[0]) ? `${a[1]}: argument expected` : `${a[0]}: unexpected operator`) : r ? 0 : 1; }
      if (a.length === 3) {
        const [x, op, y] = a;
        if (op === '=' || (op === '==' && !this.dash)) return x === y ? 0 : 1;
        if (op === '!=') return x !== y ? 0 : 1;
        if (op === '<') return x < y ? 0 : 1;
        if (op === '>') return x > y ? 0 : 1;
        if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) {
          for (const v of [x, y]) if (!/^\s*[-+]?\d+\s*$/.test(v)) return bad(`${v}: integer expression expected`, `Illegal number: ${v}`);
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
        return bad(`${op}: binary operator expected`, `${/^(=|!=)$/.test(x) ? x : /^-/.test(op) ? op : x}: unexpected operator`);
      }
      const or = a.indexOf('-o', 1);
      if (or > 0) { const l = evaluate(a.slice(0, or)), r = evaluate(a.slice(or + 1)); return l > 1 || r > 1 ? 2 : l === 0 || r === 0 ? 0 : 1; }
      const and = a.indexOf('-a', 1);
      if (and > 0) { const l = evaluate(a.slice(0, and)), r = evaluate(a.slice(and + 1)); return l > 1 || r > 1 ? 2 : l === 0 && r === 0 ? 0 : 1; }
      return bad('too many arguments', `${/^(-|!?=$)/.test(a[1]) ? a[2] : a[0]}: unexpected operator`);
    };
    return evaluate(args);
  }

  // Applies redirections to this.io. Returns a status when one fails.
  async redirect(redirects: Redirect[]): Promise<number | null> {
    const wrong = this.dash ? 2 : 1;
    for (const r of redirects) {
      if (r.op === '<<') { this.io.set(r.fd, new Input(await this.text(r.target))); continue; }
      if (r.op === '<<<') { this.io.set(r.fd, new Input(`${await this.text(r.target)}\n`)); continue; }
      const names = await this.expand(r.target);
      if (names.length !== 1) { this.stderr(`${this.prefix()}${r.target.map(seg => seg.t === 'lit' ? seg.v : seg.t === 'var' ? `$${seg.name}` : '').join('')}: ambiguous redirect\n`); return wrong; }
      const name = names[0];
      // The shell's own files.
      const own = /^\/dev\/(?:fd\/(\d+)|std(in|out|err))$/.exec(name), held = own && !this.m.fs.fds.has(Number(own[1])) ? this.io.get(own[1] ? Number(own[1]) : ['in', 'out', 'err'].indexOf(own[2])) : undefined;
      if (held && /^(<|>|>>|>\||&>|&>>)$/.test(r.op)) { this.io.set(r.op[0] === '&' ? 1 : r.fd, held); if (r.op[0] === '&') this.io.set(2, held); continue; }
      if (r.op === '>&' || r.op === '<&') {
        if (name === '-') { this.io.delete(r.fd); continue; }
        if (/^\d+$/.test(name)) {
          const from = this.io.get(Number(name));
          if (!from) { this.stderr(`${this.prefix()}${name}: Bad file descriptor\n`); return wrong; }
          this.io.set(r.fd, from);
          continue;
        }
      }
      try {
        if (r.op === '<') {
          const node = this.m.fs.resolve(name, this.cred, this.cwd).node;
          if (node.type === 'd') throw new FsError('EISDIR');
          this.io.set(r.fd, node.type === 'c' ? this.device(node, name) as Fd : Object.assign(new Input(this.m.fs.read(name, this.cred, this.cwd)), { file: node.type !== 'p', path: this.m.fs.resolve(name, this.cred, this.cwd).path }));
          continue;
        }
        if (r.op === '>' && this.options.has('noclobber') && this.m.fs.has(name, this.cred, this.cwd)?.type === 'f') { this.stderr(`${this.prefix()}${name}: cannot overwrite existing file\n`); return wrong; }
        const append = r.op === '>>' || r.op === '&>>';
        const out = this.open(name, append);
        this.io.set(r.op.startsWith('&') || (r.op === '>&') ? 1 : r.fd, out);
        if (r.op.startsWith('&') || r.op === '>&') this.io.set(2, out);
      } catch (error) {
        if (!(error instanceof FsError)) throw error;
        this.stderr(`${this.prefix()}${this.options.has('dash') ? `cannot ${r.op.includes('<') ? 'open' : 'create'} ${name}: ${error.code !== 'ENOENT' ? error.message : r.op.includes('<') ? 'No such file' : 'Directory nonexistent'}` : `${quoted(name).startsWith('$') ? quoted(name) : name}: ${error.message}`}\n`);
        return wrong;
      }
    }
    return null;
  }
  open(name: string, append: boolean): Output {
    const node = this.m.fs.write(name, '', this.cred, this.cwd, { append, mode: 0o666 & ~this.umask });
    if (node.type === 'c') return this.device(node, name) as Output;
    return { tty: false, ino: node.ino, path: this.m.fs.resolve(name, this.cred, this.cwd).path, write: text => { if (text) this.m.fs.append(node, text); } };
  }
  // The directory and files its commands hold.
  holding(): Held {
    return { cwd: this.cwd, files: [...this.io].flatMap(([fd, at]) => { const { path } = at as { path?: string }; return path === undefined ? [] : [{ fd, path, write: 'write' in at }]; }) };
  }
  // How many bytes (c) or lines (n) a `head` further along the pipe will take: 0 when there is none.
  wanted(what: 'c' | 'n'): number {
    let most = 0;
    for (const c of this.later) {
      const words = c.t === 'simple' ? c.words.map(word => word.map(seg => seg.t === 'lit' ? seg.v : '').join('')) : [], line = words.join(' ');
      const size = words[0] === 'head' ? (what === 'c' ? /\s(?:-c|--bytes=)\s*(\d+)([kKM]?)/ : /\s(?:-n|--lines=|-)\s*(\d+)([kKM]?)/).exec(line) : null;
      if (size) most = Math.max(most, Number(size[1]) * ({ k: 1024, K: 1024, M: 1024 ** 2 }[size[2]] ?? 1));
    }
    return Math.min(most, LARGE);
  }
  device(node: Inode, name: string): Fd {
    const kind = `${node.rdev?.[0]}:${node.rdev?.[1]}`;
    if (kind === '5:0' || name.startsWith('/dev/pts') || name.startsWith('/dev/tty')) { const input = this.keyboard() as Input & Output; input.write = text => this.host.write(text); return input; }
    const input = new Input() as Input & Output;
    if (kind === '1:5') input.endless = n => '\u0000'.repeat(n); else if (kind === '1:8' || kind === '1:9') input.endless = n => randomText(() => this.m.world.random(), n);
    // More than is asked for, as something between may drop bytes (tr -dc a-z).
    input.want = Math.min(LARGE, Math.max(input.want, this.wanted('c') * (kind === '1:5' ? 1 : 8)));
    input.nul = kind === '1:3';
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
        for (const assign of c.assigns) { await this.assign(assign, saved); this.checkLocale(assign.name); }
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
      if (keep && this.interactive && c.redirects.some(r => r.target.some(seg => seg.t === 'cmd' && seg.proc === '>'))) { this.stderr('exec に >(コマンド) をつなぐことは、練習用の環境ではスクリプトの中だけでできます\n'); return 2; }
      for (const assign of c.assigns) {
        shadowed.push([assign.name, this.vars.get(assign.name)]);
        await this.assign(assign, saved);
        this.vars.set(assign.name, { ...this.vars.get(assign.name)!, exported: true });
      }
      await this.trace(this.dash ? words.join(' ') : words.map(plainly).join(' '), saved);
      const failed = await this.redirect(c.redirects);
      if (keep) this.kept.push(...this.pipes.splice(0));
      if (failed !== null) return failed;
      const status = await this.invoke(words);
      if (!this.dash && (name === 'export' || name === 'readonly')) for (const word of words.slice(1)) if (assignment.test(word)) await this.trace(traced(word), saved);
      return status;
    } finally {
      if (!keep) this.io = saved;
      for (const [key, old] of shadowed.reverse()) { if (old) this.vars.set(key, old); else this.vars.delete(key); if (key === 'PATH') this.hashed.clear(); }
    }
  }
  private async assign({ name, value, append, list, src }: Simple['assigns'][number], io: Io) {
    if (list) { const items = await this.fields(list); await this.trace(`${name}${append ? '+' : ''}=${src}`, io); this.vars.set(name, { ...this.vars.get(name), unset: undefined, value: '', list: append ? [...this.list(name) ?? [], ...items] : items }); return; }
    // A ~ after = or : is a home directory here too.
    const tilded = value.map((seg, at) => seg.t === 'lit' && !seg.q ? { ...seg, v: seg.v.replace(at === 0 ? /(^|:)~(?=\/|:|$)/g : /(:)~(?=\/|:|$)/g, `$1${this.get('HOME') ?? '~'}`) } : seg);
    const text = await this.text(tilded);
    await this.trace(`${name}${append ? '+' : ''}=${this.dash ? text : text && plainly(text)}`, io);
    this.set(name, append ? (this.vars.get(name)?.integer ? `${this.get(name) || 0}+${text}` : (this.get(name) ?? '') + text) : text);
  }

  // Runs a command by its words: a function, a builtin, or a program found through PATH.
  async invoke(words: string[], { functions = true, builtin = true, comm }: { functions?: boolean; builtin?: boolean; comm?: string } = {}): Promise<number> {
    const [name, ...args] = words;
    const fn = functions ? this.functions.get(name) : undefined;
    if (fn) return this.call(fn.body, name, args);
    if (builtin && hasBuiltin(this, name)) return this.run(BUILTINS.get(name)!, name, args, name);
    // Where it was found the last time (`hash`), even when it is gone from there.
    const known = name.includes('/') || this.dash ? undefined : this.hashed.get(name);
    if (known) {
      known.hits++;
      const node = this.m.fs.has(known.path, this.cred, this.cwd);
      if (!node) { this.stderr(`${this.prefix()}${known.path}: No such file or directory\n`); return 127; }
      return this.exec(node, known.path, words);
    }
    const found = this.find(name);
    if (typeof found !== 'string' && !name.includes('/')) this.hashed.set(name, { path: found.path, hits: 1 });
    if (typeof found === 'string') { const text = found.includes('\r') ? found.replace(/^[^:]*/, part => part.includes('\r') ? quoted(part) : part) : found; this.stderr(`${this.prefix()}${this.dash ? text.replace(/(command not found|No such file or directory|cannot execute: required file not found)$/, 'not found').replace(/Is a directory$/, 'Permission denied') : text}\n`); return found.endsWith('not found') || found.endsWith('No such file or directory') ? 127 : 126; }
    return this.exec(found.node, found.path, words, comm);
  }
  // The program a name stands for, or what bash says when there is none. `run`: it is to be run, so what its #! names must be there.
  find(name: string, run = true): { node: Inode; path: string } | string {
    const usable = (node: Inode, path: string) => {
      const program = run && !node.bin && node.type === 'f' ? /^#![ \t]*([^ \t\n]+)/.exec(node.data)?.[1] : undefined;
      return program !== undefined && !this.m.fs.has(program, this.cred, this.cwd) ? `${path}: cannot execute: required file not found` : { node, path };
    };
    if (name.includes('/')) {
      try {
        const node = this.m.fs.resolve(name, this.cred, this.cwd).node;
        if (node.type === 'd') return `${name}: Is a directory`;
        return this.m.fs.can(node, 1, this.cred) && !this.m.fs.noExec.has(this.m.fs.rootOf(this.path(name))) ? usable(node, name) : `${name}: Permission denied`;
      } catch (error) { return `${name}: ${(error as Error).message}`; }
    }
    if (name === '') return ': command not found';
    let denied = '';
    for (const dir of (this.get('PATH') ?? '').split(':')) {
      const path = joinPath(dir || '.', name);
      const node = this.m.fs.has(path, this.cred, this.cwd);
      if (node?.type !== 'f') continue;
      if (this.m.fs.can(node, 1, this.cred)) return usable(node, path);
      denied ||= path;
    }
    return denied ? `${denied}: Permission denied` : this.get('PATH') ? `${name}: command not found` : `${name}: No such file or directory`;
  }
  async call(body: Command, name: string, args: string[]): Promise<number> {
    if (this.scopes.length > 500) throw new Fault(`${name}: maximum function nesting level exceeded`);
    const saved = this.args, { loops, line } = this;
    this.args = args; this.loops = 0;
    this.calls.push(name);
    this.scopes.push(new Map());
    try { return await this.command(body); } catch (error) { if (error instanceof ReturnFrom) return error.status; throw error; } finally {
      this.args = saved; this.loops = loops; this.line = line;
      this.calls.pop();
      for (const [key, old] of this.scopes.pop()!) if (old) this.vars.set(key, old); else this.vars.delete(key);
    }
  }
  // Whose processes a shell's are when a set-user-ID one (bash -p) lent it another's rights.
  real?: number;
  // Runs a program's file: one of ./commands, or a script (its first line says what runs it).
  async exec(node: Inode, path: string, words: string[], comm?: string): Promise<number> {
    for (const fn of BEFORE_RUN) fn(this.m);
    if (node.bin) {
      // Through /etc/alternatives a program goes by the name it was called by (view for vim.basic).
      const called = basename(words[0]), name = called !== node.bin && PROGRAMS.has(called) && this.m.fs.has(`/etc/alternatives/${called}`) === node ? called : node.bin;
      const fn = PROGRAMS.get(name);
      if (!fn) { this.stderr(`${words[0]}: このコマンドは練習用の環境では動きません。\n`); return 126; }
      return this.process_(words.join(' '), comm ?? basename(words[0]).slice(0, 15), 'R', async p => {
        this.running = p;
        // Ctrl+Z may leave it standing while the learner's shell goes on, so there it runs with a double of the shell.
        const sh = this.interactive ? this.seat() : this, { cred, real } = sh;
        p.look ??= () => sh.holding();
        // set-user-ID programs run as the file's owner. A shell gives that up at once, unless it is told -p.
        const shell = /^(ba|da|)sh$/.test(node.bin!);
        if ((node.mode & 0o4000) && node.uid !== cred.uid && (!shell || /^-[a-zA-Z]*p/.test(words[1] ?? ''))) { sh.cred = { ...cred, uid: node.uid }; if (shell) sh.real ??= cred.uid; }
        try { return await sh.run(fn, words[0], words.slice(1), name); } finally {
          if ((node.mode & 0o4000) && sh.cred.uid === node.uid) sh.cred = cred;
          sh.real = real;
        }
      });
    }
    const text = this.m.fs.text(node);
    if (/^\u007fELF|\u0000/.test(text)) { this.stderr(`${this.prefix()}${path}: cannot execute binary file: Exec format error\n`); return 126; }
    const shebang = /^#![ \t]*([^ \t\n]+)[ \t]*([^\n]*)/.exec(text);
    if (!shebang && !this.m.fs.can(node, 4, this.cred)) { this.stderr(`${this.prefix()}${path}: Permission denied\n`); return 126; }
    if (shebang) {
      let [, program, option] = shebang;
      const interpreter = this.m.fs.has(program, this.cred);
      if (!interpreter) { this.stderr(`${this.prefix()}${path}: cannot execute: required file not found\n`); return 127; }
      let rest = option.replace(/[ \t]+$/, '') ? [option.replace(/[ \t]+$/, '')] : [];
      if (interpreter.bin === 'env' && rest[0]) {
        const split = /^-S\s*(.*)$/.exec(rest[0]), wanted = split ? split[1].split(/\s+/) : rest;
        if (!wanted[0].includes('=') && typeof this.find(wanted[0], false) === 'string') { this.stderr(`${program}: ‘${wanted[0].replace(/\r/g, '\\r')}’: No such file or directory\n${/\s/.test(wanted[0]) ? `${program}: use -[v]S to pass options in shebang lines\n` : ''}`); return 127; }
        [program, ...rest] = wanted;
      }
      return this.invoke([program, ...rest, path, ...words.slice(1)], { functions: false, builtin: false, comm: interpreter.bin === 'env' ? undefined : basename(path).slice(0, 15) });
    }
    return this.runFile(text, path, words.slice(1), this.dash ? ['dash'] : []);
  }
  // A script in a shell of its own.
  async runFile(text: string, name: string, args: string[], options: string[] = [], { by = '/bin/bash', before, as }: { by?: string; before?: (child: Shell) => Promise<void>; as?: Process } = {}): Promise<number> {
    const child = this.child();
    child.name = name; child.args = args;
    for (const option of options) child.options.add(option);
    const run = (p: Process) => { child.pid = p.pid; child.adopt(p); return child.isolated(async () => { await before?.(child); child.script = name; return child.runText(text); }); };
    // `as`: bash itself runs already, as this process.
    return as ? run(as) : this.process_(`${by} ${[name, ...args].join(' ')}`, basename(name).slice(0, 15), 'S', run);
  }
  // This shell is the process `p` from now on: its signals are the shell's.
  adopt(p: Process, parent: Life | null = this.life.owner === this ? null : this.life) {
    this.process = p; p.look = () => this.holding();
    if (this.life.p !== p) this.life = new Life(p, parent, this.theJob(), this);
    this.life.owner = this;
  }
  // Runs something as a process of its own, or as `only`, from its start to its end.
  private async process_(args: string, comm: string, stat: 'R' | 'S', run: (p: Process) => Promise<number>): Promise<number> {
    const { m, only: own, life: outer, running, turn } = this, job = this.theJob(), front = this.frontJob;
    if (own) Object.assign(own, { args, comm });
    // With job control each job is a group of processes; in a script all are of the script's.
    const p = own ?? m.spawn({ args, comm, ppid: outer.p?.pid ?? this.pid, ...(outer.p && !outer.owner?.interactive && { pgid: outer.p.pgid }), uid: this.real ?? this.cred.uid, tty: this.tty, stat: job?.behind ? stat : `${stat}+`, cpu: 0 });
    const life = own && outer.p === own ? outer : new Life(p, outer, job, this);
    if (life === outer) { life.owner = null; life.inherit(this); }
    this.life = life;
    let status = 0, gone = false;
    try { status = await run(p); } catch (error) {
      gone = error instanceof Killed && error.life === life;
      if (!(error instanceof Killed) || error.life !== life || own) throw error;
      status = 128 + error.signal;
      if (this.turn !== turn) { front!.killed = error.signal; } else { this.life = outer; this.alive(); this.fell(p, error.signal); }
    } finally {
      if (!own) {
        life.end();
        // A sleep goes on when only the shell that waited for it was ended.
        const left = [...upFrom(outer)].find(at => at.killed);
        if (left?.owner && !gone && Number.isFinite(life.until) && life.until > m.world.now()) { p.ppid = 1; m.world.at(life.until, () => m.procs.delete(p.pid)); } else m.procs.delete(p.pid);
        for (const q of m.procs.values()) if (q.ppid === p.pid && q.tty !== '?') q.ppid = 1;
      }
      if (this.turn === turn) { this.life = outer; this.running = running; }
    }
    await this.still(turn, status, front);
    await this.meanwhile();
    return status;
  }
  // What a shell says of a program that a signal ended.
  private fell(p: Process, signal: number) {
    const above = [...upFrom(this.life)].find(life => life.owner), shell = above?.owner;
    if (shell?.interactive && signal === 2) throw new Killed(2);
    const job = this.theJob();
    if (shell?.interactive && job?.behind) { job.killed = signal; return; }
    if (!this.life.owner) {
      // sudo ends itself in the same way; others keep it to themselves.
      if (this.life.p?.comm === 'sudo') { this.life.killed = signal; this.alive(); }
      return;
    }
    if (!shell || signal === 2 || signal === 13) return;
    if (shell.interactive) this.host.write(`${signalText(signal)}\n`);
    else if (signal === 15 || (shell.dash && this.m.parts.has('container'))) this.stderr(`${signalText(signal)}\n`);
    else this.stderr(`${shell.prefix()}${String(p.pid).padStart(5)} ${signalText(signal).padEnd(23)} ${p.args}\n`);
  }
  // The same shell in all but where it stands: what it runs, as whom, with which files.
  private seat(): Shell { return Object.assign(Object.create(Shell.prototype) as Shell, this, { base: this.root() }); }
  // Put aside with Ctrl+Z, the shell has gone on without waiting for this: it only tells its job's end, and goes no further.
  private turn = 0;
  private async still(turn: number, status: number, job: Job | null): Promise<number> {
    if (this.turn === turn) return status;
    job?.ended?.(status);
    return new Promise(() => {});
  }
  // A new shell process: only what is exported goes on.
  child(): Shell {
    const child = this.fork();
    child.vars = new Map([...this.vars].filter(([, v]) => v.exported && !v.unset).map(([name, v]) => [name, { value: v.list ? v.list[0] ?? '' : v.value, exported: true }]));
    child.copied = child.talks = false; child.sourcing = 0; child.scopes = []; child.calls = []; child.loops = 0; child.nest = 0; child.typed = 0; child.history = []; child.historyBase = child.historySaved = 0; child.hashed = new Map(); child.shopt = new Set(); child.fromStdin = false; child.commandText = false;
    child.functions = new Map([...this.functions].filter(([, fn]) => fn.exported)); child.aliases = new Map(); child.options = new Set(); child.inherited = [];
    child.vars.set('IFS', { value: ' \t\n' }); child.vars.set('PS2', { value: '> ' }); if (!child.vars.has('PS4')) child.vars.set('PS4', { value: '+ ' });
    if (!child.vars.has('PATH')) child.vars.set('PATH', { value: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' });
    child.vars.set('PWD', { value: child.cwd, exported: true });
    child.set('SHLVL', String(Number(this.vars.get('SHLVL')?.value ?? 0) + 1), true);
    child.pid = this.m.nextPid++; child.ppid = this.pid; child.status = 0; child.guarded = 0; child.script = ''; child.name = 'bash'; child.login = false; child.depth = this.depth + 1;
    if (child.depth > 40) throw new Fault('fork: retry: Resource temporarily unavailable', 254);
    return child;
  }
  // Runs program text command by command, so that a syntax error further down only shows when it is reached, as in bash.
  // `by`: the command whose argument it is (eval).
  async runText(text: string, by = ''): Promise<number> {
    let script: Script;
    const { dash } = this, name = this.script || this.name, warnings: string[] = [];
    const reading = { dash, file: true, warn: (line: number, message: string) => { if (!dash) warnings.push(`${name}: line ${line}: ${message}\n`); } };
    try { script = parse(text, this.shopt.has('expand_aliases') && this.interactive ? this.aliases : undefined, reading); } catch (error) {
      if (!(error instanceof SyntaxFault)) throw error;
      const lines = text.split('\n');
      // What stands before the fault still runs.
      for (let n = error.line - 1; n > 0; n--) {
        try { const good = parse(lines.slice(0, n).join('\n'), undefined, { dash }); if (!this.options.has('noexec')) await this.runScript(good); break; } catch (inner) { if (!(inner instanceof SyntaxFault)) throw inner; }
      }
      if (dash) { this.stderr(`${name}: ${error.line}: ${by && `${by}: `}${error.message}\n`); throw new ExitShell(2); }
      const where = this.interactive && by ? this.prefix() : `${(this.interactive || this.talks) && this.sourcing ? `${this.name}: ` : ''}${name}: ${by ? `${by}: ` : this.commandText && !this.script ? '-c: ' : ''}line ${error.line}: `;
      for (const line of error.message.split('\n')) this.stderr(`${where}${line}\n`);
      if (/syntax error near/.test(error.message) && !(this.interactive && by)) this.stderr(`${where}\`${lines[error.line - 1] ?? ''}'\n`);
      return this.status = 2;
    }
    if (warnings.length) this.stderr(warnings.join(''));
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
      sh: this, m: this.m, name, io, called: shown,
      in: (io.get(0) as Input | undefined) ?? new Input(),
      out: text => { if (text) { const to = stream(1); to?.write(to.tty ? readable(text) : text); } },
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

  // Waits, as sleep does: until the clock gets there. Throws when a signal ends what waits.
  async wait(seconds: number): Promise<void> { await this.pause(seconds * 1000); }
  // Waits until something ends, or a signal comes for a trap (false then).
  async until(end: Promise<unknown>): Promise<boolean> { return this.pause(Infinity, { heed: true, end }); }
  // `heed`: a signal that a trap is to answer cuts the wait short (false), as with bash's `wait`; otherwise the trap waits.
  private async pause(ms: number, { heed = false, busy = false, end }: { heed?: boolean; busy?: boolean; end?: Promise<unknown> } = {}): Promise<boolean> {
    const { world } = this.m, { life } = this;
    let left = ms, ended = false, first = true;
    this.turns = 0;
    if (!busy && life.p && !life.owner) life.p.stat = life.p.stat.replace(/^R/, 'S');
    void end?.then(() => { ended = true; life.wake(); });
    for (;; first = false) {
      this.alive();
      const job = this.theJob();
      if (this.root().interrupted && !job?.behind) throw new Killed(2);
      if (this.halted()) { await this.change(); continue; }
      if (ended) return true;
      if (heed && life.pending.length) return false;
      if (left < 1e-3 && !first) return true;
      const began = world.now();
      life.until = began + left;
      if (this.host.instant && !job?.behind) await this.leap(left, end !== undefined, first); else await this.change(left);
      left -= world.now() - began;
    }
  }
  // Until a signal comes for one of the lives this shell is in, or so much time has passed.
  private change(ms = Infinity): Promise<void> {
    const { world } = this.m, { work } = this, lives = [...upFrom(this.life)];
    return new Promise(resolve => {
      const done = () => {
        if (timer) world.cancel(timer);
        for (const life of lives) { life.wakes.delete(done); life.waits--; }
        if (work) work.waits--;
        resolve();
      };
      const timer = Number.isFinite(ms) ? world.at(world.now() + ms, done) : null;
      if (timer) timer.rouses = true;
      for (const life of lives) { life.wakes.add(done); life.waits++; }
      if (work) work.waits++;
    });
  }
  // Lets what runs behind go on until all of it waits, or for a good while.
  async calm() {
    const { going } = this.m.world;
    for (let i = 0; i < 300 && [...going].some(job => job.state === 'Running' && [...job.lives ?? []].some(life => life.waits === 0)); i++) await new Promise(resolve => setTimeout(resolve, 0));
  }
  // The same in front where time takes no time (tests): the clock jumps, by way of what others wake for and of the keys pressed.
  private leaps = 0;
  private async leap(left: number, ending: boolean, first: boolean) {
    const { world } = this.m;
    if (first) this.leaps = 0;
    // What runs behind goes on for a while first.
    if (ending && first) await new Promise(resolve => setTimeout(resolve, 0));
    await this.calm();
    const key = this.host.press?.(left);
    if (key) { await world.advance(key.after); (this.theJob()?.table ?? this.root()).key(key.signal); return; }
    const next = Math.min(...world.timers.filter(timer => timer.rouses || ending).map(timer => timer.at)) - world.now();
    // Nothing would ever end it but Ctrl+C.
    if (left === Infinity && (next === Infinity || ++this.leaps > (ending ? 100_000 : 200))) throw new Killed(2);
    await world.advance(++this.leaps > 1000 && left < Infinity ? left : Math.min(left, Math.max(0, next)));
  }
  // The background work this shell is part of, when a service or a timed job runs it (./commands/systemd.ts).
  work: Work | null = null;
  noHup = false;
  job: Job | null = null;
  frontJob: Job | null = null;

  addJob(job: Job) {
    job.id = Math.max(0, ...this.jobs.map(other => other.id)) + 1;
    job.behind = true; job.table = this;
    this.jobs.push(job);
    if (job.state === 'Stopped') this.setCurrent(job); else this.resetCurrent();
    void job.done.then(status => { job.state = 'Done'; job.status = status; this.m.procs.delete(job.process.pid); });
  }
  dropJob(job: Job) {
    this.jobs = this.jobs.filter(other => other !== job);
    if (job === this.current || job === this.previous) this.resetCurrent();
  }
  // The jobs that %+ and %- mean, chosen as bash does: one that was stopped last comes before those that run.
  current: Job | null = null;
  previous: Job | null = null;
  // A pipe's or $(...)'s own shell still tells of the jobs of the shell it came from.
  inherited: Job[] = [];
  private last(state: Job['state'], before = Infinity) { return this.jobs.findLast(job => job.state === state && job.id < before) ?? null; }
  setCurrent(job: Job) {
    if (this.current !== job) { this.previous = this.current; this.current = job; }
    const { previous } = this, held = previous && previous !== job && this.jobs.includes(previous) && previous.state === 'Stopped';
    if (held) return;
    this.previous = (job.state === 'Stopped' ? this.last('Stopped', job.id) ?? this.last('Running') : this.last('Running', job.state === 'Running' ? job.id : Infinity)) ?? job;
  }
  resetCurrent() {
    const stopped = (job: Job | null) => job && this.jobs.includes(job) && job.state === 'Stopped' ? job : null;
    const next = stopped(this.current) ?? stopped(this.previous) ?? this.last('Stopped') ?? this.last('Running');
    if (next) this.setCurrent(next); else this.current = this.previous = null;
  }
  // A copy's jobs (../lab.ts) have nothing running behind them: only the process tells their state.
  look() {
    for (const job of this.jobs) {
      if (!job.copied) continue;
      const p = this.m.procs.get(job.process.pid);
      if (!p && job.state !== 'Done') { job.state = 'Done'; job.killed = 15; }
      if (p) job.state = p.stat[0] === 'T' ? 'Stopped' : 'Running';
    }
  }
  // kill %1, bg and fg: to all of a job's processes, the last to start first.
  signalJob(job: Job, signal: number) {
    if (job.copied || !job.lives?.size || !this.interactive) { this.m.kill(job.process.pid, signal); return; }
    const running = [...job.lives].reverse();
    for (const life of running) life.receive(signal);
    if ([1, 15].includes(signal) && job.state === 'Stopped') for (const life of running) life.receive(18);
  }
  // command & : starts it and goes on. It really runs on, whenever the clock moves.
  private async background(item: AndOr): Promise<number> {
    const child = this.fork(), [c] = item.first.commands;
    child.base = child;
    const head = c.t === 'simple' ? c.words[0]?.map(seg => seg.t === 'lit' ? seg.v : '$').join('') : undefined;
    const single = !item.rest.length && item.first.commands.length === 1 && head !== undefined && !BUILTINS.has(head) && !this.functions.has(head);
    // Anything more than one program is run by a copy of the shell.
    const process = this.m.spawn({ ...single ? { args: item.src } : { args: this.process?.args ?? 'bash', comm: 'bash', rss: 3400, vsz: 8700 }, ...(!this.interactive && this.life.p && { pgid: this.life.p.pgid }), ppid: this.life.p?.pid ?? this.pid, uid: this.cred.uid, tty: this.tty, stat: 'S' });
    child.inherited = []; child.pid = this.pid;
    if (!item.first.commands[0] || (this.io.get(0) as Input).tty) child.io.set(0, Object.assign(new Input(), { idle: true }));
    let finish: (status: number) => void = () => {};
    const done = new Promise<number>(resolve => { finish = resolve; });
    const job: Job = { id: 0, src: item.src.replace(/^\(\s*([^()\n]*?)\s*\)$/, '( $1 )'), process, state: 'Running', status: 0, done, behind: true };
    this.addJob(job);
    child.job = job;
    child.life = new Life(null, null, null); child.adopt(process, null);
    this.m.world.going.add(job); void done.then(() => this.m.world.going.delete(job));
    // A script's jobs do not hear the Ctrl+C meant for it.
    if (!this.interactive) for (const signal of [2, 3]) child.life.ignores.add(signal);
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
    const mark = job === this.current ? '+' : job === this.previous ? '-' : ' ';
    const state = job.state === 'Done' ? job.killed ? signalText(job.killed) : job.status ? `Exit ${job.status}` : 'Done' : job.state;
    return `[${job.id}]${mark} ${long ? `${String(job.process.pid).padStart(5)} ` : ' '}${state.padEnd(23)} ${job.src}${job.state === 'Running' ? ' &' : ''}\n`;
  }
  reportJobs() {
    this.look();
    for (const job of [...this.jobs]) {
      if (job.state === 'Stopped' && !job.told) { job.told = true; this.host.write(`\n${this.jobLine(job)}`); continue; }
      if (job.state !== 'Done') continue;
      this.host.write(this.jobLine(job));
      this.dropJob(job);
    }
  }

  // Ctrl+C, Ctrl+Z at the terminal.
  key(signal: 2 | 20 | 3) {
    if (this.inner) { this.inner.key(signal); return; }
    if (this.relay) { this.relay(signal); return; }
    const front = this.frontJob;
    if (!front) return;
    this.host.write({ 2: '^C', 3: '^\\', 20: '^Z' }[signal]); this.echoed = true;
    const lives = [...front.lives ?? []].reverse();
    for (const life of lives) life.receive(signal);
    if (!lives.length && signal !== 20) { this.interrupted = true; this.life.wake(); }
  }
  // The key that ended a command shows as ^C; where none was pressed (time jumps), as if it had been.
  private echoed = false;
  get caret() { return this.root().echoed ? '' : '^C'; }

  prompt(name = 'PS1'): string {
    const ps = this.get(name) ?? '';
    const home = this.get('HOME') ?? '';
    const cwd = home.length > 1 && (this.cwd === home || this.cwd.startsWith(`${home}/`)) ? `~${this.cwd.slice(home.length)}` : this.cwd;
    const t = new Date(this.m.now() + 9 * 3600_000).toISOString();
    return ps.replace(/\\\[|\\\]/g, '').replace(/\\([uhHwWd$tTAnsv!#\\]|\d{3})/g, (_, c: string) => {
      switch (c) {
        case 'u': return this.m.user(this.cred.uid)?.name ?? 'I have no name!'; case 'h': return this.m.hostname.split('.')[0]; case 'H': return this.m.hostname;
        case 'w': return cwd; case 'W': return cwd === '~' || cwd === '/' ? cwd : cwd.split('/').pop()!;
        case '$': return this.cred.uid === 0 ? '#' : '$'; case 't': return t.slice(11, 19); case 'A': return t.slice(11, 16); case 'T': return t.slice(11, 19);
        case 'd': return new Date(this.m.now()).toDateString().slice(0, 10); case 'n': return '\n'; case 's': return this.name.replace(/^-|.*\//g, ''); case 'v': return this.m.distro === 'ubuntu' ? '5.2' : '5.1';
        case '!': return String(this.historyBase + this.history.length + 1); case '#': return String(this.history.length + 1); case '\\': return '\\';
      }
      return String.fromCharCode(parseInt(c, 8));
    });
  }

  // Reads and runs command lines until exit or Ctrl+D.
  // `outer`: the shell this one was started from, whose keys now go here.
  async interact(outer?: Shell): Promise<number> {
    const above = outer?.root();
    if (!above) return this.converse();
    above.inner = this;
    try { return await this.converse(); } finally { if (above.inner === this) above.inner = null; }
  }
  private async converse(): Promise<number> {
    this.interactive = true;
    for (;;) {
      this.reportJobs();
      let text: string | null;
      try { text = await this.host.ask(this.prompt(), { command: this }); } catch (error) { if (error instanceof Killed) { this.status = 130; continue; } throw error; }
      if (text === null && !this.dash && this.jobs.some(job => job.state === 'Stopped') && !this.warned) { this.warned = true; this.host.write(`${this.login ? 'logout' : 'exit'}\nThere are stopped jobs.\n`); continue; }
      if (text === null) { this.host.write(this.dash ? '\n' : this.login ? 'logout\n' : 'exit\n'); await this.goodbye(); return this.status; }
      const status = await this.enter(text);
      if (status !== null) return status;
    }
  }
  // A login shell that ends reads ~/.bash_logout.
  async goodbye() {
    const path = `${this.get('HOME') ?? ''}/.bash_logout`, { status } = this;
    if (this.login && !this.copied && !this.dash && this.m.fs.has(path, this.cred)?.type === 'f') { this.login = false; await this.invoke(['source', path]); this.status = status; }
  }
  // One typed command (with its further lines, when it needs them). Returns a status when the shell ends.
  async enter(typed: string): Promise<number | null> {
    this.interrupted = false;
    let script: Script, text = '', open = '';
    const lines = typed.split('\n'), reading = { dash: this.dash, ...(this.dash && { line: this.typed + 1 }) };
    for (let first = true; ; first = false) {
      const line = lines.shift()!;
      this.typed++;
      // In a here-document a ! is only a !.
      const expanded = this.dash || open === 'here' ? line : this.recall(line, open);
      if (expanded === null) return null;
      text = first ? expanded : `${text}\n${expanded}`;
      try { script = parse(text, this.aliases, reading); if (!lines.length) break; } catch (error) {
        if (!(error instanceof SyntaxFault)) throw error;
        open = !error.incomplete ? '' : error.message.startsWith('here-document') ? 'here' : /matching `(['"])'/.exec(error.message)?.[1] ?? '';
        if (lines.length) continue;
        if (error.incomplete) {
          let more: string | null;
          try { more = await this.host.ask(this.prompt('PS2'), { command: this }); } catch (inner) { if (inner instanceof Killed) { this.status = 130; return null; } throw inner; }
          if (more === null) { this.stderr(`${this.prefix()}${error.message}\n`); this.remember(text); this.status = 2; return null; }
          lines.push(...more.split('\n'));
          continue;
        }
        if (this.dash) { this.stderr(`${this.name}: ${error.line}: ${error.message}\n`); this.typed--; } else for (const part of error.message.split('\n')) this.stderr(`${this.prefix()}${part}\n`);
        this.remember(text); this.status = 2;
        return null;
      }
    }
    this.remember(text);
    if (!text.trim()) return null;
    await this.host.before?.(text, this);
    const { warned } = this;
    let ended: number | null = null;
    for (const item of script) {
      const result = await this.inFront(item);
      if (result === 'on') continue;
      if (typeof result === 'number') ended = result;
      break;
    }
    // A look at the jobs does not count: `exit` again then leaves.
    if (warned && !/(^|[;&|])\s*jobs\b[^;&|]*$/.test(text)) this.warned = false;
    await this.host.after?.(text, this);
    return ended;
  }
  // One command of a typed line, which Ctrl+Z puts aside as a job: whether the line goes on, or the status the shell ends with.
  private async inFront(item: AndOr): Promise<'on' | 'off' | number> {
    let stop: () => void = () => {}, finish: (status: number) => void = () => {};
    const stopped = new Promise<'stopped'>(resolve => { stop = () => resolve('stopped'); });
    const front: Job = { id: 0, src: item.src, process: { pid: 0 } as Process, state: 'Running', status: 0, done: new Promise(resolve => { finish = resolve; }), behind: false, table: this, stop: () => stop(), ended: status => finish(status) };
    const { life, running, cred, guarded, args, line } = this, io = new Map(this.io), depth = this.scopes.length, assigned = item.first.commands[0], vars = !item.rest.length && assigned.t === 'simple' && assigned.assigns.length ? new Map(this.vars) : null;
    this.frontJob = front; this.echoed = false;
    const work = this.andOr(item).then((): 'on' => 'on', (error: unknown): 'off' | number => {
      if (error instanceof ExitShell) return error.status;
      if (error instanceof Killed) {
        if (error.life?.owner === this) return 128 + error.signal;
        this.status = 128 + error.signal;
        if (!(error.told ?? (!this.host.instant && !this.echoed))) this.host.write(`${error.signal === 2 ? this.caret : signalText(error.signal)}\n`);
        return 'off';
      }
      if (error instanceof Fault) { this.stderr(`${this.prefix()}${error.message}\n`); this.status = this.dash ? 2 : 1; return 'off'; }
      if (error instanceof LoopJump || error instanceof ReturnFrom) return 'off';
      throw error;
    });
    const result = await Promise.race([work, stopped]);
    this.frontJob = null;
    if (result !== 'stopped') return result;
    // What ran it is left as it stands (still), and the shell goes on as it was before.
    this.turn++;
    while (this.scopes.length > depth) for (const [key, old] of this.scopes.pop()!) if (old) this.vars.set(key, old); else this.vars.delete(key);
    Object.assign(this, { life, running, cred, guarded, args, line, io }, vars && { vars });
    const [first] = front.lives ?? [], simple = item.first.commands.length === 1 && item.first.commands[0].t !== 'simple' && item.first.commands[0].t !== 'group';
    front.process = first?.p ?? front.process;
    front.src = simple ? front.process.args : item.rest.length ? item.src.split(/ (?:&&|\|\|) /)[0] : item.src;
    front.told = true;
    this.addJob(front);
    this.host.write(`${this.caret && '^Z'}\n${this.jobLine(front)}`);
    this.status = 148;
    return 'on';
  }
  remember(text: string) {
    if (!text.trim() || this.dash) return;
    const control = (this.get('HISTCONTROL') ?? (this.m.distro === 'rhel' ? 'ignoredups' : '')).split(':');
    if (text.includes('\n')) { this.rememberLines(text); return; }
    if (text.startsWith(' ') && (control.includes('ignorespace') || control.includes('ignoreboth'))) return;
    if (this.history.at(-1) === text && (control.includes('ignoredups') || control.includes('ignoreboth'))) return;
    this.history.push(text);
    this.trimHistory();
  }
  // Lines that make one command are kept as one line.
  private rememberLines(text: string) {
    let kept = '', whole = '', open = '';
    for (const line of text.split('\n')) {
      whole = whole ? `${whole}\n${line}` : line;
      const joined = kept === '' ? line : `${kept}${open || (/(^|[\s;&|(])(then|do|else|elif|in|\{|time|!)[ \t]*$|([;&|(]|\([ \t]*\))[ \t]*$/.test(kept) || (/\)[ \t]*$/.test(kept) && /(^|\s)case\s/.test(whole)) || /=\([^)]*$/.test(kept) ? ' ' : /(^|\s)#[^'"]*$/.test(kept) ? '\n' : '; ')}${line}`;
      kept = joined;
      try { parse(whole, this.aliases); open = ''; if (whole.includes('<<')) kept += '\n'; } catch (error) {
        if (!(error instanceof SyntaxFault) || !error.incomplete) { open = ''; continue; }
        open = /^here-document|matching `['"]'/.test(error.message) ? '\n' : '';
        if (/\\$/.test(line) && !open) { kept = kept.slice(0, -1); open = ''; kept += '\u0000'; }
        continue;
      }
      this.keep(kept); kept = whole = '';
    }
    if (kept) this.keep(kept);
  }
  private keep(line: string) { this.history.push(line.replace(/\u0000(; )?/g, '')); this.trimHistory(); }
  trimHistory() {
    const most = this.get('HISTSIZE');
    if (most === undefined || !/^\d+$/.test(most)) return;
    while (this.history.length > Number(most)) { this.history.shift(); this.historyBase++; if (this.historySaved) this.historySaved--; }
  }
  // An event of the history: !!, !-2, !12, !ec, !?ch?
  private event(what: string): string | undefined {
    if (what === '!' || what === '') return this.history.at(-1);
    if (/^-?\d+$/.test(what)) return Number(what) < 0 ? this.history.at(Number(what)) : this.history[Number(what) - 1 - this.historyBase];
    return what.startsWith('?') ? this.history.findLast(line => line.includes(what.slice(1).replace(/\?$/, ''))) : this.history.findLast(line => line.startsWith(what));
  }
  // One typed line with its !!, !n, !word, !$ ... put in, or null after an error. `within`: the quote the lines before left open.
  recall(text: string, within = ''): string | null {
    if (this.noBang || (!text.includes('!') && !text.startsWith('^'))) return text;
    const fail = (what: string) => { this.stderr(`${this.prefix()}${what}\n`); return null; };
    if (text.startsWith('^') && !within) { if (!this.history.length) return fail(`:s${text}: substitution failed`); text = `!!:s${text}`; }
    let out = '', quote = within, changed = false, only = false;
    for (let i = 0; i < text.length;) {
      const c = text[i], next = text[i + 1], before = text[i - 1];
      if (quote === "'") { if (c === "'") quote = ''; out += c; i++; continue; }
      if (c === '\\') { out += text.slice(i, i + 2); i += 2; continue; }
      if (c === '"') quote = quote ? '' : '"';
      else if (c === "'" && !quote) quote = "'";
      else if (c === '#' && !quote && (i === 0 || /[\s;&|()]/.test(before))) { out += text.slice(i); break; }
      // Not before a space, = or (, nor in [!a], ${!x} and $!.
      if (c !== '!' || next === undefined || /[\s=(]/.test(next) || (quote && next === '"') || before === '$'
        || (before === '[' && text.includes(']', i + 1)) || (before === '{' && text[i - 2] === '$' && text.includes('}', i + 1))) { out += c; i++; continue; }
      let m = /^(!|-?\d+|\?[^?\n]*\??|(?=[:^$*]))/.exec(text.slice(i + 1));
      if (next === '#') m = /^#/.exec('#')!;
      m ??= (quote ? /^[^\s:;&()|<>"]*/ : /^[^\s:;&()|<>]*/).exec(text.slice(i + 1))!;
      let end = i + 1 + m[0].length;
      const line = m[0] === '#' ? out : m[0] === '' && !/[:^$*]/.test(next) ? undefined : this.event(m[0]);
      if (line === undefined) return fail(`${text.slice(i, end)}: event not found`);
      let found = line;
      // Which of its words: !!:2 !!:1-3 !^ !$ !*
      const words = /^(?::(\d+-\d+|\d+[-*]?|-\d+|[\^$*%])|([\^$*]))/.exec(text.slice(end));
      if (words) {
        const spec = words[1] ?? words[2], list = found.match(/(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"'\\;&|<>()])+|[;&|<>()]+/g) ?? [], last = list.length - 1;
        const range = /^(\d*)-(\d*)$/.exec(spec), [from, to] = spec === '^' ? [1, 1] : spec === '$' || spec === '%' ? [last, last] : spec === '*' ? [1, last] : range ? [Number(range[1] || 0), range[2] ? Number(range[2]) : last - 1] : spec.endsWith('*') ? [parseInt(spec, 10), last] : [Number(spec), Number(spec)];
        if (to > last || (from > last && !spec.endsWith('*'))) return fail(`${words[0]}: bad word specifier`);
        found = list.slice(from, to + 1).join(' ');
        end += words[0].length;
      }
      for (;;) {
        const change = /^:(?:(g?)s(.)|([htrepq]))/.exec(text.slice(end));
        if (!change) break;
        end += change[0].length;
        if (change[2]) {
          const part = () => { let v = ''; while (end < text.length && text[end] !== change[2]) { if (text[end] === '\\' && text[end + 1] === change[2]) end++; v += text[end++]; } end++; return v; };
          const from = end, old = part(), to = part();
          end = Math.min(end, text.length);
          if (!old || !found.includes(old)) return fail(`:${change[1]}s${change[2]}${text.slice(from, end)}: substitution failed`);
          found = change[1] ? found.split(old).join(to) : found.replace(old, () => to);
        } else if (change[3] === 'p') only = true;
        else if (change[3] === 'q') found = quoted(found);
        else found = change[3] === 'h' ? found.replace(/\/[^/]*$/, '') : change[3] === 't' ? found.replace(/^.*\//, '') : change[3] === 'r' ? found.replace(/\.[^./]*$/, '') : /\.[^./]*$/.exec(found)?.[0] ?? '';
      }
      out += found; changed = true; i = end;
    }
    if (changed) this.host.write(`${out}\n`);
    if (only) { this.remember(out); return null; }
    return out;
  }
}
export class Usage extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

// Text as `set -x` and `export -p` show it: quoted when it must be.
const META = /[\s'"\\|&;()<>!{}*[\]?^$`]|^[~#]|[=:]~/;
export const quoted = (text: string) => /[\u0000-\u001f\u007f]/.test(text) ? `$'${text.replace(/[\\']/g, '\\$&').replace(/[\u0000-\u001f\u007f]/g, c => `\\${({ '\n': 'n', '\t': 't', '\r': 'r', '\x07': 'a', '\b': 'b', '\f': 'f', '\v': 'v', '\x1b': 'E' } as Record<string, string>)[c] ?? c.charCodeAt(0).toString(8).padStart(3, '0')}`)}'`
  : text === '' || META.test(text) ? `'${text.replace(/'/g, "'\\''")}'` : text;
const assignment = /^[A-Za-z_]\w*(\[[^\]]*\])?\+?=/;
// name=value as `set -x` shows it, only the value quoted.
const traced = (text: string) => { const name = assignment.exec(text)?.[0] ?? '', value = text.slice(name.length); return value ? name + plainly(value) : name; };
// Quoted as `set -x` quotes: what stands for itself in ' ' as it is.
const plainly = (text: string) => META.test(text.replace(/\r/g, '')) ? `'${text.replace(/'/g, "'\\''")}'` : quoted(text);
// The menu of `select`, laid out as bash does it.
function columns(items: string[], width: number): string {
  const wide = (text: string) => [...text].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|[\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u.test(c) ? 2 : 1), 0);
  const digits = String(items.length).length, most = Math.max(...items.map(wide)) + digits + 4;
  let cols = Math.max(1, Math.floor(width / most)), rows = Math.ceil(items.length / cols);
  cols = Math.ceil(items.length / rows);
  if (rows === 1) { rows = cols; cols = 1; }
  let out = '';
  for (let row = 0; row < rows; row++) {
    for (let at = row, pos = 0; ; pos += most) {
      const index = pos === 0 ? String(rows).length : digits;
      out += `${String(at + 1).padStart(index)}) ${items[at]}`;
      let from = pos + index + 2 + wide(items[at]);
      at += rows;
      if (at >= items.length) break;
      for (const to = pos + most; from < to;) if (Math.floor(to / 8) > Math.floor(from / 8)) { out += '\t'; from += 8 - from % 8; } else { out += ' '; from++; }
    }
    out += '\n';
  }
  return out;
}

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
