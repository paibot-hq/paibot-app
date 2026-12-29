// sed: the script is read as GNU sed reads it (its errors count characters the same way), then run line by line.
import type { Ctx } from '../shell.ts';
import { basename, dirname, FsError, joinPath } from '../vfs.ts';
import { numbered, posixRegex, RegexError, type PosixRegExp } from '../regex.ts';
import { bin, inC, isStdin, options, readFile, textPrograms, write } from './text-lib.ts';

type Address = { t: 'line'; n: number } | { t: 'last' } | { t: 'step'; first: number; step: number } | { t: 'plus' | 'multiple'; n: number } | { t: 'zero' } | { t: 'regex'; re: PosixRegExp | null };
interface Replacement { group?: number; text?: string; shift?: 'U' | 'L' | 'E' | 'u' | 'l' }
interface Command {
  c: string; from?: Address; to?: Address; not: boolean;
  // While a range is on: the line it ends at, or null while it waits for its second pattern.
  on: boolean; end: number | null;
  text?: string; file?: string; label?: string; jump: number; n?: number;
  re?: PosixRegExp | null; by?: Replacement[]; global?: boolean; print?: boolean; nth?: number;
  map?: Map<string, string>;
}
class SedError extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

class Parser {
  // Where each -e or -f begins in the whole text, and its name.
  text: string; parts: { at: number; name: string; file: boolean }[]; extended: boolean; asciiRanges: boolean;
  i = 0; out: Command[] = []; blocks: { index: number; part: number }[] = []; labels = new Map<string, number>();
  constructor(sources: { text: string; name: string; file: boolean }[], extended: boolean, asciiRanges: boolean) {
    this.asciiRanges = asciiRanges; this.text = ''; this.parts = []; this.extended = extended;
    for (const { text, name, file } of sources) { if (this.parts.length) this.text += '\n'; this.parts.push({ at: this.text.length, name, file }); this.text += text; }
  }
  part(at = this.i) { return this.parts.findLast(part => part.at <= Math.max(0, at - 1)) ?? this.parts[0]; }
  fail(message: string, at = this.i, char?: number): never {
    const part = this.part(at), where = part.file ? `file ${part.name} line ${this.text.slice(part.at, at).split('\n').length}:` : `${part.name}, char ${char ?? Math.min(at, this.text.length) - part.at}:`;
    throw new SedError(`${where} ${message}`);
  }
  next(): string { return this.text[this.i++] ?? ''; }
  space(pattern = /[ \t]/) { while (this.i < this.text.length && pattern.test(this.text[this.i])) this.i++; }
  number(): number | null { const m = /^\d+/.exec(this.text.slice(this.i)); if (!m) return null; this.i += m[0].length; return Number(m[0]); }
  // Up to an unquoted delimiter. \n stays as it is, \delimiter becomes the delimiter itself.
  until(delimiter: string, regex: boolean): string | null {
    let out = '';
    for (;;) {
      const c = this.next();
      if (c === '' ) { this.i = this.text.length; return null; }
      if (c === delimiter) return out;
      if (c === '\n' && regex) return null;
      // A delimiter inside [ ] does not end it.
      if (c === '[' && regex) {
        const m = /^\^?\]?(?:\[:[a-z]*:\]|\[[.=][^\]]*\]|[^\]\n])*\]/.exec(this.text.slice(this.i));
        if (!m) { this.i = this.text.length; return null; }
        out += c + m[0]; this.i += m[0].length;
        continue;
      }
      if (c === '\\') {
        const d = this.next();
        if (d === '') { this.i = this.text.length; return null; }
out += d === delimiter && d !== 'n' ? !regex && d === '&' ? '\\&' : d : `\\${d}`;
      } else out += c;
    }
  }
  regex(source: string, flags: string): PosixRegExp | null {
    if (source === '') return null;
    try { return posixRegex(source, { sed: true, extended: this.extended, asciiRanges: this.asciiRanges, global: true, ignoreCase: /i/i.test(flags), multiline: /m/i.test(flags) }); } catch (error) {
      if (!(error instanceof RegexError)) throw error;
      if (error.message.startsWith('character class syntax')) throw new SedError(error.message, 4);
      return this.fail(error.message);
    }
  }
  address(): Address | null {
    const n = this.number();
    if (n !== null) {
      this.space();
      if (this.text[this.i] !== '~') return n === 0 ? { t: 'zero' } : { t: 'line', n };
      this.i++; this.space();
      const step = this.number() ?? 0;
      return step === 0 ? { t: 'line', n } : { t: 'step', first: n, step };
    }
    const c = this.text[this.i];
    if (c === '$') { this.i++; return { t: 'last' }; }
    if (c !== '/' && c !== '\\') return null;
    this.i++;
    const delimiter = c === '/' ? c : this.next(), source = this.until(delimiter, true);
    if (source === null) this.fail('unterminated address regex');
    let flags = '';
    while (/[IM]/.test(this.text[this.i] ?? '')) flags += this.next();
    return { t: 'regex', re: this.regex(source!, flags) };
  }
  // After a command that takes nothing more: spaces, then ; or a new line, or a } that closes the block.
  end() {
    this.space();
    const c = this.text[this.i];
    if (c === '}' || c === '#') return;
    this.i++;
    if (c !== undefined && c !== ';' && c !== '\n') this.fail('extra characters after command');
  }
  word(pattern: RegExp): string { let out = ''; while (this.i < this.text.length && !pattern.test(this.text[this.i])) out += this.next(); return out; }
  // The text of a, i and c.
  body(): string {
    this.space();
    if (this.i >= this.text.length) this.fail(`expected \\ after \`a', \`c' or \`i'`);
    if (this.text[this.i] === '\\') { this.i++; this.space(); if (this.text[this.i] === '\n') this.i++; else if (this.i < this.text.length && /[ \t]/.test(this.text[this.i - 1])) { while (/[ \t]/.test(this.text[this.i - 1])) this.i--; } }
    if (this.i >= this.text.length) return '';
    let out = '';
    for (;;) {
      const d = this.next();
      if (d === '' || d === '\n') break;
      if (d !== '\\') { out += d; continue; }
      const e = this.next();
      if (e === '') break;
      const n = numbered(`\\${this.text.slice(this.i - 1)}`);
      if (n) { out += n[0]; this.i += n[1] - 2; } else out += ({ t: '\t', a: '\u0007', f: '\f', v: '\v', n: '\n', r: '\r' } as Record<string, string>)[e] ?? e;
    }
    return `${out}\n`;
  }
  replacement(source: string, re: PosixRegExp | null): Replacement[] {
    const out: Replacement[] = [];
    let text = '';
    const add = (item: Replacement) => { if (text) out.push({ text }); text = ''; out.push(item); };
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === '&') { add({ group: 0 }); continue; }
      if (c !== '\\') { text += c; continue; }
      const n = numbered(source.slice(i));
      if (n) { text += n[0]; i += n[1] - 1; continue; }
      const d = source[++i];
      if (/\d/.test(d)) { if (re && Number(d) > re.groups) this.fail(`invalid reference \\${d} on \`s' command's RHS`); add({ group: Number(d) }); } else if ('ULEul'.includes(d)) add({ shift: d as 'U' });
      else text += ({ n: '\n', t: '\t', a: '\u0007', f: '\f', v: '\v', r: '\r' } as Record<string, string>)[d] ?? d;
    }
    if (text) out.push({ text });
    return out;
  }
  parse(): Command[] {
    for (;;) {
      this.space(/[\s;]/);
      if (this.i >= this.text.length) break;
      if (this.text[this.i] === '#') { this.word(/\n/); continue; }
      const command: Command = { c: '', not: false, on: false, end: null, jump: -1 };
      const from = this.address();
      if (from) {
        command.from = from;
        this.space();
        if (this.text[this.i] === ',') {
          this.i++; this.space();
          const sign = this.text[this.i];
          if (sign === '+' || sign === '~') { this.i++; const n = this.number(); if (n === null) this.fail("unexpected `,'"); command.to = { t: sign === '+' ? 'plus' : 'multiple', n: n! }; } else {
            const to = this.address();
            if (!to) this.fail("unexpected `,'");
            command.to = to!.t === 'zero' ? { t: 'line', n: 0 } : to!;
          }
        }
        if (from.t === 'zero' && command.to?.t !== 'regex') this.fail('invalid usage of line address 0', this.i + 1);
        if (from.t === 'zero') command.on = true;
      }
      this.space();
      if (this.text[this.i] === '!') { command.not = true; this.i++; this.space(); if (this.text[this.i] === '!') { this.i++; this.fail("multiple `!'s"); } }
      if (this.i >= this.text.length) this.fail('missing command');
      const c = command.c = this.next();
      const addressed = (many = true) => { if (command.from && !many) this.fail(`${c === ':' ? ': doesn\'t want any addresses' : c === '}' ? "} doesn't want any addresses" : `command only uses one address`}`); };
      switch (c) {
        case '{': this.blocks.push({ index: this.out.length, part: this.i }); break;
        case '}': {
          const block = this.blocks.pop();
          if (!block) this.fail("unexpected `}'");
          addressed(false);
          this.out[block!.index].jump = this.out.length;
          this.end();
          break;
        }
        case '=': case 'd': case 'D': case 'F': case 'g': case 'G': case 'h': case 'H': case 'n': case 'N': case 'p': case 'P': case 'x': case 'z': this.end(); break;
        case 'q': case 'Q': if (command.to) this.fail('command only uses one address'); this.space(); command.n = this.number() ?? 0; this.end(); break;
        case 'l': case 'L': this.space(); command.n = this.number() ?? undefined; this.end(); break;
        case 'a': case 'i': case 'c': command.text = this.body(); break;
        case ':': {
          addressed(false);
          this.space();
          const label = this.word(/[\s;]/);
          if (!label) this.fail('":" lacks a label');
          this.labels.set(label, this.out.length);
          break;
        }
        case 'b': case 't': case 'T': this.space(); command.label = this.word(/[\s;]/); break;
        case 'r': case 'R': case 'w': case 'W': this.space(); command.file = this.word(/\n/); if (!command.file) this.fail('missing filename in r/R/w/W commands'); break;
        case 'e': case 'v': if (c === 'v') { this.word(/\n/); continue; } throw new SedError('e: このコマンドは練習用の環境では使えません', 2);
        case 's': this.substitute(command); break;
        case 'y': {
          const delimiter = this.next(), read = () => { const text = this.until(delimiter, false); if (text === null) this.fail("unterminated `y' command"); return [...text!.replace(/\\([\s\S])/g, (whole, d: string) => d === 'n' ? '\n' : d === 't' ? '\t' : d === '\\' ? '\\' : whole)]; };
          const from_ = read(), to = read();
          if (from_.length !== to.length) this.fail("strings for `y' command are different lengths", this.i + 1);
          command.map = new Map(from_.map((one, k) => [one, to[k]]).reverse() as [string, string][]);
          this.end();
          break;
        }
        default: this.fail(`unknown command: \`${c}'`);
      }
      this.out.push(command);
    }
    if (this.blocks.length) this.fail("unmatched `{'", this.blocks[0].part, 0);
    for (const command of this.out) {
      if (command.label === undefined) continue;
      const at = command.label === '' ? this.out.length : this.labels.get(command.label);
      if (at === undefined) throw new SedError(`can't find label for jump to \`${command.label}'`, 4);
      command.jump = at;
    }
    return this.out;
  }
  substitute(command: Command) {
    const delimiter = this.next();
    const unfinished = () => this.fail("unterminated `s' command");
    if (delimiter === '' || delimiter === '\n' || delimiter === '\\') unfinished();
    const source = this.until(delimiter, true);
    if (source === null) unfinished();
    const by = this.until(delimiter, false);
    if (by === null) unfinished();
    let flags = '';
    for (;;) {
      const c = this.text[this.i];
      if (c === undefined || c === '\n' || c === ';') { this.i++; break; }
      if (c === '}' || c === '#') break;
      if (c === ' ' || c === '\t') { this.space(); if (/[\n;}#]/.test(this.text[this.i] ?? '\n')) continue; this.i++; this.fail("unknown option to `s'"); }
      if (/[1-9]/.test(c)) { if (command.nth) { this.i++; this.fail("multiple number options to `s' command"); } command.nth = this.number()!; continue; }
      this.i++;
      if (c === '0') this.fail("number option to `s' command may not be zero");
      if (c === 'g') { if (command.global) this.fail("multiple `g' options to `s' command"); command.global = true; } else if (c === 'p') { if (command.print) this.fail("multiple `p' options to `s' command"); command.print = true; } else if ('iImM'.includes(c)) flags += c;
      else if (c === 'w') { this.space(); command.file = this.word(/\n/); if (!command.file) this.fail('missing filename in r/R/w/W commands'); break; } else if (c === 'e') throw new SedError('s///e: このオプションは練習用の環境では使えません', 2);
      else this.fail("unknown option to `s'");
    }
    // The pattern is made once the flags are read, so its errors stand at the end of the command.
    const past = this.i;
    this.i = Math.min(this.i, this.text.length);
    if (/[\n;]/.test(this.text[this.i - 1] ?? '') && past <= this.text.length) this.i--;
    command.re = this.regex(source!, flags);
    command.by = this.replacement(by!, command.re);
    this.i = past;
  }
}

interface Line { text: string; ended: boolean; name: string; first: boolean }
// One run over some files (all of them, or each by itself with -s and -i).
class Run {
  ctx: Ctx; program: Command[]; quiet: boolean; end: string; wrap: number;
  names: string[]; separate: boolean;
  // The lines of the file now read, the next one last.
  queue: Line[] = []; status = 0; number = 0; hold = ''; last: PosixRegExp | null = null;
  // Text for the output of now (a file, with -i); whether its last line had no end.
  emit: (text: string) => void; open = false;
  appended: { text?: string; file?: string; line?: string }[] = [];
  readers = new Map<string, string[]>(); written = new Set<string>();
  constructor(ctx: Ctx, program: Command[], names: string[], o: { quiet: boolean; end: string; wrap: number; separate: boolean }) {
    this.ctx = ctx; this.program = program; this.names = [...names]; this.quiet = o.quiet; this.end = o.end; this.wrap = o.wrap; this.separate = o.separate;
    this.emit = text => ctx.out(text);
  }
  async fill(): Promise<boolean> {
    while (!this.queue.length && this.names.length) {
      const name = this.names.shift()!;
      let data: string;
      try {
        if (!isStdin(name) && this.ctx.m.fs.resolve(name, this.ctx.sh.cred, this.ctx.sh.cwd).node.type === 'd') throw new SedError(`read error on ${name}: Is a directory`, 4);
        data = isStdin(name) ? await this.ctx.in.all() : readFile(this.ctx, name);
      } catch (error) { if (!(error instanceof FsError)) throw error; this.ctx.fail(`can't read ${name}: ${error.message}`); this.status = 2; continue; }
      const lines = data.split(this.end), rest = lines.pop()!;
      this.queue = lines.map((text, i) => ({ text, ended: true, name, first: i === 0 }));
      if (rest !== '') this.queue.push({ text: rest, ended: false, name, first: this.queue.length === 0 });
      this.queue.reverse();
    }
    return this.queue.length > 0;
  }
  async isLast() { return this.queue.length === 0 && !(await this.fill()); }
  put(text: string, ended = true) { this.emit(`${this.open ? this.end : ''}${text}${ended ? this.end : ''}`); this.open = !ended; }
  raw(text: string) { if (!text) return; this.emit((this.open ? this.end : '') + text); this.open = false; }
  file(name: string, text: string) {
    if (name === '/dev/stdout') { this.raw(text); return; }
    if (name === '/dev/stderr') { this.ctx.err(text); return; }
    write(this.ctx, name, text, true);
  }
  async flush() {
    for (const item of this.appended.splice(0)) {
      if (item.text !== undefined) this.raw(item.text);
      else if (item.line !== undefined) this.put(item.line);
      else { try { this.raw(isStdin(item.file!) ? await this.ctx.in.all() : readFile(this.ctx, item.file!)); } catch (error) { if (!(error instanceof FsError)) throw error; } }
    }
  }
  async match(a: Address, text: string): Promise<boolean> {
    switch (a.t) {
      case 'line': return this.number === a.n;
      case 'step': return this.number >= a.first && (this.number - a.first) % a.step === 0;
      case 'last': return this.isLast();
      case 'regex': return this.pattern(a.re).test(text);
    }
    return false;
  }
  // An empty pattern is the last one used.
  pattern(re: PosixRegExp | null): PosixRegExp {
    const now = re ?? this.last;
    if (!now) throw new SedError('no previous regular expression');
    this.last = now; now.lastIndex = 0;
    return now;
  }
  async selected(c: Command, text: string): Promise<boolean> {
    if (!c.from) return true;
    if (!c.to) return this.match(c.from, text);
    if (c.on) {
      if (c.to.t === 'regex') { if (await this.match(c.to, text)) c.on = false; return true; }
      if (c.to.t === 'last') { if (await this.isLast()) c.on = false; return true; }
      if (this.number >= c.end!) c.on = false;
      return this.number <= c.end!;
    }
    if (c.from.t === 'zero' || !await this.match(c.from, text)) return false;
    if (c.to.t === 'regex' || c.to.t === 'last') c.on = c.to.t === 'regex' || !await this.isLast();
    else {
      const n = 'n' in c.to ? c.to.n : 0;
      c.end = c.to.t === 'plus' ? this.number + n : c.to.t === 'multiple' ? n ? Math.ceil(this.number / n) * n : this.number : n;
      c.on = c.end > this.number;
    }
    return true;
  }
  substitute(c: Command, text: string): string | null {
    const re = this.pattern(c.re ?? null);
    let out = '', at = 0, ended = -1, count = 0, done = false;
    while (at <= text.length) {
      re.lastIndex = at;
      const m = re.exec(text);
      if (!m) break;
      const from = m.index, to = from + m[0].length;
      // An empty match right after another does not count.
      if (to === from && from === ended) { if (from >= text.length) break; const step = text.codePointAt(from)! > 0xffff ? 2 : 1; out += text.slice(at, from + step); at = from + step; ended = -1; continue; }
      count++;
      out += text.slice(at, from);
      const take = c.nth ? count === c.nth || (c.global && count > c.nth) : c.global || count === 1;
      out += take ? this.build(c.by!, m) : m[0];
      done ||= Boolean(take);
      at = ended = to;
      if (take && !c.global) break;
    }
    return done ? out + text.slice(at) : null;
  }
  build(by: Replacement[], m: RegExpExecArray): string {
    let out = '', mode: 'U' | 'L' | '' = '', once: 'u' | 'l' | '' = '';
    for (const item of by) {
      if (item.shift) { if (item.shift === 'U' || item.shift === 'L') mode = item.shift; else if (item.shift === 'E') mode = ''; else once = item.shift; continue; }
      let text = item.text ?? m[item.group!] ?? '';
      if (!text) continue;
      if (mode) text = mode === 'U' ? text.toUpperCase() : text.toLowerCase();
      if (once) { const [first] = text; text = (once === 'u' ? first.toUpperCase() : first.toLowerCase()) + text.slice(first.length); once = ''; }
      out += text;
    }
    return out;
  }
  // The l command: what cannot be seen as \ codes, long lines folded.
  visible(text: string, width: number): string {
    const names: Record<string, string> = { '\\': '\\\\', '\u0007': '\\a', '\b': '\\b', '\f': '\\f', '\n': '\\n', '\r': '\\r', '\t': '\\t', '\v': '\\v' };
    let out = '', row = 0;
    for (const c of bin(text)) {
      const shown = names[c] ?? (c < ' ' || c > '~' ? `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}` : c);
      if (width > 1 && row + shown.length > width - 1) { out += '\\\n'; row = 0; }
      out += shown; row += shown.length;
    }
    return `${out}$\n`;
  }
  // Runs the program over every line. Returns an exit status when q or Q ends it.
  async run(): Promise<number | null> {
    let space = '', ended = true, name = '-', again = false;
    const take = () => { const line = this.queue.pop()!; this.number++; ended = line.ended; name = line.name; return line.text; };
    for (let count = 0; again || await this.fill(); count++) {
      if (count % 2000 === 1999) await this.ctx.sh.breathe();
      if (!again) space = take();
      again = false;
      let replaced = false, deleted = false, quit: number | null = null, steps = 0;
      const program = this.program;
      for (let pc = 0; pc < program.length; pc++) {
        const c = program[pc];
        if (++steps % 5000 === 0) await this.ctx.sh.breathe();
        if (c.c === '}' || c.c === ':') continue;
        if (await this.selected(c, space) === c.not) { if (c.c === '{') pc = c.jump; continue; }
        let stop = false;
        switch (c.c) {
          case 'p': this.put(space, ended); break;
          case 'P': this.put(space.split('\n')[0]); break;
          case 'd': deleted = stop = true; break;
          case 'D': deleted = stop = true; if (space.includes('\n')) { space = space.slice(space.indexOf('\n') + 1); again = true; } break;
          case '=': this.raw(`${this.number}\n`); break;
          case 'F': this.raw(`${name}\n`); break;
          case 'l': this.raw(this.visible(space, c.n ?? this.wrap)); break;
          case 'a': this.appended.push({ text: c.text }); break;
          case 'i': this.raw(c.text!); break;
          // A range is changed as one, at its end.
          case 'c': if (!c.to || c.not || !c.on) this.raw(c.text!); deleted = stop = true; break;
          case 'g': space = this.hold; break;
          case 'G': space += `\n${this.hold}`; break;
          case 'h': this.hold = space; break;
          case 'H': this.hold += `\n${space}`; break;
          case 'x': [space, this.hold] = [this.hold, space]; break;
          case 'z': space = ''; break;
          case 'n':
            if (await this.isLast()) { quit = 0; stop = true; break; }
            if (!this.quiet) this.put(space, ended);
            await this.flush();
            space = take();
            break;
          case 'N':
            if (await this.isLast()) { quit = 0; stop = true; break; }
            await this.flush();
            space += `\n${take()}`;
            break;
          case 'q': quit = c.n!; stop = true; break;
          case 'Q': return c.n!;
          case 'b': pc = c.jump - 1; break;
          case 't': if (replaced) { replaced = false; pc = c.jump - 1; } break;
          case 'T': if (!replaced) pc = c.jump - 1; else replaced = false; break;
          case 'r': this.appended.push({ file: c.file }); break;
          case 'R': {
            if (!this.readers.has(c.file!)) { let lines: string[] = []; try { lines = readFile(this.ctx, c.file!).replace(/\n$/, '').split('\n'); } catch { /* nothing to add */ } this.readers.set(c.file!, lines); }
            const line = this.readers.get(c.file!)!.shift();
            if (line !== undefined) this.appended.push({ line });
            break;
          }
          case 'w': this.file(c.file!, `${space}\n`); break;
          case 'W': this.file(c.file!, `${space.split('\n')[0]}\n`); break;
          case 'y': space = [...space].map(one => c.map!.get(one) ?? one).join(''); break;
          case 's': {
            const now = this.substitute(c, space);
            if (now === null) break;
            space = now; replaced = true;
            if (c.print) this.put(space, ended);
            if (c.file) this.file(c.file, `${space}\n`);
          }
        }
        if (stop) break;
      }
      if (!deleted && !this.quiet) this.put(space, ended);
      await this.flush();
      if (quit !== null) return quit;
    }
    return null;
  }
}

const HELP = `Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...

  -n, --quiet, --silent
                 suppress automatic printing of pattern space
      --debug
                 annotate program execution
  -e script, --expression=script
                 add the script to the commands to be executed
  -f script-file, --file=script-file
                 add the contents of script-file to the commands to be executed
  --follow-symlinks
                 follow symlinks when processing in place
  -i[SUFFIX], --in-place[=SUFFIX]
                 edit files in place (makes backup if SUFFIX supplied)
  -l N, --line-length=N
                 specify the desired line-wrap length for the \`l' command
  --posix
                 disable all GNU extensions.
  -E, -r, --regexp-extended
                 use extended regular expressions in the script
                 (for portability use POSIX -E).
  -s, --separate
                 consider files as separate rather than as a single,
                 continuous long stream.
      --sandbox
                 operate in sandbox mode (disable e/r/w commands).
  -u, --unbuffered
                 load minimal amounts of data from the input files and flush
                 the output buffers more often
  -z, --null-data
                 separate lines by NUL characters
      --help     display this help and exit
      --version  output version information and exit

If no -e, --expression, -f, or --file option is given, then the first
non-option argument is taken as the sed script to interpret.  All
remaining arguments are names of input files; if no input files are
specified, then the standard input is read.

GNU sed home page: <https://www.gnu.org/software/sed/>.
General help using GNU software: <https://www.gnu.org/gethelp/>.
`;
async function sed(ctx: Ctx, args: string[]) {
  if (args[0] === '--help') { ctx.out(HELP); return 0; }
  // -i's suffix is written on to it, and -E may stand before (but -iE makes a suffix, as people find out).
  const o = options(ctx, args, ['n|quiet|silent', 'e|expression=', 'f|file=', 'E|r|regexp-extended', 'i|in-place=?', 's|separate', 'z|null-data', 'l|line-length=', 'u|unbuffered', 'posix', 'follow-symlinks', '!debug', 'sandbox'], { usage: '', does: '', version: 'GNU sed) 4.9|4.8', tail: HELP });
  const files = [...o.rest], sources: { text: string; name: string; file: boolean }[] = [];
  let count = 0;
  for (const [key, v] of o.list) {
    if (key === 'e') sources.push({ text: v, name: `-e expression #${++count}`, file: false });
    if (key === 'f') { try { sources.push({ text: (isStdin(v) ? await ctx.in.all() : readFile(ctx, v)).replace(/\n$/, ''), name: v, file: true }); } catch (error) { if (!(error instanceof FsError)) throw error; return ctx.fail(`couldn't open file ${v}: ${error.message}`, 4); } }
  }
  if (!sources.length) { const text = files.shift(); if (text === undefined) { ctx.err(HELP); return 1; } sources.push({ text, name: '-e expression #1', file: false }); }
  const inPlace = o.has('i'), silent = o.has('n') || /^#n(\n|$)/.test(sources[0].text);
  try {
    const program = new Parser(sources, o.has('E'), inC(ctx)).parse();
    if (o.has('sandbox') && program.some(c => 'rwRW'.includes(c.c) || c.file)) throw new SedError('-e expression #1, char 0: e/r/w commands disabled in sandbox mode');
    for (const c of program) if (c.file && 'wWs'.includes(c.c) && !c.file.startsWith('/dev/std')) { try { write(ctx, c.file, ''); } catch (error) { if (error instanceof FsError) throw new SedError(`couldn't open file ${c.file}: ${error.message}`, 4); throw error; } }
    if (o.has('l') && !/^\d+$/.test(o.get('l')!)) throw new SedError(`invalid line-wrap length: ${o.get('l')}`);
    const setup = { quiet: silent, end: o.has('z') ? '\u0000' : '\n', wrap: Number(o.get('l') ?? 70), separate: o.has('s') || inPlace };
    if (inPlace && !files.length) throw new SedError('no input files', 4);
    if (!setup.separate) { const run = new Run(ctx, program, files.length ? files : ['-'], setup); const q = await run.run(); return q || run.status; }
    let status = 0, hold = '';
    for (const name of files.length ? files : ['-']) {
      if (inPlace) { const bad = editable(ctx, name, o.has('follow-symlinks')); if (bad) { ctx.fail(bad.message); status = Math.max(status, bad.status); if (bad.fatal) return bad.status; continue; } }
      const run = new Run(ctx, program, [name], setup);
      run.hold = hold;
      let text = '';
      if (inPlace) run.emit = part => { text += part; };
      const q = await run.run();
      // What q leaves unread stays in the file.
      if (inPlace && q !== null) text += run.queue.reverse().map(line => line.text + (line.ended ? setup.end : '')).join('');
      if (inPlace) replace(ctx, name, text, o.get('i')!, o.has('follow-symlinks'));
      hold = run.hold; status = Math.max(status, run.status);
      if (q !== null) return q || status;
    }
    return status;
  } catch (error) {
    if (error instanceof SedError) { ctx.fail(error.message); return error.status; }
    throw error;
  }
}
// Why a file cannot be edited in place: the new text goes into a new file beside it, so the directory must be writable.
function editable(ctx: Ctx, name: string, follow: boolean): { message: string; status: number; fatal?: boolean } | null {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh;
  try {
    const { node, path } = fs.resolve(name, cred, cwd);
    if (node.type !== 'f') return { message: `couldn't edit ${name}: not a regular file`, status: 4 };
    if (!fs.can(node, 4, cred)) return { message: `can't read ${name}: Permission denied`, status: 2 };
    const dir = fs.resolve(follow ? dirname(path) : dirname(name), cred, cwd).node;
    if (fs.can(dir, 3, cred)) return null;
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', random = Array.from({ length: 6 }, () => letters[Math.floor(ctx.m.world.random() * letters.length)]).join('');
    return { message: `couldn't open temporary file ${name.includes('/') ? joinPath(dirname(name), `sed${random}`) : `./sed${random}`}: Permission denied`, status: 4, fatal: true };
  } catch (error) { if (error instanceof FsError) return { message: `can't read ${name}: ${error.message}`, status: 2 }; throw error; }
}
// A new file takes the old one's place (so hard links part, and a symbolic link becomes a file).
function replace(ctx: Ctx, name: string, text: string, suffix: string, follow: boolean) {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, found = fs.resolve(name, cred, cwd), target = follow ? found.path : name;
  const old = found.node, made = `${dirname(target)}/sed${Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(ctx.m.world.random() * 52)]).join('')}`;
  const node = fs.write(made, text, cred, cwd);
  node.mode = old.mode;
  if (cred.uid === 0) { node.uid = old.uid; node.gid = old.gid; }
  if (suffix) fs.rename(target, suffix.includes('/') ? suffix.replace(/\*/g, basename(name)) : joinPath(dirname(target), suffix.includes('*') ? suffix.replace(/\*/g, basename(name)) : basename(target) + suffix), cred, cwd);
  try { fs.rename(made, target, cred, cwd); } catch (error) { if (!(error instanceof FsError)) throw error; fs.unlink(made, cred, cwd); throw new SedError(`cannot rename ${made}: ${error.message}`, 4); }
}
textPrograms({ sed });
