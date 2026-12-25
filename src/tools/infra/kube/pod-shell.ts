// What runs inside the containers: a small `sh` with the usual little programs (busybox's, or Debian's where the image is one), working on ./files.ts. A container's
// own command goes on as time passes, so its script is turned into a flat list of steps (`compile`) and where it stands is plain data (`Proc`): the cluster can be
// copied in the middle of a loop. The same steps run a command of `kubectl exec`, there with real waiting.
import { arithmetic, globRegex, hasGlob, quoteRegex } from '../shell/expand.ts';
import { parse, SyntaxFault, type Command, type Pipeline, type Redirect, type Script, type Word } from '../shell/parse.ts';
import { bin } from '../shell/vfs.ts';
import { ask as network } from './clients.ts';
import { envOf, imageOf, pushedOf, taggedOf, type Box, type Cluster, type Container, type Thing } from './cluster.ts';
import { clean, dec64, enc64, familyOf, filesOf, imageName, lastOf, sizeOf, topOf, Trouble, unpack, whoIs, type File, type Files } from './files.ts';

// What a server answers with: files under `root`, a text of its own (`say`), or what the image itself says.
// `only`: it listens at 127.0.0.1 alone, and nobody outside the pod reaches it.
export interface Site { port: number; only?: true; root?: string; places?: { path: string; root?: string; alias?: string; say?: string; code?: number }[]; own?: true; by: string }
export interface Proc {
  src: string; args: string[]; pc: number; at: number; status: number; cwd: string; vars: Record<string, string>; shown: string[]; lists: Record<string, string[]>; to: { fd: number; path?: string; dup?: number }[][];
  // set -e; what a TERM does; it waits for good; its end; the file whose growth it prints (tail -f); what it answers as a server.
  strict?: true; trap?: string; stuck?: true; done?: true; follow?: { path: string; seen: number }; sites?: Site[];
}
type Op = { op: 'run'; p: Pipeline; soft: boolean } | { op: 'sleep'; words: Word[] } | { op: 'jump'; to: number } | { op: 'when'; ok: boolean; to: number } | { op: 'not' } | { op: 'zero' } | { op: 'next'; id: string; name: string; words: Word[] | null; to: number } | { op: 'forget'; id: string }
  | { op: 'case'; word: Word; arms: { patterns: Word[]; to: number }[]; to: number } | { op: 'into'; redirects: Redirect[] } | { op: 'out'; n: number } | { op: 'fork'; to: number } | { op: 'end' };
interface Feed { text: string; pos: number }
export interface Io { in: Feed; out(text: string): void; err(text: string): void; tty?: boolean }
// What a script asks of whoever runs it: time to pass, a program that needs the cluster, a server or a tail that goes on for good.
type Ask = { sleep: number } | { call: string; args: string[]; io: Io } | { sites: Site[]; behind?: true } | { follow: string; seen: number } | { hang: true } | { end: number; signal: number };
type Going<T> = Generator<Ask, T, number | null>;

class Leave extends Error { status: number; constructor(status: number) { super('exit'); this.status = status; } }
class Wrong extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

const CODES = new Map<string, Op[]>();
export function compile(src: string): Op[] {
  let code = CODES.get(src);
  if (!code) { code = steps(parse(src, undefined, { dash: true, file: true })); if (CODES.size > 200) CODES.clear(); CODES.set(src, code); }
  return code;
}
function steps(script: Script): Op[] {
  const out: Op[] = [], loops: { again: number; breaks: { to: number }[]; id?: string; depth: number }[] = [];
  let depth = 0, ids = 0;
  const list = (body: Script, soft: boolean) => { for (const item of body) {
    if (item.background) { const fork = { op: 'fork' as const, to: 0 }; out.push(fork); chain({ ...item, background: false }, soft); out.push({ op: 'end' }); fork.to = out.length; } else chain(item, soft);
  } };
  const chain = (item: Script[number], soft: boolean) => {
    pipe(item.first, soft || item.rest.length > 0);
    item.rest.forEach(({ op, pipeline }, i) => { const skip = { op: 'when' as const, ok: op === '||', to: 0 }; out.push(skip); pipe(pipeline, soft || i < item.rest.length - 1); skip.to = out.length; });
  };
  const pipe = (p: Pipeline, soft: boolean) => {
    if (p.commands.length > 1 || !command(p.commands[0], soft || p.not)) { out.push({ op: 'run', p, soft }); return; }
    if (p.not) out.push({ op: 'not' });
  };
  // Whether it was taken apart; if not, it runs in one piece.
  const command = (c: Command, soft: boolean): boolean => {
    if (c.t === 'simple') {
      const [word, more] = c.words, name = word?.length === 1 && word[0].t === 'lit' ? word[0].v : '';
      if (name === 'sleep' && !c.redirects.length && !c.assigns.length) { out.push({ op: 'sleep', words: c.words.slice(1) }); return true; }
      if ((name === 'break' || name === 'continue') && loops.length) {
        const n = Number(more?.[0]?.t === 'lit' ? more[0].v : 1), loop = loops[Math.max(0, loops.length - n)], inner = loops.slice(loops.length - n + 1);
        for (const one of inner) if (one.id) out.push({ op: 'forget', id: one.id });
        if (depth > loop.depth) out.push({ op: 'out', n: depth - loop.depth });
        const jump = { op: 'jump' as const, to: loop.again };
        if (name === 'break') { if (loop.id) out.push({ op: 'forget', id: loop.id }); loop.breaks.push(jump); }
        out.push({ op: 'zero' }, jump);
        return true;
      }
      return false;
    }
    if (c.t === 'cond' || c.t === 'arith' || c.t === 'cfor' || c.t === 'function' || c.t === 'select' || (c.t === 'group' && c.sub)) return false;
    if (c.redirects.length) { out.push({ op: 'into', redirects: c.redirects }); depth++; }
    if (c.t === 'group') list(c.body, soft);
    else if (c.t === 'if') {
      const ends: { to: number }[] = [];
      for (const arm of c.arms) { list(arm.cond, true); const skip = { op: 'when' as const, ok: false, to: 0 }, end = { op: 'jump' as const, to: 0 }; out.push(skip); list(arm.body, soft); out.push(end); ends.push(end); skip.to = out.length; out.push({ op: 'zero' }); }
      if (c.otherwise) list(c.otherwise, soft);
      for (const end of ends) end.to = out.length;
    } else if (c.t === 'while') {
      const again = out.length, loop = { again, breaks: [] as { to: number }[], depth }, skip = { op: 'when' as const, ok: c.until, to: 0 };
      loops.push(loop); list(c.cond, true); out.push(skip); list(c.body, soft); out.push({ op: 'jump', to: again }); loops.pop();
      skip.to = out.length; out.push({ op: 'zero' });
      for (const one of loop.breaks) one.to = out.length;
    } else if (c.t === 'for') {
      const id = String(ids++), next = { op: 'next' as const, id, name: c.name, words: c.words, to: 0 }, loop = { again: out.length, breaks: [] as { to: number }[], id, depth };
      out.push(next); loops.push(loop); list(c.body, soft); out.push({ op: 'jump', to: loop.again }); loops.pop();
      next.to = out.length;
      for (const one of loop.breaks) one.to = out.length;
    } else if (c.t === 'case') {
      const pick: Op & { op: 'case' } = { op: 'case', word: c.word, arms: [], to: 0 }, ends: { to: number }[] = [];
      out.push(pick);
      for (const arm of c.arms) { pick.arms.push({ patterns: arm.patterns, to: out.length }); list(arm.body, soft); const end = { op: 'jump' as const, to: 0 }; out.push(end); ends.push(end); }
      pick.to = out.length;
      for (const end of ends) end.to = out.length;
    }
    if (c.redirects.length) { out.push({ op: 'out', n: 1 }); depth--; }
    return true;
  };
  list(script, false);
  return out;
}

const MANY = 5000;
// Runs scripts in one container, for as long as one command takes.
class Runner {
  k: Cluster; pod: Thing; c: Container; box: Box; now: number; busy: boolean; shell = 'sh'; steps = 0; line: (text: string, err?: boolean) => void;
  // Whether something in the pod listens on a port already: its containers have one address between them.
  taken(port: number) { return boxesOf(this.pod).some(([, box]) => box?.state === 'running' && box.procs?.some(proc => !proc.done && proc.sites?.some(site => site.port === port))); }
  constructor(k: Cluster, pod: Thing, c: Container, box: Box, now: number, line: (text: string, err?: boolean) => void) { this.k = k; this.pod = pod; this.c = c; this.box = box; this.now = now; this.busy = familyOf(c.image) !== 'debian'; this.line = line; }
  get files(): Files { const files = filesOf(this.k, this.pod, this.c, this.box); files.now = this.now; return files; }
  // How the shell begins what it complains of.
  get me() { return this.busy ? `${this.shell}: ` : this.shell === 'bash' ? 'bash: line 1: ' : `${this.shell}: 1: `; }

  *script(code: Op[], proc: Proc, io: Io): Going<void> { while (proc.pc < code.length) yield* this.one(code, proc, io); }
  // One step.
  *one(code: Op[], proc: Proc, plain: Io): Going<void> {
    const step = code[proc.pc++], io = this.through(proc, plain);
    if (++this.steps > MANY * 4) { yield { hang: true }; throw new Leave(130); }
    try {
      switch (step.op) {
        case 'run': proc.status = yield* this.pipeline(step.p, proc, io); if (proc.strict && proc.status && !step.soft && !step.p.not) throw new Leave(proc.status); return;
        case 'sleep': { const n = lengthOf(yield* this.fields(step.words, proc, io)); if (typeof n === 'string') { io.err(n); proc.status = 1; return; } yield { sleep: n }; proc.status = 0; return; }
        case 'jump': proc.pc = step.to; return;
        case 'when': if ((proc.status === 0) === step.ok) proc.pc = step.to; return;
        case 'not': proc.status = proc.status ? 0 : 1; return;
        case 'zero': proc.status = 0; return;
        case 'next': {
          const left = proc.lists[step.id] ??= step.words ? yield* this.fields(step.words, proc, io) : [...proc.args];
          if (!left.length) { delete proc.lists[step.id]; proc.pc = step.to; return; }
          proc.vars[step.name] = left.shift()!; return;
        }
        case 'forget': delete proc.lists[step.id]; return;
        case 'case': {
          const word = yield* this.text(step.word, proc, io);
          for (const { patterns, to } of step.arms) for (const pattern of patterns) if (globRegex(yield* this.text(pattern, proc, io, true)).test(word)) { proc.pc = to; return; }
          proc.pc = step.to; proc.status = 0; return;
        }
        case 'into': proc.to.push(yield* this.aims(step.redirects, proc, io)); return;
        case 'out': proc.to.splice(-step.n); return;
        case 'fork': { (this.box.procs ??= []).push({ ...structuredClone(proc), src: proc.src, at: this.now }); proc.pc = step.to; proc.status = 0; return; }
        case 'end': throw new Leave(proc.status);
      }
    } catch (error) {
      if (!(error instanceof Wrong)) throw error;
      io.err(`${this.me}${error.message}\n`); proc.status = error.status;
      if (step.op === 'into') proc.to.push([]);
      if (proc.strict) throw new Leave(proc.status);
    }
  }
  // The outputs of a loop that stands in > or >>, and of a single command.
  private through(proc: Proc, io: Io): Io { return proc.to.reduce((at, aims) => this.aimed(aims, at), io); }
  private aimed(aims: Proc['to'][number], io: Io): Io {
    const now = { ...io, tty: false };
    for (const { fd, path, dup } of aims) {
      const write = dup !== undefined ? dup === 2 ? now.err : now.out : this.writer(path!, io);
      if (fd === 2) now.err = write; else now.out = write;
    }
    return now;
  }
  private writer(path: string, io: Io): (text: string) => void {
    if (path === '/dev/null') return () => {};
    if (path === '/dev/stdout') return io.out;
    if (path === '/dev/stderr') return io.err;
    if (/^\/proc\/1\/fd\/[12]$/.test(path)) return text => this.line(text, path.endsWith('2'));
    return text => { if (text) this.files.write(path, text, { append: true }); };
  }
  private *aims(redirects: Redirect[], proc: Proc, io: Io): Going<Proc['to'][number]> {
    const out: Proc['to'][number] = [];
    for (const r of redirects) {
      const target = yield* this.text(r.target, proc, io);
      if (r.op === '<<' || r.op === '<<<') { io.in = { text: r.op === '<<' ? target : `${target}\n`, pos: 0 }; continue; }
      if (/^[<>]&$/.test(r.op) && /^\d$/.test(target)) { out.push({ fd: r.fd, dup: Number(target) }); continue; }
      const path = clean(target, proc.cwd);
      if (r.op === '<') {
        try { io.in = { text: path === '/dev/null' ? '' : this.files.read(path), pos: 0 }; } catch (error) { if (!(error instanceof Trouble)) throw error; throw new Wrong(this.busy ? `can't open ${target}: ${plainly(error)}` : this.shell === 'bash' ? `${target}: ${error.message}` : `cannot open ${target}: ${plainly(error)}`, this.busy || this.shell === 'bash' ? 1 : 2); }
        continue;
      }
      if (!path.startsWith('/dev/') && !path.startsWith('/proc/')) {
        try { if (r.op === '>>' || r.op === '&>>') this.files.write(path, '', { append: true }); else this.files.write(path, ''); } catch (error) { if (!(error instanceof Trouble)) throw error; const why = error.message === 'No such file or directory' ? 'nonexistent directory' : error.message; throw new Wrong(this.busy ? `can't create ${target}: ${why}` : this.shell === 'bash' ? `${target}: ${error.message}` : `cannot create ${target}: ${error.message === 'No such file or directory' ? 'Directory nonexistent' : error.message}`, this.busy || this.shell === 'bash' ? 1 : 2); }
      }
      out.push({ fd: r.op.startsWith('&') || r.op === '>&' ? 1 : r.fd, path });
      if (r.op.startsWith('&') || r.op === '>&') out.push({ fd: 2, path });
    }
    return out;
  }

  *pipeline(p: Pipeline, proc: Proc, io: Io): Going<number> {
    let input = io.in, status = 0;
    for (const [i, c] of p.commands.entries()) {
      if (i === p.commands.length - 1) { status = yield* this.command(c, p.commands.length > 1 ? this.copy(proc) : proc, { ...io, in: input }); break; }
      let text = '';
      const out = (more: string) => { text += more; };
      yield* this.command(c, this.copy(proc), { ...io, tty: false, in: input, out, ...(p.both[i] && { err: out }) }, true);
      input = { text, pos: 0 };
    }
    return p.not ? status ? 0 : 1 : status;
  }
  private copy(proc: Proc): Proc { return { ...proc, vars: { ...proc.vars }, shown: [...proc.shown], pc: 0, lists: {}, to: [] }; }
  // A command of any kind in one piece. `apart`: in a shell of its own, whose `exit` ends only it.
  *command(c: Command, proc: Proc, io: Io, apart = false): Going<number> {
    if (c.t === 'group' && c.sub) { apart = true; const aims = yield* this.aims(c.redirects, proc, io); io = this.aimed(aims, io); }
    try {
      if (c.t === 'simple') return yield* this.simple(c, proc, io);
      if (c.t === 'arith') return this.sum(c.expr, proc) ? 0 : 1;
      if (c.t === 'cond' || c.t === 'function' || c.t === 'cfor' || c.t === 'select') { io.err(`${this.me}${c.t === 'cond' ? '[[ ]]' : c.t === 'function' ? '関数' : c.t === 'select' ? 'select' : 'for ((…))'} は、練習用の Pod の中のシェルでは使えません\n`); return 2; }
      const frame = c.t === 'group' && c.sub ? this.copy(proc) : { ...proc, pc: 0, lists: {}, to: [] };
      yield* this.script(steps(c.t === 'group' && c.sub ? c.body : [{ first: { not: false, commands: [c], both: [] }, rest: [], background: false, src: '', line: 1 }]), frame, io);
      if (!(c.t === 'group' && c.sub)) proc.cwd = frame.cwd;
      return frame.status;
    } catch (error) { if (apart && error instanceof Leave) return error.status; throw error; }
  }
  private sum(text: string, proc: Proc): number { try { return arithmetic(text, { get: name => this.value(name, proc), set: (name, value) => { proc.vars[name] = value; } }); } catch (error) { throw new Wrong(`arithmetic expression: ${(error as Error).message}`, 2); } }

  // Words
  private value(name: string, proc: Proc): string | undefined {
    if (/^\d$/.test(name)) return name === '0' ? this.shell : proc.args[Number(name) - 1];
    return name === '?' ? String(proc.status) : name === '#' ? String(proc.args.length) : name === '@' || name === '*' ? proc.args.join(' ') : name === '$' ? '1' : name === '-' ? '' : name === '!' ? '7' : name === 'PWD' ? proc.cwd : name === 'RANDOM' && this.shell !== 'sh' ? String((this.k.made++ * 7919) % 32768) : proc.vars[name];
  }
  private *seg(seg: Word[number], proc: Proc, io: Io): Going<string> {
    if (seg.t === 'lit') return seg.v;
    if (seg.t === 'arith') return String(this.sum(yield* this.text(seg.expr, proc, io), proc));
    if (seg.t === 'cmd') { let text = ''; const own = this.copy(proc); try { yield* this.script(steps(seg.body), own, { ...io, tty: false, out: more => { text += more; } }); } catch (error) { if (!(error instanceof Leave)) throw error; own.status = error.status; } proc.status = own.status; return text.replace(/\n+$/, ''); }
    const had = this.value(seg.name, proc), { op, arg } = seg;
    if (seg.length) return String([...(had ?? '')].length);
    if (!op) return had ?? '';
    const empty = op.startsWith(':') ? !had : had === undefined, other = arg ?? [];
    switch (op.replace(/^:(?=.)/, '')) {
      case '-': return empty ? yield* this.text(other, proc, io) : had!;
      case '=': return empty ? (proc.vars[seg.name] = yield* this.text(other, proc, io)) : had!;
      case '+': return empty ? '' : yield* this.text(other, proc, io);
      case '?': if (empty) { io.err(`${this.me}${seg.name}: ${(yield* this.text(other, proc, io)) || 'parameter not set'}\n`); throw new Leave(2); } return had!;
      case '#': case '##': case '%': case '%%': {
        const pattern = globRegex(yield* this.text(other, proc, io, true)), text = had ?? '', cuts = Array.from({ length: text.length + 1 }, (_, n) => n);
        if (op[0] === '#') { const n = (op === '#' ? cuts : cuts.reverse()).find(at => pattern.test(text.slice(0, at))); return text.slice(n ?? 0); }
        const n = (op === '%' ? cuts.reverse() : cuts).find(at => pattern.test(text.slice(at)));
        return text.slice(0, n ?? text.length);
      }
    }
    throw new Wrong(`\${${seg.name}${op}…}: bad substitution`, 2);
  }
  // A word as one text; `pattern`: what was quoted in it stays itself in a pattern.
  *text(word: Word, proc: Proc, io: Io, pattern = false): Going<string> { let out = ''; for (const seg of word) { const text = yield* this.seg(seg, proc, io); out += pattern && 'q' in seg && seg.q ? text.replace(/[\\*?[]/g, '\\$&') : text; } return out; }
  *fields(words: Word[], proc: Proc, io: Io): Going<string[]> {
    const out: string[] = [];
    for (const word of words) {
      let text: string | null = null, pattern = '';
      const push = (more: string, quoted: boolean) => { text = (text ?? '') + more; pattern += quoted ? more.replace(/[\\*?[]/g, '\\$&') : more; };
      const flush = () => { if (text !== null) out.push(...this.spread(text, pattern, proc)); text = null; pattern = ''; };
      for (const seg of word) {
        if (seg.t === 'var' && seg.name === '@' && seg.q && !seg.op) { proc.args.forEach((one, i) => { if (i) flush(); push(one, true); }); continue; }
        const value = yield* this.seg(seg, proc, io);
        if (seg.t === 'lit' || seg.q) { push(value, seg.q); continue; }
        const parts = value.split(/[ \t\n]+/);
        parts.forEach((part, i) => { if (i) flush(); if (part) push(part, false); });
      }
      flush();
    }
    return out;
  }
  private spread(text: string, pattern: string, proc: Proc): string[] {
    if (!hasGlob(pattern)) return [text];
    const { files } = this;
    let found = [pattern.startsWith('/') ? '/' : ''];
    for (const part of pattern.split('/').filter(Boolean)) {
      const re = globRegex(part);
      found = found.flatMap(at => { try { return (hasGlob(part) ? files.list(clean(at, proc.cwd)).filter(name => re.test(name) && (part[0] === '.' || name[0] !== '.')) : files.has(clean(`${at}${part}`, proc.cwd)) ? [part.replace(/\\(.)/g, '$1')] : []).map(name => `${at}${name}/`); } catch { return []; } });
    }
    const names = found.filter(Boolean).map(one => one.replace(/\/$/, ''));
    return names.length ? names : [text];
  }

  *simple(c: Command & { t: 'simple' }, proc: Proc, io: Io): Going<number> {
    const given: Record<string, string> = {};
    if (c.words.length) proc = c.assigns.length ? { ...proc, vars: { ...proc.vars } } : proc; else proc.status = 0;
    for (const { name, value } of c.assigns) { given[name] = yield* this.text(value, proc, io); proc.vars[name] = given[name]; }
    const words = yield* this.fields(c.words, proc, io);
    try {
      const own = { ...io }, aims = yield* this.aims(c.redirects, proc, own), at = this.aimed(aims, own);
      if (!c.redirects.length) at.tty = io.tty;
      if (!words.length) return proc.status;
      return yield* this.invoke(words, proc, at, Object.keys(given));
    } catch (error) {
      if (error instanceof Wrong) { io.err(`${this.me}${error.message}\n`); return error.status; }
      if (error instanceof Trouble) { io.err(`${this.me.replace(/ \d+:/, '')}write error: ${error.message}\n`); return 1; }
      throw error;
    }
  }
  *invoke(words: string[], proc: Proc, io: Io, given: string[] = []): Going<number> {
    const [name, ...args] = words;
    switch (name) {
      case ':': return 0;
      case 'exit': case 'return': throw new Leave(args[0] === undefined ? proc.status : Number(args[0]) & 255);
      case 'exec': if (!args.length) return 0; throw new Leave(yield* this.invoke(args, proc, io));
      case 'cd': { const to = clean(args[0] ?? proc.vars.HOME ?? '/root', proc.cwd); try { if (this.files.get(to).t !== 'd') throw new Trouble('Not a directory'); } catch (error) { if (!(error instanceof Trouble)) throw error; throw new Wrong(this.shell === 'bash' ? `cd: ${args[0]}: ${error.message}` : `cd: can't cd to ${args[0]}${this.busy ? `: ${error.message}` : ''}`, this.busy || this.shell === 'bash' ? 1 : 2); } proc.cwd = to; return 0; }
      case 'export': for (const word of args) { const [key, ...value] = word.split('='); if (value.length) proc.vars[key] = value.join('='); if (!proc.shown.includes(key)) proc.shown.push(key); } return 0;
      case 'unset': for (const key of args) { delete proc.vars[key]; proc.shown = proc.shown.filter(one => one !== key); } return 0;
      case 'set': for (const word of args) if (/^-\w*e/.test(word)) proc.strict = true; else if (/^\+\w*e/.test(word)) delete proc.strict; return 0;
      case 'shift': proc.args = proc.args.slice(Number(args[0] ?? 1)); return 0;
      case 'eval': { const frame: Proc = { ...proc, pc: 0, lists: {}, to: [] }; yield* this.script(steps(parse(args.join(' '), undefined, { dash: true })), frame, io); proc.cwd = frame.cwd; return frame.status; }
      case 'trap': if (args.slice(1).some(one => /^(SIG)?TERM$|^15$/.test(one))) proc.trap = args[0]; return 0;
      case 'wait': while ((this.box.procs ?? []).some((one, i) => i > 0 && !one.done)) { if ((this.box.procs ?? []).some((one, i) => i > 0 && one.stuck)) yield { hang: true }; yield { sleep: 0.5 }; } return 0;
      case 'read': {
        const names = args.filter(one => !one.startsWith('-')), { text, pos } = io.in;
        if (pos >= text.length) { for (const one of names) proc.vars[one] = ''; return 1; }
        const end = text.indexOf('\n', pos), line = text.slice(pos, end < 0 ? undefined : end), parts = line.trim().split(/\s+/);
        io.in.pos = end < 0 ? text.length : end + 1;
        names.forEach((one, i) => { proc.vars[one] = i === names.length - 1 ? names.length === 1 ? line.trim() : parts.slice(i).join(' ') : parts[i] ?? ''; });
        return 0;
      }
    }
    if (given.length) proc.shown = [...proc.shown, ...given];
    const short = name.replace(/^.*\//, ''), known = knows(this.c.image, name);
    const script = !known && name.includes('/') ? this.files.has(clean(name, proc.cwd)) : null;
    if (script) {
      if (script.t === 'd' || !(script.m & 0o111)) throw new Wrong(`${name}: Permission denied`, 126);
      return yield* this.apart(this.files.read(clean(name, proc.cwd)), args, proc, io);
    }
    if (!known) throw new Wrong(this.shell === 'bash' ? `${name}: command not found` : `${name}: not found`, 127);
    const answer = yield { call: short, args, io };
    if (typeof answer === 'number') return answer;
    const tool = TOOLS[short];
    if (!tool) { io.err(`${name}: このコマンドは、練習用の Pod の中では使えません\n`); return 2; }
    try { const got = tool.call(this, args, io, proc, short); return typeof got === 'number' ? got : yield* got; } catch (error) {
      if (!(error instanceof Trouble)) throw error;
      io.err(`${short}: ${error.message}\n`); return 1;
    }
  }
  // Another shell: sh -c, a script file.
  *apart(src: string, args: string[], proc: Proc, io: Io, strict = false): Going<number> {
    const own = { ...this.copy(proc), args, status: 0, vars: { ...proc.vars }, ...(strict && { strict: true as const }) };
    delete own.trap;
    try { yield* this.script(compile(src), own, io); return own.status; } catch (error) {
      if (error instanceof Leave) return error.status;
      if (error instanceof SyntaxFault) { io.err(`${this.me}${this.busy ? 'syntax error' : 'Syntax error'}: ${bare(error)}\n`); return 2; }
      throw error;
    }
  }
}
const bare = (error: SyntaxFault) => error.message.replace(/^(\S+: line \d+: )?syntax error:? ?/i, '');
const plainly = (error: Trouble) => error.message === 'No such file or directory' ? 'no such file' : error.message;
function lengthOf(args: string[]): number | string {
  let sum = 0;
  if (!args.length) return 'sleep: missing operand\n';
  for (const one of args) { const m = /^(\d*\.?\d+)([smhd]?)$/.exec(one); if (/^inf(inity)?$/.test(one)) return 1e9; if (!m) return `sleep: invalid number '${one}'\n`; sum += Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]!; }
  return sum;
}

// The programs there are in the images: those everywhere, and those of one family or image. A name that is here but not among TOOLS is told so.
const COMMON = 'sh cat ls echo printf touch mkdir rm rmdir cp mv ln df du mount umount grep wc head tail sort uniq cut tr sed awk date sleep true false test [ pwd env printenv hostname id whoami chmod chown chgrp find seq dd stat basename dirname base64 md5sum sha256sum kill nl tee sync yes xargs tar gzip gunzip mktemp readlink realpath uname nproc expr timeout tac truncate nohup diff more egrep fgrep';
const BUSY = 'ash wget nslookup nc ping ping6 vi top ps free uptime netstat ip ifconfig route traceroute telnet httpd less watch pgrep pidof pkill killall hexdump od getent';
const DEBIAN = 'bash dash curl getent perl openssl awk apt-get apt dpkg';
const NAMES = ['dig', 'nslookup', 'curl', 'nc'];
export function knows(image: string, name: string): boolean {
  // The parts of the cluster come in images without a shell.
  if (image.startsWith('registry.k8s.io/') && !image.includes('/e2e-test-images/')) return imageName(image).endsWith('/etcd') && /^etcd(ctl|utl)?$/.test(lastOf(name));
  if (name.includes('/') && !/^\/(usr\/local\/|usr\/)?s?bin\/[^/]+$|^\/docker-entrypoint\.sh$/.test(name)) return false;
  const short = lastOf(name), family = familyOf(image), one = imageName(image), pushed = pushedOf(image);
  // Programs that its Dockerfile brought in; an image made of nothing has no others.
  if (pushed?.puts.some(put => put.b !== undefined && !put.d.startsWith('#!') && lastOf(put.p) === short)) return true;
  if (one === 'scratch') return short === 'entrypoint';
  if (`${COMMON} ${family === 'debian' ? DEBIAN : BUSY}`.split(' ').includes(short) || (family === 'alpine' && one === 'nginx' && short === 'curl')) return true;
  return { nginx: ['nginx', 'docker-entrypoint.sh'], httpd: ['httpd', 'httpd-foreground', 'apachectl'], redis: ['redis-server', 'redis-cli', 'docker-entrypoint.sh'], 'registry.k8s.io/e2e-test-images/jessie-dnsutils': NAMES, 'registry.k8s.io/e2e-test-images/agnhost': NAMES }[one]?.includes(short) || (short === 'entrypoint' && !(one in USUAL));
}

type Tool = (this: Runner, args: string[], io: Io, proc: Proc, name: string) => number | Going<number>;
const split = (args: string[], valued = '') => {
  const on = new Set<string>(), set: Record<string, string> = {}, rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (word === '--') { rest.push(...args.slice(i + 1)); break; }
    if (word.startsWith('--')) { const [name, value] = word.slice(2).split('='); if (value !== undefined) set[name] = value; else on.add(name); continue; }
    if (!/^-./.test(word)) { rest.push(word); continue; }
    for (let j = 1; j < word.length; j++) { if (valued.includes(word[j])) { set[word[j]] = word.slice(j + 1) || args[++i] || ''; break; } on.add(word[j]); }
  }
  return { on, set, rest };
};
const stamp = (at: number) => { const d = new Date(at), text = d.toUTCString(); return `${text.slice(8, 11)} ${String(d.getUTCDate()).padStart(2)} ${text.slice(17, 22)}`; };
const modeText = (file: File) => (file.t === 'd' ? 'd' : file.t === 'l' ? 'l' : '-') + [6, 3, 0].map(by => { const bits = (file.m >> by) & 7, odd = by === 0 ? file.m & 0o1000 : by === 3 ? file.m & 0o2000 : file.m & 0o4000; return `${bits & 4 ? 'r' : '-'}${bits & 2 ? 'w' : '-'}${odd ? by === 0 ? bits & 1 ? 't' : 'T' : bits & 1 ? 's' : 'S' : bits & 1 ? 'x' : '-'}`; }).join('');
const human = (n: number, busy = true) => { let at = 0, value = n; while (value >= 1024 && at < 5) { value /= 1024; at++; } return !at ? String(n) : `${busy ? value.toFixed(1) : value < 10 ? (Math.ceil(value * 10) / 10).toFixed(1) : Math.ceil(value)}${' KMGTP'[at]}`; };
const linesOf = (text: string) => { const lines = text.split('\n'); if (lines.at(-1) === '') lines.pop(); return lines; };
const all = (io: Io) => { const text = io.in.text.slice(io.in.pos); io.in.pos = io.in.text.length; return text; };
const escapes = (text: string) => text.replace(/\\(n|t|r|a|b|e|\\|0?[0-7]{1,3})/g, (_, c: string) => ({ n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', '\\': '\\' } as Record<string, string>)[c] ?? String.fromCharCode(parseInt(c, 8)));
// The text of the files named, or of what comes in; what cannot be read is told, and shows in the status.
function* gather(r: Runner, io: Io, proc: Proc, names: string[], tool: string): Generator<[string, string], number> {
  let status = 0;
  for (const name of names.length ? names : ['-']) {
    if (name === '-') { yield [name, all(io)]; continue; }
    if (name === '/dev/null') { yield [name, '']; continue; }
    try { yield [name, r.files.read(clean(name, proc.cwd))]; } catch (error) {
      if (!(error instanceof Trouble)) throw error;
      io.err(error.message === 'Is a directory' ? r.busy ? `${tool}: read error: Is a directory\n` : `${tool}: ${name}: Is a directory\n` : r.busy ? `${tool}: ${tool === 'grep' ? '' : "can't open "}${tool === 'grep' ? name : `'${name}'`}: ${error.message}\n` : tool === 'cat' || tool === 'grep' ? `${tool}: ${name}: ${error.message}\n` : `${tool}: cannot open '${name}' for reading: ${error.message}\n`);
      status = tool === 'grep' ? 2 : 1;
    }
  }
  return status;
}
const read = (r: Runner, io: Io, proc: Proc, names: string[], tool: string): { texts: [string, string][]; status: number } => { const texts: [string, string][] = [], from = gather(r, io, proc, names, tool); for (let got = from.next(); ; got = from.next()) { if (got.done) return { texts, status: got.value }; texts.push(got.value); } };
// Does something to each file named, and tells which it could not.
const each = (r: Runner, io: Io, names: string[], doing: (name: string) => void, busy: (name: string, why: string) => string, gnu: (name: string, why: string) => string) => { let status = 0; for (const name of names) { try { doing(name); } catch (error) { if (!(error instanceof Trouble)) throw error; io.err(`${(r.busy ? busy : gnu)(name, error.message)}\n`); status = 1; } } return status; };
const few = (io: Io, name: string) => { io.err(`${name}: missing operand\n`); return 1; };

export const REASONS: Record<number, string> = { 200: 'OK', 403: 'Forbidden', 404: 'Not Found', 500: 'Internal Server Error', 503: 'Service Unavailable' };
const TOOLS: Record<string, Tool> = {
  true: () => 0, false: () => 1, sync: () => 0,
  *sh(args, io, proc, name) {
    const was = this.shell, at = args.findIndex(one => /^-\w*c\w*$/.test(one)), strict = args.some((one, i) => /^-\w*e/.test(one) && (at < 0 || i <= at));
    this.shell = name;
    try {
      if (at >= 0) return yield* this.apart(args[at + 1] ?? '', args.slice(at + 3), proc, io, strict);
      const [file, ...rest] = args.filter(one => !/^-\w+$/.test(one));
      if (!file) return yield* this.apart(all(io), [], proc, io, strict);
      let text;
      try { text = this.files.read(clean(file, proc.cwd)); } catch (error) { if (!(error instanceof Trouble)) throw error; io.err(this.busy ? `${name}: can't open '${file}': ${error.message}\n` : `${name}: 0: cannot open ${file}: ${plainly(error)}\n`); return 2; }
      return yield* this.apart(text, rest, proc, io, strict);
    } finally { this.shell = was; }
  },
  echo(args, io) { let at = 0, line = true, full = this.busy ? false : this.shell !== 'bash'; for (; /^-[neE]+$/.test(args[at] ?? ''); at++) { if (args[at].includes('n')) line = false; if (args[at].includes('e')) full = true; } const text = args.slice(at).join(' '); io.out(`${full ? escapes(text) : text}${line ? '\n' : ''}`); return 0; },
  printf(args, io) {
    const [form = '', ...values] = args;
    let out = '';
    do { out += escapes(form).replace(/%(-?\d*)(?:\.\d+)?([sdbc%])/g, (_, width: string, c: string) => { if (c === '%') return '%'; const value = values.shift() ?? (c === 'd' ? '0' : ''), text = c === 'b' ? escapes(value) : value; return width.startsWith('-') ? text.padEnd(Number(width.slice(1))) : width.startsWith('0') ? text.padStart(Number(width), '0') : text.padStart(Number(width)); }); } while (values.length && /%[^%]/.test(form));
    io.out(out); return 0;
  },
  cat(args, io, proc) { const { on, rest } = split(args), { texts, status } = read(this, io, proc, rest, 'cat'); let n = 0; io.out(on.has('n') ? texts.flatMap(([, text]) => linesOf(text)).map(line => `${String(++n).padStart(6)}\t${line}\n`).join('') : texts.map(([, text]) => text).join('')); return status; },
  tac(args, io, proc) { const { texts, status } = read(this, io, proc, args, 'tac'); io.out(texts.map(([, text]) => linesOf(text).reverse().map(line => `${line}\n`).join('')).join('')); return status; },
  ls(args, io, proc) {
    const { on, rest } = split(args), { files, busy } = this, names = rest.length ? rest : ['.'], long = on.has('l'), owner = (id = 0) => id === 0 && !on.has('n') ? 'root' : String(id);
    let status = 0;
    const row = (name: string, file: File) => [modeText(file), String(file.t === 'd' ? 2 : 1), owner(file.u), owner(file.g), on.has('h') ? human(sizeOf(file), busy) : String(sizeOf(file)), stamp(file.at), file.t === 'l' ? `${name} -> ${file.d}` : name];
    const show = (list: [string, File][]) => {
      if (!long) return io.tty && !on.has('1') ? list.length ? `${list.map(([name]) => name).join(busy ? '    ' : '  ')}\n` : '' : list.map(([name]) => `${name}\n`).join('');
      const rows = list.map(([name, file]) => row(name, file)), wide = [0, 1, 2, 3, 4, 5].map(i => Math.max(0, ...rows.map(one => one[i].length)));
      return rows.map(([mode, links, user, group, size, when, name]) => busy ? `${mode} ${links.padStart(4)} ${user.padEnd(8)} ${group.padEnd(8)} ${size.padStart(9)} ${when} ${name}\n` : `${mode} ${links.padStart(wide[1])} ${user.padEnd(wide[2])} ${group.padEnd(wide[3])} ${size.padStart(wide[4])} ${when} ${name}\n`).join('');
    };
    const singles: [string, File][] = [], dirs: string[] = [];
    for (const name of names) {
      const path = clean(name, proc.cwd);
      try { const file = files.get(path, !long || name.endsWith('/')); if ((files.has(path)?.t === 'd' && file.t !== 'l' ? true : file.t === 'd') && !on.has('d')) dirs.push(name); else singles.push([name, file]); } catch (error) { if (!(error instanceof Trouble)) throw error; io.err(busy ? `ls: ${name}: ${error.message}\n` : `ls: cannot access '${name}': ${error.message}\n`); status = busy ? 1 : 2; }
    }
    io.out(show(singles));
    const walk = (name: string, titled: boolean) => {
      const path = clean(name, proc.cwd);
      let inside: string[];
      try { inside = files.list(path); } catch (error) { if (!(error instanceof Trouble)) throw error; io.err(busy ? `ls: can't open '${name}': ${error.message}\n` : `ls: cannot open directory '${name}': ${error.message}\n`); status = 1; return; }
      const list = [...(on.has('a') ? ['.', '..'] : []), ...inside.filter(one => on.has('a') || on.has('A') || one[0] !== '.')].map(one => [one, files.get(clean(`${path}/${one}`), false)] as [string, File]);
      if (titled) io.out(`${name}:\n`);
      if (long) io.out(`total ${list.reduce((n, [, file]) => n + (file.t === 'l' ? 0 : Math.ceil(sizeOf(file) / 4096) * 4), 0)}\n`);
      io.out(show(list));
      if (on.has('R')) for (const [one, file] of list) if (file.t === 'd' && !/^\.\.?$/.test(one)) { io.out('\n'); walk(`${name.replace(/\/$/, '')}/${one}`, true); }
    };
    dirs.forEach((name, i) => { if (i || singles.length) io.out('\n'); walk(name, dirs.length > 1 || singles.length > 0 || on.has('R')); });
    return status;
  },
  touch(args, io, proc) { const { rest } = split(args, 'dtr'); if (!rest.length) return few(io, 'touch'); return each(this, io, rest, name => { const { files } = this, path = clean(name, proc.cwd); if (files.has(path)) files.change(path, file => { file.at = this.now; }); else files.write(path, ''); }, (name, why) => `touch: ${name}: ${why}`, (name, why) => `touch: cannot touch '${name}': ${why}`); },
  mkdir(args, io, proc) { const { on, set, rest } = split(args, 'm'); if (!rest.length) return few(io, 'mkdir'); return each(this, io, rest, name => { const path = clean(name, proc.cwd); if (on.has('p')) this.files.mkdirp(path); else this.files.mkdir(path, set.m ? parseInt(set.m, 8) : undefined); }, (name, why) => `mkdir: can't create directory '${name}': ${why}`, (name, why) => `mkdir: cannot create directory '${name}': ${why}`); },
  rmdir(args, io, proc) { return each(this, io, split(args).rest, name => { const path = clean(name, proc.cwd); if (this.files.get(path).t !== 'd') throw new Trouble('Not a directory'); if (this.files.list(path).length) throw new Trouble('Directory not empty'); this.files.remove(path); }, (name, why) => `rmdir: '${name}': ${why}`, (name, why) => `rmdir: failed to remove '${name}': ${why}`); },
  rm(args, io, proc) {
    const { on, rest } = split(args), deep = on.has('r') || on.has('R');
    if (!rest.length) return on.has('f') ? 0 : few(io, 'rm');
    return each(this, io, rest, name => {
      const path = clean(name, proc.cwd), { files } = this;
      let file: File;
      try { file = files.get(path, false); } catch (error) { if (on.has('f') && error instanceof Trouble && error.message === 'No such file or directory') return; throw error; }
      if (file.t === 'd' && !deep) throw new Trouble('is a directory');
      // The place where a volume is laid in stays; what is in it goes.
      if (files.mounts.some(one => one.at === path)) { for (const one of files.list(path)) files.remove(`${path}/${one}`); throw new Trouble('Resource busy'); }
      files.remove(path);
    }, (name, why) => why === 'is a directory' ? `rm: '${name}' is a directory` : `rm: can't remove '${name}': ${why}`, (name, why) => `rm: cannot remove '${name}': ${why === 'is a directory' ? 'Is a directory' : why === 'Resource busy' ? 'Device or resource busy' : why}`);
  },
  cp(args, io, proc, tool) {
    const { on, rest } = split(args), to = rest.pop(), move = tool === 'mv', { files } = this;
    if (!to || !rest.length) return few(io, tool);
    const into = files.has(clean(to, proc.cwd))?.t === 'd';
    return each(this, io, rest, name => {
      const from = clean(name, proc.cwd), target = clean(into && !/\/\.$/.test(name) ? `${to}/${lastOf(from)}` : to, proc.cwd), file = files.get(from);
      if (!move && file.t === 'd' && !on.has('r') && !on.has('R') && !on.has('a')) throw new Trouble('omitting directory');
      if (file.t === 'd' && files.has(target) && !move) { for (const one of files.list(from)) { if (/^\.\./.test(one)) continue; files.copy(`${from}/${one}`, `${target}/${one}`); } } else files.copy(from, target);
      if (move) files.remove(from);
    }, (name, why) => why === 'omitting directory' ? `cp: omitting directory '${name}'` : why === 'No such file or directory' ? `${tool}: can't ${move ? 'rename' : 'stat'} '${name}': ${why}` : `${tool}: can't create '${into ? `${to}/${lastOf(name)}` : to}': ${why}`, (name, why) => why === 'omitting directory' ? `cp: -r not specified; omitting directory '${name}'` : why === 'No such file or directory' ? `${tool}: cannot stat '${name}': ${why}` : `${tool}: cannot create regular file '${into ? `${to}/${lastOf(name)}` : to}': ${why}`);
  },
  ln(args, io, proc) { const { on, rest: [target, name] } = split(args); if (!target || !name) return few(io, 'ln'); return each(this, io, [name], one => { const path = clean(one, proc.cwd); if (on.has('f') && this.files.has(path)) this.files.remove(path); if (on.has('s')) this.files.link(target, path); else this.files.copy(clean(target, proc.cwd), path); }, (one, why) => `ln: ${one}: ${why}`, (one, why) => `ln: failed to create symbolic link '${one}': ${why}`); },
  chmod(args, io, proc) {
    const [mode, ...names] = args.filter(one => !/^-[Rv]+$/.test(one));
    const change = (m: number) => { if (/^[0-7]+$/.test(mode)) return parseInt(mode, 8); for (const part of mode.split(',')) { const [, who, how, bits] = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(part) ?? []; if (!how) throw new Trouble(`invalid mode '${mode}'`); const set = [...bits].reduce((n, b) => n | ({ r: 4, w: 2, x: 1 }[b] ?? 0), 0); for (const by of (!who || who.includes('a') ? 'ugo' : who)) { const shift = { u: 6, g: 3, o: 0 }[by]!; m = how === '+' ? m | set << shift : how === '-' ? m & ~(set << shift) : (m & ~(7 << shift)) | set << shift; } } return m; };
    return each(this, io, names, name => this.files.change(clean(name, proc.cwd), file => { file.m = change(file.m); }), (name, why) => `chmod: ${name}: ${why}`, (name, why) => `chmod: changing permissions of '${name}': ${why}`);
  },
  chown(args, io, proc) { const [who, ...names] = args.filter(one => !/^-[Rvh]+$/.test(one)), [user, group] = who?.split(':') ?? [], id = (name: string) => name === 'root' ? 0 : name === 'www-data' ? 33 : Number(name); return each(this, io, names, name => { if (this.files.uid) throw new Trouble('Operation not permitted'); const path = clean(name, proc.cwd), deep = args.some(one => /^-\w*R/.test(one)), walk = (at: string) => { this.files.change(at, file => { if (user) file.u = id(user); if (group) file.g = id(group); }); if (deep && this.files.get(at).t === 'd') for (const one of this.files.list(at)) walk(`${at}/${one}`); }; walk(path); }, (name, why) => `chown: ${name}: ${why}`, (name, why) => `chown: changing ownership of '${name}': ${why}`); },
  df(args, io, proc) {
    const { on, rest } = split(args), { files } = this, wanted = rest.map(name => files.find(clean(name, proc.cwd)).mount.at), seen = files.mounts.filter(one => rest.length ? wanted.includes(one.at) : true), size = on.has('h') ? (n: number) => human(n * 1024, this.busy) : String;
    const rows = seen.map(one => { const total = Math.round((one.room ?? (one.type === 'tmpfs' ? 4294967296 : 41424748544)) / 1024 * (one.type === 'ext4' && one.room ? 0.977 : 1)), used = Math.round(Object.values(one.tree).reduce((n, file) => n + (file.t === 'f' ? Math.ceil(sizeOf(file) / 4096) * 4 : 0), one.type === 'tmpfs' ? 0 : one.room ? 24 : 8_214_532)); return [one.from, size(total), size(used), size(Math.max(0, total - used)), `${Math.ceil(used / total * 100)}%`, one.at]; });
    io.out(`${this.busy ? `Filesystem           ${on.has('h') ? '     Size' : '1K-blocks'}      Used Available Use% Mounted on` : `Filesystem     ${on.has('h') ? ' Size' : '1K-blocks'}     Used Available Use% Mounted on`}\n${rows.map(([from, total, used, left, share, at]) => `${from.padEnd(this.busy ? 20 : 14)} ${total.padStart(this.busy ? 9 : on.has('h') ? 5 : 9)} ${used.padStart(this.busy ? 9 : 8)} ${left.padStart(9)} ${share.padStart(4)} ${at}\n`).join('')}`);
    return 0;
  },
  mount(args, io) { if (args.length) { io.err(this.busy ? 'mount: permission denied (are you root?)\n' : 'mount: /mnt: permission denied.\n'); return 32; } io.out(this.files.mounts.map(one => `${one.from} on ${one.at} type ${one.type} (${one.ro ? 'ro' : 'rw'},relatime${one.more ? `,${one.more}` : ''})\n`).join('')); return 0; },
  du(args, io, proc) { const { on, rest } = split(args), { files } = this; const sum = (path: string): number => { const file = files.get(path, false); return file.t === 'd' ? 4 + files.list(path).reduce((n, one) => n + sum(`${path === '/' ? '' : path}/${one}`), 0) : file.t === 'l' ? 0 : Math.ceil(sizeOf(file) / 4096) * 4; }; return each(this, io, rest.length ? rest : ['.'], name => { const n = sum(clean(name, proc.cwd)); io.out(`${on.has('h') ? human(n * 1024, this.busy) : n}\t${name}\n`); }, (name, why) => `du: ${name}: ${why}`, (name, why) => `du: cannot access '${name}': ${why}`); },
  grep(args, io, proc, tool) {
    const { on, set, rest } = split(args, 'em'), pattern = set.e ?? rest.shift() ?? '';
    let re: RegExp, hits = 0;
    const source = on.has('F') || tool === 'fgrep' ? quoteRegex(pattern) : on.has('E') || tool === 'egrep' ? pattern : pattern.replace(/\\([|+?(){}])|([|+?(){}])/g, (_, plain: string, bare: string) => plain ?? `\\${bare}`);
    try { re = new RegExp(on.has('w') ? `\\b(?:${source})\\b` : on.has('x') ? `^(?:${source})$` : source.replace(/\[\[:(\w+):\]\]/g, (_, c: string) => ({ digit: '\\d', space: '\\s', alpha: '[A-Za-z]', alnum: '[A-Za-z0-9]' }[c] ?? c)), on.has('i') ? 'gi' : 'g'); } catch { io.err(`grep: bad regex '${pattern}'\n`); return 2; }
    const { files } = this, names = on.has('r') || on.has('R') ? (rest.length ? rest : ['.']).flatMap(function walk(this: unknown, name: string): string[] { const path = clean(name, proc.cwd); return files.has(path)?.t === 'd' ? files.list(path).flatMap(one => walk.call(null, `${name.replace(/\/$/, '')}/${one}`)) : [name]; }) : rest;
    const { texts, status } = read(this, io, proc, names, 'grep'), titled = (texts.length > 1 || on.has('r') || on.has('H')) && !on.has('h');
    for (const [name, text] of texts) {
      const found = linesOf(text).map((line, i) => [line, i + 1] as const).filter(([line]) => { re.lastIndex = 0; return re.test(line) !== on.has('v'); }).slice(0, set.m ? Number(set.m) : undefined), head = titled ? `${name}:` : '';
      hits += found.length;
      if (on.has('q')) continue;
      if (on.has('l')) { if (found.length) io.out(`${name}\n`); } else if (on.has('c')) io.out(`${head}${found.length}\n`); else io.out(found.flatMap(([line, n]) => (on.has('o') ? line.match(re) ?? [] : [line]).map(one => `${head}${on.has('n') ? `${n}:` : ''}${one}\n`)).join(''));
    }
    return hits ? 0 : status || 1;
  },
  wc(args, io, proc) { const { on, rest } = split(args), { texts, status } = read(this, io, proc, rest, 'wc'), which = (['l', 'w', 'c'] as const).filter(one => on.has(one) || (one === 'c' && on.has('m'))), use = which.length ? which : ['l', 'w', 'c'] as const, count = (text: string) => ({ l: text.split('\n').length - 1, w: text.split(/\s+/).filter(Boolean).length, c: bin(text).length }), sums = texts.map(([name, text]) => ({ name, ...count(text) })); if (sums.length > 1) sums.push({ name: 'total', l: sums.reduce((n, one) => n + one.l, 0), w: sums.reduce((n, one) => n + one.w, 0), c: sums.reduce((n, one) => n + one.c, 0) }); io.out(sums.map(one => `${use.length === 1 ? one[use[0]] : use.map(key => String(one[key]).padStart(this.busy ? 9 : 7)).join(this.busy ? ' ' : ' ')}${one.name === '-' ? '' : ` ${one.name}`}\n`).join('')); return status; },
  head(args, io, proc) { const { set, rest } = split(args.map(one => one.replace(/^-(\d+)$/, '-n$1')), 'nc'), { texts, status } = read(this, io, proc, rest, 'head'); io.out(texts.map(([, text]) => set.c ? text.slice(0, Number(set.c)) : linesOf(text).slice(0, Number(set.n ?? 10)).map(line => `${line}\n`).join('')).join('')); return status; },
  *tail(args, io, proc) {
    const { on, set, rest } = split(args.map(one => one.replace(/^-(\d+)$/, '-n$1')), 'nc'), { texts, status } = read(this, io, proc, rest, 'tail'), follow = on.has('f') || on.has('F');
    io.out(texts.map(([, text]) => { const lines = linesOf(text), n = set.n ?? '10'; return set.c ? text.slice(-Number(set.c)) : (n[0] === '+' ? lines.slice(Number(n) - 1) : Number(n) ? lines.slice(-Number(n)) : []).map(line => `${line}\n`).join(''); }).join(''));
    if (follow && rest.length && (texts.length || on.has('F'))) yield { follow: clean(rest[0], proc.cwd), seen: texts[0]?.[1].length ?? 0 };
    return status;
  },
  sort(args, io, proc) { const { on, set, rest } = split(args, 'kt'), { texts, status } = read(this, io, proc, rest, 'sort'), lines = texts.flatMap(([, text]) => linesOf(text)), key = (line: string) => set.k ? line.trim().split(set.t || /\s+/)[parseInt(set.k) - 1] ?? '' : line, order = lines.sort((a, b) => on.has('n') ? (parseFloat(key(a)) || 0) - (parseFloat(key(b)) || 0) : key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0); if (on.has('r')) order.reverse(); io.out((on.has('u') ? [...new Set(order)] : order).map(line => `${line}\n`).join('')); return status; },
  uniq(args, io, proc) { const { on, rest } = split(args), { texts, status } = read(this, io, proc, rest.slice(0, 1), 'uniq'), out: [string, number][] = []; for (const line of texts.flatMap(([, text]) => linesOf(text))) if (out.at(-1)?.[0] === line) out.at(-1)![1]++; else out.push([line, 1]); io.out(out.map(([line, n]) => `${on.has('c') ? `${String(n).padStart(7)} ` : ''}${line}\n`).join('')); return status; },
  cut(args, io, proc) { const { set, rest } = split(args, 'dfc'), { texts, status } = read(this, io, proc, rest, 'cut'), wanted = (set.f ?? set.c ?? '1').split(',').flatMap(one => { const [from, to] = one.split('-'); return one.includes('-') ? Array.from({ length: (Number(to) || 200) - (Number(from) || 1) + 1 }, (_, i) => (Number(from) || 1) + i) : [Number(from)]; }), by = set.c ? '' : set.d ?? '\t'; io.out(texts.flatMap(([, text]) => linesOf(text)).map(line => by && !line.includes(by) ? `${line}\n` : `${wanted.map(n => line.split(by)[n - 1]).filter(one => one !== undefined).join(by)}\n`).join('')); return status; },
  tr(args, io) { const { on, rest: [from = '', to = ''] } = split(args), spread = (set: string) => escapes(set).replace(/\[:upper:\]/g, 'A-Z').replace(/\[:lower:\]/g, 'a-z').replace(/\[:space:\]/g, ' \n\t').replace(/(.)-(.)/g, (_, a: string, b: string) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (_one, i) => String.fromCharCode(a.charCodeAt(0) + i)).join('')), a = spread(from), b = spread(to); io.out([...all(io)].map(c => { const at = a.indexOf(c); return at < 0 ? c : on.has('d') ? '' : b[Math.min(at, b.length - 1)] ?? c; }).join('')); return 0; },
  sed(args, io, proc) {
    const { on, set, rest } = split(args, 'e'), script = set.e ?? rest.shift() ?? '', m = /^s([^\w\s])((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1([gI]*)$/.exec(script);
    if (!m || on.has('n')) { io.err(`sed ${script}: 練習用の Pod の中では、sed は s/…/…/ だけが使えます\n`); return 2; }
    const re = new RegExp(on.has('E') || on.has('r') ? m[2] : m[2].replace(/\\([|+?(){}])|([|+?(){}])/g, (_, plain: string, bare: string) => plain ?? `\\${bare}`), m[4].replace('I', 'i')), to = m[3].replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\(.)/g, '$1'), change = (text: string) => linesOf(text).map(line => `${line.replace(re, to)}\n`).join('');
    if (on.has('i')) return each(this, io, rest, name => { const path = clean(name, proc.cwd), text = change(this.files.read(path)); if (this.files.mounts.some(one => one.at === path)) throw new Trouble('Resource busy'); this.files.write(path, text); }, (name, why) => why === 'Resource busy' ? `sed: can't move '${name}': ${why}` : `sed: ${name}: ${why}`, (name, why) => why === 'Resource busy' ? `sed: cannot rename ${name}: Device or resource busy` : `sed: couldn't open file ${name}: ${why}`);
    const { texts, status } = read(this, io, proc, rest, 'sed');
    io.out(texts.map(([, text]) => change(text)).join('')); return status;
  },
  nl(args, io, proc) { const { texts, status } = read(this, io, proc, args, 'nl'); let n = 0; io.out(texts.flatMap(([, text]) => linesOf(text)).map(line => line ? `${String(++n).padStart(6)}\t${line}\n` : '\n').join('')); return status; },
  tee(args, io, proc) { const { on, rest } = split(args), text = all(io); io.out(text); return each(this, io, rest, name => { this.files.write(clean(name, proc.cwd), text, { append: on.has('a') }); }, (name, why) => `tee: ${name}: ${why}`, (name, why) => `tee: ${name}: ${why}`); },
  date(args, io) {
    const d = new Date(this.now), two = (n: number) => String(n).padStart(2, '0'), text = d.toUTCString(), form = args.find(one => one[0] === '+')?.slice(1) ?? '%a %b %e %H:%M:%S UTC %Y';
    io.out(`${form.replace(/%F/g, '%Y-%m-%d').replace(/%T/g, '%H:%M:%S').replace(/%R/g, '%H:%M').replace(/%(\w|%)/g, (_, c: string) => ({ a: text.slice(0, 3), b: text.slice(8, 11), d: two(d.getUTCDate()), e: String(d.getUTCDate()).padStart(2), H: two(d.getUTCHours()), M: two(d.getUTCMinutes()), S: two(d.getUTCSeconds()), Y: String(d.getUTCFullYear()), m: two(d.getUTCMonth() + 1), s: String(Math.floor(this.now / 1000)), N: '000000000', Z: 'UTC', y: two(d.getUTCFullYear() % 100), '%': '%' } as Record<string, string>)[c] ?? `%${c}`)}\n`);
    return 0;
  },
  *sleep(args, io) { const n = lengthOf(args); if (typeof n === 'string') { io.err(n); return 1; } yield { sleep: n }; return 0; },
  pwd(_, io, proc) { io.out(`${proc.cwd}\n`); return 0; },
  env(args, io, proc, name) { if (args.length && name === 'printenv') { const got = args.map(one => proc.shown.includes(one) ? proc.vars[one] : undefined); io.out(got.filter(one => one !== undefined).map(one => `${one}\n`).join('')); return got.includes(undefined) ? 1 : 0; } io.out([...new Set(proc.shown)].filter(key => proc.vars[key] !== undefined).map(key => `${key}=${proc.vars[key]}\n`).join('')); return 0; },
  hostname(args, io) { io.out(`${args[0] === '-i' ? this.pod.status.podIP : this.pod.metadata.name}\n`); return 0; },
  whoami(_, io) { const { user } = whoIs(this.pod, this.c); if (user) { io.err(this.busy ? `whoami: unknown uid ${user}\n` : `whoami: cannot find name for user ID ${user}\n`); return 1; } io.out('root\n'); return 0; },
  id(args, io) { const { user, group, groups } = whoIs(this.pod, this.c), named = (n: number) => n ? String(n) : '0(root)'; io.out(args[0] === '-u' ? `${user}\n` : args[0] === '-g' ? `${group}\n` : `uid=${named(user)} gid=${named(group)} groups=${[...new Set([group, ...groups])].map(named).join(',')}\n`); return 0; },
  test(args, io, proc, name) {
    const words = name === '[' ? args.slice(0, -1) : args, { files } = this, at = (path: string) => files.has(clean(path, proc.cwd));
    if (name === '[' && args.at(-1) !== ']') throw new Wrong('[: missing ]', 2);
    const one = (list: string[]): boolean => {
      if (list[0] === '!') return !one(list.slice(1));
      for (const joint of ['-o', '-a']) { const i = list.indexOf(joint); if (i > 0 && i < list.length - 1 && list.length > 3) return joint === '-o' ? one(list.slice(0, i)) || one(list.slice(i + 1)) : one(list.slice(0, i)) && one(list.slice(i + 1)); }
      if (list.length < 2) return !!list[0];
      if (list.length === 2) { const file = at(list[1]); switch (list[0]) { case '-e': return !!file; case '-f': return file?.t === 'f'; case '-d': return file?.t === 'd'; case '-s': return !!file && sizeOf(file) > 0; case '-r': return !!file && files.may(file, 4); case '-w': return !!file && files.may(file, 2); case '-x': return !!file && !!(file.m & 0o111); case '-z': return !list[1]; case '-n': return !!list[1]; case '-L': case '-h': try { return files.get(clean(list[1], proc.cwd), false).t === 'l'; } catch { return false; } } throw new Wrong(`${name}: ${list[0]}: unknown operand`, 2); }
      const [a, how, b] = list;
      if (/^-(eq|ne|lt|le|gt|ge)$/.test(how)) { for (const n of [a, b]) if (!/^\s*[-+]?\d+\s*$/.test(n)) throw new Wrong(this.busy ? `${name}: ${n}: bad number` : `${name}: Illegal number: ${n}`, 2); const x = Number(a), y = Number(b); return { '-eq': x === y, '-ne': x !== y, '-lt': x < y, '-le': x <= y, '-gt': x > y, '-ge': x >= y }[how]!; }
      if (how === '=' || how === '==') return a === b;
      if (how === '!=') return a !== b;
      throw new Wrong(`${name}: ${how}: unknown operand`, 2);
    };
    return one(words) ? 0 : 1;
  },
  find(args, io, proc) {
    const { files } = this, cut = args.findIndex(one => one.startsWith('-')), tops = (cut < 0 ? args : args.slice(0, cut)), rules = cut < 0 ? [] : args.slice(cut), rule = (name: string) => rules[rules.indexOf(name) + 1], want = rules.includes('-name') ? globRegex(rule('-name')) : null, type = rules.includes('-type') ? rule('-type') : null, most = rules.includes('-maxdepth') ? Number(rule('-maxdepth')) : 99, out: string[] = [];
    const odd = rules.find(one => /^-/.test(one) && !['-name', '-type', '-maxdepth', '-print'].includes(one));
    if (odd) { io.err(`find ${odd}: 練習用の Pod の中では、-name、-type、-maxdepth が使えます\n`); return 2; }
    const walk = (name: string, depth: number) => { const path = clean(name, proc.cwd), file = files.get(path, false); if ((!want || want.test(lastOf(name))) && (!type || type === file.t)) out.push(name); if (file.t === 'd' && depth < most) for (const one of files.list(path)) walk(`${name.replace(/\/$/, '')}/${one}`, depth + 1); };
    const status = each(this, io, tops.length ? tops : ['.'], name => walk(name, 0), (name, why) => `find: ${name}: ${why}`, (name, why) => `find: '${name}': ${why}`);
    io.out(out.map(one => `${one}\n`).join('')); return status;
  },
  seq(args, io) { const [a, b, c] = args.map(Number), from = args.length > 1 ? a : 1, to = args.length === 1 ? a : args.length === 2 ? b : c, by = args.length === 3 ? b : 1; if (!by || [from, to].some(Number.isNaN)) return few(io, 'seq'); let out = ''; for (let n = from, i = 0; (by > 0 ? n <= to : n >= to) && i < 10_000; n += by, i++) out += `${n}\n`; io.out(out); return 0; },
  dd(args, io, proc) {
    const set = Object.fromEntries(args.map(one => one.split('='))) as Record<string, string | undefined>, unit = (text = '512') => { const m = /^(\d+)([kKMG]?)B?$/.exec(text); return m ? Number(m[1]) * ({ '': 1, k: 1024, K: 1024, M: 1048576, G: 1073741824 }[m[2]] ?? 1) : 512; }, bytes = unit(set.bs), given = set.if && !/^\/dev\/(zero|u?random)$/.test(set.if) ? this.files.read(clean(set.if, proc.cwd)) : null, count = Number(set.count ?? (given ? Math.ceil(given.length / bytes) : 0)), size = given ? Math.min(given.length, bytes * count) : bytes * count;
    if (!count && !given) { io.err('dd: count= を書いてください（練習用の環境では、終わりのない書きこみはできません）\n'); return 2; }
    if (set.of && set.of !== '/dev/null') { if (given) this.files.write(clean(set.of, proc.cwd), given.slice(0, size)); else try { this.files.write(clean(set.of, proc.cwd), '', { size }); } catch (error) { if (error instanceof Trouble) { io.err(this.busy ? `dd: ${error.message === 'No space left on device' ? 'error writing' : "can't open"} '${set.of}': ${error.message}\n` : `dd: ${error.message === 'No space left on device' ? 'error writing' : 'failed to open'} '${set.of}': ${error.message}\n`); return 1; } throw error; } }
    io.err(`${count}+0 records in\n${count}+0 records out\n${size} bytes${size >= 1000 ? ` (${human(size).replace(/([KMG])$/, '$1B')})` : ''} copied, ${(size / 1.2e9 + 0.000412).toFixed(6)} seconds, ${this.busy ? '1.1GB/s' : '1.2 GB/s'}\n`); return 0;
  },
  truncate(args, io, proc) { const { set, rest } = split(args, 's'), m = /^(\d+)([KMG]?)$/.exec(set.s ?? ''); if (!m) return few(io, 'truncate'); return each(this, io, rest, name => this.files.write(clean(name, proc.cwd), '', { size: Number(m[1]) * { '': 1, K: 1024, M: 1048576, G: 1073741824 }[m[2]]! }), (name, why) => `truncate: ${name}: ${why}`, (name, why) => `truncate: cannot open '${name}' for writing: ${why}`); },
  stat(args, io, proc) { const { set, rest } = split(args, 'c'); return each(this, io, rest, name => { const file = this.files.get(clean(name, proc.cwd), false), mode = (file.m & 0o7777).toString(8), form = set.c ?? '  File: %n\n  Size: %s\nAccess: (0%a/%A)  Uid: ( %u/ %U)   Gid: ( %g/ %G)'; io.out(`${form.replace(/%([nsaAuUgG])/g, (_, c: string) => ({ n: name, s: String(sizeOf(file)), a: mode, A: modeText(file), u: String(file.u ?? 0), U: file.u ? 'UNKNOWN' : 'root', g: String(file.g ?? 0), G: file.g ? 'UNKNOWN' : 'root' } as Record<string, string>)[c])}\n`); }, (name, why) => `stat: can't stat '${name}': ${why}`, (name, why) => `stat: cannot statx '${name}': ${why}`); },
  basename(args, io) { io.out(`${lastOf(args[0].replace(/\/+$/, '')).replace(args[1] ? new RegExp(`${quoteRegex(args[1])}$`) : /$^/, '')}\n`); return 0; },
  dirname(args, io) { io.out(`${args[0].includes('/') ? topOf(args[0].replace(/\/+$/, '')) || '/' : '.'}\n`); return 0; },
  readlink(args, io, proc) { const { on, rest: [name] } = split(args), path = clean(name, proc.cwd); try { if (on.has('f')) io.out(`${this.files.find(path).path}\n`); else { const file = this.files.get(path, false); if (file.t !== 'l') return 1; io.out(`${file.d}\n`); } return 0; } catch { return 1; } },
  base64(args, io, proc) { const { on, rest } = split(args, 'w'), { texts, status } = read(this, io, proc, rest, 'base64'), text = texts.map(([, one]) => one).join(''); io.out(on.has('d') ? dec64(text) : `${enc64(text).replace(/(.{76})(?=.)/g, '$1\n')}\n`); return status; },
  uname(args, io) { io.out(args.includes('-a') ? `Linux ${this.pod.metadata.name} 6.8.0-90-generic #91-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux\n` : args.includes('-r') ? '6.8.0-90-generic\n' : 'Linux\n'); return 0; },
  pgrep(_, io) { io.out('1\n'); return 0; },
  // Something that listens on a port and takes whatever comes.
  *nc(args) { if (!args.some(one => /^-\w*l/.test(one))) return 1; const port = Number(args[args.findIndex(one => /^-\w*p$/.test(one)) + 1] || args.at(-1)); yield { sites: [{ port, places: [{ path: '/', say: '' }], by: 'nc' }] }; return 0; },
  nproc(_, io) { io.out('2\n'); return 0; },
  *timeout(args, io, proc) { const { rest } = split(args.slice(0, 2)), limit = lengthOf([args[0]]); if (typeof limit === 'string' || rest.length < 2) return few(io, 'timeout'); let left = limit; const run = this.invoke(args.slice(1), proc, io); for (let got = run.next(); ;) { if (got.done) return got.value; if ('sleep' in got.value) { if (got.value.sleep > left) { yield { sleep: left }; return this.busy ? 143 : 124; } left -= got.value.sleep; } else if ('follow' in got.value || 'sites' in got.value || 'hang' in got.value) { yield { sleep: left }; return this.busy ? 143 : 124; } got = run.next(yield got.value); } },
  ps(_, io) {
    // One beside a pod's own (`kubectl debug`) sees only what it was begun with.
    const { typed } = this.box;
    const to = (this.c as { targetContainerName?: string }).targetContainerName, at = to ? this.pod.spec.containers.findIndex(one => one.name === to) : -1, c = this.pod.spec.containers[at] ?? this.c, box = this.pod.run?.containers[at] ?? this.box;
    const { user } = whoIs(this.pod, c), who = (id: number) => id ? /^nginx/.test(imageName(this.c.image)) && id === 101 ? 'nginx' : id === 33 && this.files.has('/etc/passwd') && /^www-data:/m.test(this.files.read('/etc/passwd')) ? 'www-data' : String(id) : 'root', line = (pid: number, id: number, text: string) => `${String(pid).padStart(5)} ${who(id).padEnd(8)}  0:00 ${text.slice(0, 80)}\n`;
    const main = (box.procs ?? []).flatMap((proc, i) => {
      // A server has taken the place of the script that started it, and has others work for it.
      const words = wordsOf(this.k, this.pod, c, box.env ?? []), by = proc.sites?.[0]?.by, one = imageName(c.image);
      if (!i && by === 'nginx') return [line(1, user, `nginx: master process ${words.slice(words.findIndex(word => lastOf(word) === 'nginx')).join(' ')}`), ...[29, 30].map(pid => line(pid, user || 101, 'nginx: worker process'))];
      if (!i && by === 'Apache') return [1, 8, 9, 10].map(pid => line(pid, pid > 1 && !user ? 33 : user, 'httpd -DFOREGROUND'));
      if (!i && by === 'own' && one === 'redis') return [line(1, user || 999, 'redis-server *:6379')];
      return [line(i ? i + 6 : 1, user, i ? proc.src : words.join(' '))];
    });
    if (typed && !to) { const { user: me } = whoIs(this.pod, this.c), alone = lastOf(typed[0]) === 'ps'; io.out(`PID   USER     TIME  COMMAND\n${alone ? '' : line(1, me, typed.join(' '))}${line(alone ? 1 : 7, me, alone ? typed.join(' ') : 'ps')}`); return 0; }
    io.out(`PID   USER     TIME  COMMAND\n${main.join('')}${line(42, whoIs(this.pod, this.c).user, 'ps')}`);
    return 0;
  },
  *kill(args, io) {
    const signal = Number(/^-(\d+)$/.exec(args[0])?.[1] ?? ({ '-KILL': 9, '-HUP': 1, '-QUIT': 3, '-INT': 2 } as Record<string, number>)[args[0]?.replace('SIG', '')] ?? 15), target = args.at(-1);
    if (target !== '1') { io.err(this.busy ? `sh: can't kill pid ${target}: No such process\n` : `sh: 1: kill: No such process\n`); return 1; }
    const main = this.box.procs?.[0];
    // The first process of a container hears only what it has asked to hear: a server does, a shell or a sleep does not.
    if (signal !== 9 && signal !== 1 && (main?.sites?.length || main?.trap !== undefined)) yield { end: main.sites ? 0 : -1, signal };
    return 0;
  },
  *nginx(args, io) {
    const say = (text: string) => { const at = new Date(this.now).toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '/'); io.err(`${at} [emerg] 1#1: ${text}\nnginx: [emerg] ${text}\n`); };
    const conf = nginxConf(this), told = args.includes('-t'), how = args[args.indexOf('-s') + 1], main = this.box.procs?.find(proc => proc.sites);
    if (args.includes('-v') || args.includes('-V')) { io.err(`nginx version: nginx/${versionOf(this.c.image)}\n`); return 0; }
    if (typeof conf === 'string') { io.err(`${told ? '' : `${new Date(this.now).toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '/')} [emerg] 1#1: ${conf}\n`}nginx: [emerg] ${conf}\n${told ? 'nginx: configuration file /etc/nginx/nginx.conf test failed\n' : ''}`); return 1; }
    if (told) { io.err('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n'); return 0; }
    if (args.includes('-s')) { if (!main) { io.err('nginx: [error] open() "/run/nginx.pid" failed (2: No such file or directory)\n'); return 1; } if (how === 'reload') main.sites = conf; else yield { end: 0, signal: 15 }; return 0; }
    // It asks five times for a port that another has.
    const taken = conf.find(site => this.taken(site.port));
    if (taken) { for (let n = 0; n < 5; n++) { say(`bind() to 0.0.0.0:${taken.port} failed (98: Address already in use)`); yield { sleep: 0.5 }; } say('still could not bind()'); return 1; }
    if (args.join(' ').replace(/['"]/g, '').includes('daemon off')) { yield { sites: conf }; return 0; }
    yield { sites: conf, behind: true }; return 0;
  },
  *httpd(args, io, proc, name) {
    if (imageName(this.c.image) === 'busybox' || (this.busy && imageName(this.c.image) !== 'httpd')) { const { on, set } = split(args, 'ph'), site: Site = { port: Number((set.p ?? '80').replace(/^.*:/, '')), root: clean(set.h ?? '.', proc.cwd), by: 'busybox' }; yield on.has('f') ? { sites: [site] } : { sites: [site], behind: true }; return 0; }
    const text = this.files.has('/usr/local/apache2/conf/httpd.conf') ? this.files.read('/usr/local/apache2/conf/httpd.conf') : '', site: Site = { port: Number(/^\s*Listen\s+(?:\S*:)?(\d+)/m.exec(text)?.[1] ?? 80), root: /^\s*DocumentRoot\s+"?([^"\n]+)/m.exec(text)?.[1] ?? '/usr/local/apache2/htdocs', by: 'Apache' };
    if (this.taken(site.port)) { io.err(`${['[::]', '0.0.0.0'].map(host => `(98)Address already in use: AH00072: make_sock: could not bind to address ${host}:${site.port}\n`).join('')}no listening sockets available, shutting down\nAH00015: Unable to open logs\n`); return 1; }
    yield name === 'httpd-foreground' || args.includes('FOREGROUND') || args.includes('-DFOREGROUND') ? { sites: [site] } : { sites: [site], behind: true }; return 0;
  },
  *entrypoint(_, io) { const { serve } = imageOf(this.c.image)?.image ?? {}; if (serve && this.taken(serve.port)) { io.err(imageName(this.c.image) === 'redis' ? `# Warning: Could not create server TCP listening socket *:${serve.port}: bind: Address already in use\n# Failed listening on port ${serve.port} (tcp), aborting.\n` : `listen tcp :${serve.port}: bind: address already in use\n`); return 1; } yield { sites: serve ? [{ port: serve.port, own: true, by: 'own' }] : [] }; return 0; },
  'redis-cli': (args, io) => { io.out(/ping/i.test(args.at(-1) ?? '') ? 'PONG\n' : 'OK\n'); return 0; },
  // nginx's and redis' own way in only starts what it is told to.
  *'docker-entrypoint.sh'(args, io, proc) { return args.length ? yield* this.invoke(args, proc, io) : 0; },
};
Object.assign(TOOLS, { 'redis-server': TOOLS.entrypoint, pidof: TOOLS.pgrep, ash: TOOLS.sh, dash: TOOLS.sh, bash: TOOLS.sh, mv: TOOLS.cp, '[': TOOLS.test, printenv: TOOLS.env, egrep: TOOLS.grep, fgrep: TOOLS.grep, 'httpd-foreground': TOOLS.httpd, realpath: function (this: Runner, args, io, proc) { return TOOLS.readlink.call(this, ['-f', ...args], io, proc, 'readlink'); } } satisfies Record<string, Tool>);

const versionOf = (image: string) => { const tag = /:([\d.]+)/.exec(taggedOf(image))?.[1]; return !tag ? '1.29.0' : /^\d+\.\d+$/.test(tag) ? `${tag}.0` : tag; };
// What nginx reads out of its files: where it listens and what stands there, or what is wrong with them.
const DIRECTIVES = new Set('user worker_processes error_log pid events worker_connections http include default_type access_log sendfile keepalive_timeout server listen server_name location root alias index error_page return try_files add_header proxy_pass proxy_set_header rewrite log_format gzip gzip_types client_max_body_size upstream autoindex expires tcp_nopush tcp_nodelay types charset resolver deny allow set if server_tokens proxy_http_version stub_status auth_basic auth_basic_user_file proxy_read_timeout proxy_connect_timeout ssl_certificate ssl_certificate_key ssl_protocols ssl_ciphers daemon'.split(' '));
interface Block { words: string[]; inner?: Block[] }
function nginxConf(r: Runner): Site[] | string {
  const { files } = r;
  const load = (path: string): Block[] | string => {
    let text: string;
    try { text = files.read(path); } catch (error) { if (!(error instanceof Trouble)) throw error; return `open() "${path}" failed (${error.message === 'Permission denied' ? '13: Permission denied' : '2: No such file or directory'})`; }
    const stack: Block[][] = [[]];
    let words: string[] = [], line = 1;
    for (const m of text.matchAll(/\n|#[^\n]*|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|[{};]|[^\s{};"']+/g)) {
      const token = m[0], here = stack.at(-1)!, types = stack.length > 1 && stack.at(-2)!.at(-1)?.words[0] === 'types';
      if (token === '\n') { line++; continue; }
      if (token[0] === '#') continue;
      if (token === '}') { if (words.length) return `unexpected "}" in ${path}:${line}`; if (stack.length === 1) return `unexpected "}" in ${path}:${line}`; stack.pop(); continue; }
      if (token === ';' || token === '{') {
        if (!words.length) return `unexpected "${token}" in ${path}:${line}`;
        if (!types && !DIRECTIVES.has(words[0])) return `unknown directive "${words[0]}" in ${path}:${line}`;
        if (token === '{' && /^(listen|root|index|server_name|return|include)$/.test(words[0])) return `directive "${words[0]}" is not terminated by ";" in ${path}:${line}`;
        const block: Block = { words };
        here.push(block); words = [];
        if (token === '{') { block.inner = []; stack.push(block.inner); }
        else if (block.words[0] === 'include') { here.pop(); const pattern = clean(block.words[1], '/etc/nginx'), names = hasGlob(pattern) ? (files.has(clean(`${pattern}/..`)) ? files.list(clean(`${pattern}/..`)).filter(name => globRegex(lastOf(pattern)).test(name)).map(name => clean(`${pattern}/../${name}`)) : []) : [pattern]; for (const name of names) { const more = load(name); if (typeof more === 'string') return more; here.push(...more); } }
        continue;
      }
      words.push(m[1] ?? m[2] ?? token); if (token.includes('\n')) line += token.split('\n').length - 1;
    }
    return stack.length > 1 || words.length ? `unexpected end of file, expecting ${words.length ? '";" or "}"' : '"}"'} in ${path}:${line}` : stack[0];
  };
  const top = load('/etc/nginx/nginx.conf');
  if (typeof top === 'string') return top;
  const http = top.find(one => one.words[0] === 'http')?.inner ?? [], get = (list: Block[], name: string) => list.find(one => one.words[0] === name)?.words;
  const say = (list: Block[]) => { const words = get(list, 'return'); return words ? /^\d+$/.test(words[1]) ? { code: Number(words[1]), say: escapes(words[2] ?? '') } : { say: '', code: 302 } : {}; };
  // A server listens on 80 when it says nothing, and at every address when it says only a port.
  const ears = (list: Block[]) => { const said = list.filter(one => one.words[0] === 'listen').map(one => one.words[1] ?? '80'), all = (said.length ? said : ['80']).map(one => ({ port: Number(/(?:^|:)(\d+)$/.exec(one)?.[1] ?? 80), ...(/^(127\.|localhost|\[::1\])/.test(one) && { only: true as const }) })); return all.filter((one, i) => !all.some((other, j) => other.port === one.port && (one.only && !other.only || j < i && one.only === other.only))); };
  return http.filter(one => one.words[0] === 'server').flatMap(({ inner = [] }) => ears(inner).map(ear => ({ ...ear, root: get(inner, 'root')?.[1] ?? get(http, 'root')?.[1] ?? '/etc/nginx/html', by: 'nginx', places: [
    ...inner.filter(one => one.words[0] === 'location' && !/^[~=]/.test(one.words[1])).map(one => ({ path: one.words.at(-1)!, root: get(one.inner ?? [], 'root')?.[1], alias: get(one.inner ?? [], 'alias')?.[1], ...say(one.inner ?? []) })).sort((a, b) => b.path.length - a.path.length), ...(get(inner, 'return') ? [{ path: '/', ...say(inner) }] : [])] })));
}
// What a pod answers on a port, asked from inside it or by the kubelet: any of its containers, since they share an address.
export function answer(k: Cluster, pod: Thing, port: number, path = '/', at = k.at, inner = false): { status: number; page: string } | null {
  for (const [c, box] of boxesOf(pod)) {
    const site = box?.state === 'running' ? box.procs?.flatMap(proc => proc.sites ?? []).find(one => one.port === port && (inner || !one.only)) : undefined, env = (name: string) => box?.env?.find(([key]) => key === name)?.[1];
    if (!box || !site || at < box.since + Number(env('START_DELAY') ?? 0) * 1000) continue;
    const ask = path.replace(/[?#].*$/, '');
    if (site.own) { const { image, tag } = imageOf(c.image)!, status = image.serve!.answer?.(ask, { env, up: (at - box.since) / 1000, tag }) ?? 200; return { status, page: status === 200 ? image.serve!.page(pod, tag) : `${status} ${REASONS[status] ?? ''}\n` }; }
    const place = site.places?.find(one => ask.startsWith(one.path)), files = filesOf(k, pod, c, box), bad = (status: number) => ({ status, page: (site.by === 'nginx' ? (text: string) => text.replace(/\n/g, '\r\n') : (text: string) => text)(`<html>\n<head><title>${status} ${REASONS[status]}</title></head>\n<body>\n<center><h1>${status} ${REASONS[status]}</h1></center>\n${site.by === 'nginx' ? `<hr><center>nginx/${versionOf(c.image)}</center>\n` : ''}</body>\n</html>\n`) });
    if (place?.say !== undefined) return { status: place.code ?? 200, page: place.say };
    if (site.by === 'nginx') { files.uid = files.uid || 101; files.groups = [101, ...files.groups.filter(Boolean)]; }
    const file = clean(place?.alias ? `${place.alias}/${ask.slice(place.path.length)}` : `${place?.root ?? site.root}/${ask}`);
    try {
      if (files.get(file).t !== 'd') return { status: 200, page: files.read(file) };
      if (!files.has(`${file}/index.html`)) return site.by === 'nginx' ? bad(403) : site.by === 'busybox' ? bad(404) : { status: 200, page: `<html><head><title>Index of ${ask}</title></head><body><h1>Index of ${ask}</h1><ul>${files.list(file).map(name => `<li>${name}</li>`).join('')}</ul></body></html>\n` };
      return { status: 200, page: files.read(`${file}/index.html`) };
    } catch (error) { if (!(error instanceof Trouble)) throw error; return bad(error.message === 'Permission denied' ? 403 : 404); }
  }
  return null;
}
export const boxesOf = (pod: Thing): [Container, Box | undefined][] => [...(pod.spec.initContainers ?? []).map((c, i): [Container, Box | undefined] => [c, pod.run?.init?.[i]]), ...pod.spec.containers.map((c, i): [Container, Box | undefined] => [c, pod.run?.containers[i]])];

// The container's own command
const USUAL: Record<string, string[]> = { nginx: ['/docker-entrypoint.sh', 'nginx', '-g', 'daemon off;'], httpd: ['httpd-foreground'], redis: ['docker-entrypoint.sh', 'redis-server'], busybox: ['sh'] };
export function wordsOf(_: Cluster, __: Thing, c: Container, env: [string, string][]): string[] {
  const pushed = pushedOf(c.image), fill_ = (word: unknown) => String(word).replace(/\$\((\w+)\)/g, (all, key: string) => env.find(([name]) => name === key)?.[1] ?? all);
  // command stands for ENTRYPOINT and does away with CMD, args for CMD alone.
  if (pushed) { const { entry, cmd } = pushed.words, words = (c.command?.length ? [...c.command, ...(c.args ?? [])] : [...entry, ...(c.args?.length ? c.args : cmd)]).map(fill_), file = !words[0]?.includes('/') && pushed.puts.findLast(put => put.b === undefined || put.d.startsWith('#!') ? put.m & 0o111 && put.t === 'f' && put.p.endsWith(`bin/${words[0]}`) : false); return file ? [file.p, ...words.slice(1)] : words; }
  const usual = USUAL[imageName(c.image)] ?? (imageOf(c.image)?.image.exits ? ['sh'] : ['/usr/local/bin/entrypoint']), entry = usual.length > 1 || lastOf(usual[0]) === 'entrypoint' ? usual.slice(0, 1) : [], fill = (word: unknown) => String(word).replace(/\$\((\w+)\)/g, (all, key: string) => env.find(([name]) => name === key)?.[1] ?? all);
  return (c.command?.length ? [...c.command, ...(c.args ?? [])] : c.args?.length ? [...entry, ...c.args] : usual).map(fill);
}
const quoted = (words: string[]) => words.map(word => `'${word.replace(/'/g, "'\\''")}'`).join(' ');
const newProc = (src: string, args: string[], at: number, cwd: string, env: [string, string][]): Proc => ({ src, args, pc: 0, at, status: 0, cwd, vars: Object.fromEntries(env), shown: env.map(([name]) => name), lists: {}, to: [] });
// The variables a container is started with.
function environment(k: Cluster, pod: Thing, c: Container): [string, string][] {
  const { user } = whoIs(pod, c), { env } = envOf(k, pod, c);
  const own = new Map<string, string>([...(pushedOf(c.image)?.env ?? []), ['PATH', '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], ['HOSTNAME', pod.metadata.name], ['KUBERNETES_SERVICE_HOST', '10.96.0.1'], ['KUBERNETES_SERVICE_PORT', '443']]);
  // $(NAME) in a value stands for one given before it.
  for (const [name, value] of env) own.set(name, value.replace(/\$\((\w+)\)/g, (all, key: string) => own.get(key) ?? all));
  if (!own.has('HOME')) own.set('HOME', user ? '/' : '/root');
  return [...own];
}
const placeOf = (c: Container) => (c as unknown as { workingDir?: string }).workingDir ?? pushedOf(c.image)?.dir ?? ({ httpd: '/usr/local/apache2', redis: '/data' }[imageName(c.image)] ?? '/');
// Why the runtime cannot start a program in a container, in its words, or null; and the script that stands for it.
function programOf(r: Runner, words: string[], cwd: string): { fault: string } | { src: string; args: string[]; strict: boolean; shell: string } {
  const [name, ...args] = words, short = lastOf(name), at = args.findIndex(one => /^-\w*c\w*$/.test(one));
  if (!knows(r.c.image, name)) {
    const file = name.includes('/') ? r.files.has(clean(name, cwd)) : null;
    if (!file) return { fault: name.includes('/') ? `exec: "${name}": stat ${name}: no such file or directory` : `exec: "${name}": executable file not found in $PATH` };
    if (file.t === 'd') return { fault: `exec: "${name}": is a directory` };
    if (!(file.m & 0o111)) return { fault: `exec: "${name}": permission denied` };
    return { src: r.files.read(clean(name, cwd)), args, strict: false, shell: 'sh' };
  }
  if (/^(ba|da|a)?sh$/.test(short) && at >= 0) return { src: args[at + 1] ?? '', args: args.slice(at + 3), strict: args.slice(0, at + 1).some(one => /^-\w*e/.test(one)), shell: short };
  if (/^(ba|da|a)?sh$/.test(short) && args.some(one => one[0] !== '-')) { const [file, ...rest] = args.filter(one => one[0] !== '-' || one === '-'), text = r.files.has(clean(file, cwd)); if (text?.t === 'f') return { src: r.files.read(clean(file, cwd)), args: rest, strict: args.some(one => /^-\w*e/.test(one)), shell: short }; }
  return { src: quoted(words), args: [], strict: false, shell: 'sh' };
}
const MOST = 3000;
// Lines into a container's log.
function logTo(box: Box, at: number, text: string, err = false) {
  const begun = err ? 'partErr' : 'part', lines = ((box[begun] ?? '') + text).split('\n');
  box[begun] = lines.pop() || undefined;
  for (const line of lines) box.log.push({ at, text: line, ...(err && { err }) });
  if (box.log.length > MOST) box.log.splice(0, box.log.length - MOST);
}
// Begins a container's command: the runtime's words when it cannot be started.
export function begin(k: Cluster, pod: Thing, c: Container, box: Box): string | null {
  box.env = environment(k, pod, c); box.log = []; delete box.part; delete box.partErr; delete box.procs; delete box.until; delete box.code;
  const wrong = unpack(k, pod, c, box);
  if (wrong) return wrong;
  const cwd = placeOf(c), { files } = new Runner(k, pod, c, box, k.at, () => {});
  if (!files.has(cwd)) { files.uid = 0; files.mounts = files.mounts.map(one => ({ ...one, ro: false })); files.mkdirp(cwd); }
  const it = programOf(new Runner(k, pod, c, box, k.at, () => {}), wordsOf(k, pod, c, box.env), cwd);
  if ('fault' in it) return it.fault;
  box.procs = [{ ...newProc(it.src, it.args, k.at, cwd, box.env), ...(it.strict && { strict: true as const }) }];
  box.shell = it.shell;
  go(k, pod, c, box);
  return null;
}
// Brings a container's command to the present. Its end shows in `until` and `code`.
export function go(k: Cluster, pod: Thing, c: Container, box: Box) {
  if (box.state === 'terminated' || !box.procs?.some(proc => !proc.done && (proc.follow || (!proc.stuck && proc.at <= k.at)))) return;
  for (let i = 0; i < box.procs.length && !(box.procs[0].done); i++) if (!box.procs[i].done) pursue(k, pod, c, box, box.procs[i]);
  const [main] = box.procs;
  if (main.done && box.until === undefined) { for (const err of [false, true]) if (box[err ? 'partErr' : 'part']) logTo(box, main.at, '\n', err); box.until = main.at; box.code = main.status; }
}
function pursue(k: Cluster, pod: Thing, c: Container, box: Box, proc: Proc) {
  const log = (text: string) => logTo(box, proc.at, text), fault = (text: string) => logTo(box, proc.at, text, true), io: Io = { in: { text: '', pos: 0 }, out: log, err: fault }, r = new Runner(k, pod, c, box, proc.at, (text, err) => logTo(box, proc.at, text, err));
  r.shell = box.shell ?? 'sh';
  if (proc.follow) { const at = Math.max(proc.at, k.at), text = r.files.has(proc.follow.path) ? r.files.read(proc.follow.path) : ''; if (text.length < proc.follow.seen) proc.follow.seen = 0; if (text.length > proc.follow.seen) { logTo(box, at, text.slice(proc.follow.seen)); proc.follow.seen = text.length; } proc.at = at; return; }
  if (proc.stuck) return;
  let code: Op[];
  try { code = compile(proc.src); } catch (error) { if (!(error instanceof SyntaxFault)) throw error; fault(`${r.me}${r.busy ? 'syntax error' : 'Syntax error'}: ${bare(error)}\n`); proc.status = 2; proc.done = true; return; }
  for (let n = 0; proc.at <= k.at && !proc.done && !proc.stuck; ) {
    if (proc.pc >= code.length) { proc.done = true; return; }
    r.now = proc.at; r.steps = 0;
    const was = proc.at, step = r.one(code, proc, io);
    let wait = 0;
    try {
      for (let got = step.next(); ;) {
        if (got.done) { proc.at += wait; break; }
        const ask = got.value;
        let reply: number | null = null;
        // A loop that hardly rests (one that makes load) goes round a few times a second; more would show nothing more.
        if ('sleep' in ask) { wait += Math.max(ask.sleep * 1000, ask.sleep ? 150 : 0); r.now = proc.at + wait; }
        else if ('call' in ask) { const now = outside(k, pod, c, box, ask.call, ask.args, ask.io); if (now) { reply = now.status; wait += Math.max(now.took * 1000, 100); } }
        else if ('sites' in ask) { if (ask.behind) box.procs!.push({ ...newProc('', [], proc.at, '/', []), stuck: true, sites: ask.sites }); else { proc.sites = ask.sites; proc.stuck = true; for (const line of imageOf(c.image)?.image.log?.(imageOf(c.image)!.tag) ?? []) (/^(nginx|httpd)$/.test(imageName(c.image)) && !line.startsWith('/') ? fault : log)(`${line}\n`); return; } }
        else if ('follow' in ask) { proc.follow = { path: ask.follow, seen: ask.seen }; return; }
        else if ('hang' in ask) { proc.stuck = true; return; }
        got = step.next(reply);
      }
    } catch (error) { if (!(error instanceof Leave)) throw error; proc.at += wait; proc.status = error.status; proc.done = true; return; }
    // One that never sleeps gets no further than this at a time.
    if (proc.at === was) { if (++n > MANY / 10) { proc.at = k.at + 500; return; } } else n = 0;
  }
}
// Whether it ends when asked to (TERM): a server and a shell with a trap do.
export const hears = (box: Box | undefined) => !!box?.procs?.[0] && (box.procs[0].sites !== undefined || box.procs[0].trap !== undefined);

// The programs that ask the cluster, as far as they are not given by another family (INSIDE in ./kubectl.ts). `took`: the seconds that they waited.
export function outside(k: Cluster, pod: Thing, c: Container, box: Box, name: string, args: string[], io: Io): { status: number; took: number } | null {
  const got = network(k, pod, name, args, c.image);
  if (!got) return null;
  if (got.asked) (box.busy ??= {})[got.asked] = k.at;
  io.err(got.err);
  if (got.into && got.into.path !== '/dev/null') { try { filesOf(k, pod, c, box).write(clean(got.into.path, placeOf(c)), got.into.text); } catch (error) { if (!(error instanceof Trouble)) throw error; io.err(name === 'curl' ? `curl: (23) client returned ERROR on write, was ${got.into.text.length}, wrote 0\n` : `wget: can't open '${got.into.path}': ${error.message}\n`); return { status: name === 'curl' ? 23 : 1, took: got.took }; } }
  io.out(got.out);
  return { status: got.status, took: got.took };
}

// A command in a container that runs, at once: for probes and hooks. `took`: how many seconds it slept or waited.
export function runIn(k: Cluster, pod: Thing, c: Container, box: Box, words: string[]): { status: number; out: string; took: number } {
  let text = '', took = 0;
  const io: Io = { in: { text: '', pos: 0 }, out: more => { text += more; }, err: more => { text += more; } }, r = new Runner(k, pod, c, box, k.at, (more, err) => logTo(box, k.at, more, err)), run = execute(r, words, io);
  if ('fault' in run) return { status: 126, out: run.fault, took };
  for (let got = run.steps.next(); ;) {
    if (got.done) return { status: got.value, out: text, took };
    const ask = got.value;
    let reply: number | null = null;
    if ('sleep' in ask) { took += ask.sleep; if (took > 3600) return { status: 137, out: text, took }; }
    else if ('call' in ask) { const now = outside(k, pod, c, box, ask.call, ask.args, ask.io); if (now) { reply = now.status; took += now.took; } }
    else if ('end' in ask) end(k, box, ask.end);
    else if (!('sites' in ask)) return { status: 137, out: text, took: 3600 };
    got = run.steps.next(reply);
  }
}
const end = (k: Cluster, box: Box, code: number) => { const main = box.procs?.[0]; if (!main) return; if (code < 0) { const run: Proc = { ...main, src: main.trap!, pc: 0, lists: {}, to: [], at: k.at }; delete run.trap; delete run.stuck; box.procs = [run]; return; } box.until = k.at; box.code = code; main.done = true; };
function execute(r: Runner, words: string[], io: Io): { fault: string } | { steps: Going<number> } {
  const env = r.box.env ??= environment(r.k, r.pod, r.c), cwd = placeOf(r.c), it = programOf(r, words, r.files.has(cwd) ? cwd : '/');
  if ('fault' in it) return it;
  r.shell = it.shell;
  return { steps: r.apart(it.src, it.args, newProc('', [], r.k.at, r.files.has(cwd) ? cwd : '/', env), io, it.strict) };
}

// `kubectl exec`: with real waiting. `call` runs the programs that ask the cluster (./kubectl.ts); null: it has no such one. `wait` lets time pass, and says whether
// the container is still the same one.
// Ctrl+C, typed while something runs in the container.
export class Interrupted extends Error {}
export interface Outer { call(name: string, args: string[], io: Io): Promise<number | null>; wait(seconds: number): Promise<boolean>; fault(words: string): number }
export async function session(k: Cluster, pod: Thing, c: Container, box: Box, words: string[], io: Io, outer: Outer, ask?: (prompt: string) => Promise<string | null>): Promise<number> {
  const r = new Runner(k, pod, c, box, k.at, (more, err) => logTo(box, k.at, more, err));
  const drive = async (run: Going<number | void>): Promise<number> => {
    for (let got = run.next(); ;) {
      if (got.done) return got.value ?? 0;
      const want = got.value;
      let reply: number | null = null;
      r.steps = 'sleep' in want ? 0 : r.steps;
      if ('sleep' in want) { if (!await outer.wait(want.sleep)) return 137; r.now = k.at; }
      else if ('call' in want) { reply = await outer.call(want.call, want.args, want.io); r.now = k.at; }
      else if ('sites' in want) { box.procs?.push({ ...newProc('', [], k.at, '/', []), stuck: true, sites: want.sites }); if (!want.behind) for (;;) if (!await outer.wait(1)) return 137; }
      else if ('follow' in want) for (let { seen } = want; ;) { if (!await outer.wait(0.5)) return 137; const text = r.files.has(want.follow) ? r.files.read(want.follow) : ''; if (text.length < seen) seen = 0; io.out(text.slice(seen)); seen = text.length; }
      else if ('end' in want) { end(k, box, want.end); await outer.wait(0.6); return 137; }
      else return 130;
      got = run.next(reply);
    }
  };
  const [name] = words;
  if (!ask || !knows(c.image, name) || !/^(ba|da|a)?sh$/.test(lastOf(name)) || words.length > 1) { const run = execute(r, words, io); return 'fault' in run ? outer.fault(run.fault) : drive(run.steps); }
  // A shell to type in.
  const env = box.env ??= environment(k, pod, c), proc = newProc('', [], k.at, r.files.has(placeOf(c)) ? placeOf(c) : '/', env), { user } = whoIs(pod, c), mark = user ? '$' : '#';
  r.shell = lastOf(name);
  const prompt = () => r.busy ? `${proc.cwd === proc.vars.HOME && proc.cwd !== '/' ? '~' : proc.cwd} ${mark} ` : r.shell === 'bash' ? `${user ? 'I have no name!' : 'root'}@${pod.metadata.name}:${proc.cwd === proc.vars.HOME ? '~' : proc.cwd}${mark} ` : `${mark} `;
  for (let text = ''; ;) {
    const line = await ask(text ? '> ' : prompt());
    if (line === null) return proc.status;
    if (line === '\x03') { text = ''; proc.status = 130; continue; }
    text += text ? `\n${line}` : line;
    if (!text.trim()) { text = ''; continue; }
    // By its number: a debug container works on a view of the pod (./access.ts).
    if (!k.things.some(t => t.metadata.uid === pod.metadata.uid) || box.state !== 'running') return 137;
    let code: Op[];
    try { code = steps(parse(text, undefined, { dash: r.shell !== 'bash' })); } catch (error) { if (!(error instanceof SyntaxFault)) throw error; if (error.incomplete) continue; io.err(`${r.me}${r.busy ? 'syntax error' : 'Syntax error'}: ${bare(error)}\n`); proc.status = 2; text = ''; continue; }
    text = ''; proc.pc = 0; proc.lists = {}; proc.to = []; r.now = k.at; r.steps = 0;
    try { const status = await drive(r.script(code, proc, io)); if (status === 137) return status; } catch (error) { if (error instanceof Leave) return error.status; if (!(error instanceof Interrupted)) throw error; io.out('\n'); proc.status = 130; }
  }
}
