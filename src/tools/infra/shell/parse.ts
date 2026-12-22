// The practice shell's grammar: the part of bash the lessons use, as a tree that ./shell.ts runs. Words keep their quoting, so
// that expansion, field splitting and globbing work as in bash.

export type Seg =
  | { t: 'lit'; v: string; q: boolean }
  // ${name}, ${#name}, ${name<op>arg}
  | { t: 'var'; name: string; q: boolean; length?: boolean; op?: string; arg?: Word; arg2?: Word }
  | { t: 'cmd'; body: Script; q: boolean }
  | { t: 'arith'; expr: Word; q: boolean };
export type Word = Seg[];
export interface Redirect { fd: number; op: '<' | '>' | '>>' | '>|' | '<<' | '<<<' | '>&' | '<&' | '&>' | '&>>'; target: Word }
export interface Simple { t: 'simple'; assigns: { name: string; value: Word; append?: boolean; list?: Word[] }[]; words: Word[]; redirects: Redirect[]; line: number }
export type Command =
  | Simple
  | { t: 'if'; arms: { cond: Script; body: Script }[]; otherwise?: Script; redirects: Redirect[] }
  | { t: 'for'; name: string; words: Word[] | null; body: Script; redirects: Redirect[] }
  | { t: 'cfor'; init: string; cond: string; step: string; body: Script; redirects: Redirect[] }
  | { t: 'while'; until: boolean; cond: Script; body: Script; redirects: Redirect[] }
  | { t: 'case'; word: Word; arms: { patterns: Word[]; body: Script; end: ';;' | ';&' | ';;&' }[]; redirects: Redirect[] }
  | { t: 'group'; sub: boolean; body: Script; redirects: Redirect[] }
  | { t: 'function'; name: string; body: Command; src: string }
  | { t: 'cond'; words: Word[]; redirects: Redirect[] }
  | { t: 'arith'; expr: string; redirects: Redirect[] };
export interface Pipeline { not: boolean; time?: boolean; commands: Command[]; both: boolean[] }
export interface AndOr { first: Pipeline; rest: { op: '&&' | '||'; pipeline: Pipeline }[]; background: boolean; src: string; line: number }
export type Script = AndOr[];

export class SyntaxFault extends Error {
  // The text ended too soon: a prompt asks for the next line (PS2).
  incomplete: boolean;
  line: number;
  constructor(message: string, line: number, incomplete = false) { super(message); this.incomplete = incomplete; this.line = line; }
}

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in', 'function', '{', '}', '!', '[[', ']]', 'time']);
const META = ' \t\n;&|<>()';
const NAME = /^[A-Za-z_][A-Za-z0-9_]*/;

export function parse(text: string, aliases?: Map<string, string>): Script {
  return new Parser(text, aliases).all();
}

class Parser {
  s: string;
  i = 0;
  line = 1;
  aliases?: Map<string, string>;
  pending: { redirect: Redirect; delimiter: string; quoted: boolean; tabs: boolean }[] = [];
  constructor(s: string, aliases?: Map<string, string>) { this.s = s; this.aliases = aliases; }

  all(): Script {
    const script = this.script(() => false);
    this.space();
    if (this.i < this.s.length) this.unexpected();
    if (this.pending.length) this.heredocs();
    return script;
  }
  fail(message: string, incomplete = false): never { throw new SyntaxFault(message, this.line, incomplete); }
  unexpected(): never {
    if (this.i >= this.s.length) this.fail('syntax error: unexpected end of file', true);
    const token = /^(;;&|;;|;&|&&|\|\||\|&|&>>|&>|[;&|()<>]|\n|[^\s;&|()<>]+)/.exec(this.s.slice(this.i))?.[0] ?? this.s[this.i];
    this.fail(`syntax error near unexpected token \`${token === '\n' ? 'newline' : token}'`);
  }

  space() {
    for (;;) {
      const c = this.s[this.i];
      if (c === ' ' || c === '\t') this.i++;
      else if (c === '\\' && this.s[this.i + 1] === '\n') { this.i += 2; this.line++; }
      else if (c === '#' && (this.i === 0 || /[\s;&|()]/.test(this.s[this.i - 1]))) { while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++; }
      else break;
    }
  }
  newline() { this.i++; this.line++; if (this.pending.length) this.heredocs(); }
  blank() { for (;;) { this.space(); if (this.s[this.i] === '\n') this.newline(); else break; } }
  heredocs() {
    for (const { redirect, delimiter, quoted, tabs } of this.pending.splice(0)) {
      const lines: string[] = [];
      for (;;) {
        if (this.i >= this.s.length) this.fail(`here-document delimited by end-of-file (wanted \`${delimiter}')`, true);
        let end = this.s.indexOf('\n', this.i);
        if (end < 0) end = this.s.length;
        let line = this.s.slice(this.i, end);
        this.i = Math.min(end + 1, this.s.length + (end === this.s.length ? 1 : 0)); this.line++;
        if (tabs) line = line.replace(/^\t+/, '');
        if (line === delimiter) break;
        lines.push(line);
      }
      const body = lines.length ? `${lines.join('\n')}\n` : '';
      redirect.target = quoted ? [{ t: 'lit', v: body, q: true }] : new Parser(body).quotedText(null);
    }
  }
  // The next bare word, without taking it.
  peek(): string {
    this.space();
    let j = this.i;
    while (j < this.s.length && !META.includes(this.s[j])) { if ('\'"`$\\'.includes(this.s[j])) return ''; j++; }
    return this.s.slice(this.i, j);
  }
  take(word: string) {
    if (this.peek() !== word) this.unexpected();
    this.i += word.length;
  }

  script(stop: () => boolean): Script {
    const out: Script = [];
    for (;;) {
      this.blank();
      if (this.i >= this.s.length || stop()) break;
      const start = this.i, line = this.line;
      const first = this.pipeline();
      const item: AndOr = { first, rest: [], background: false, src: '', line };
      for (;;) {
        this.space();
        const op = this.s.slice(this.i, this.i + 2);
        if (op !== '&&' && op !== '||') break;
        this.i += 2;
        this.blank();
        item.rest.push({ op, pipeline: this.pipeline() });
      }
      this.space();
      item.src = this.s.slice(start, this.i).trim();
      const c = this.s[this.i];
      if (c === '&') { item.background = true; this.i++; }
      else if (c === ';' && this.s[this.i + 1] !== ';' && this.s[this.i + 1] !== '&') this.i++;
      else if (c === '\n') this.newline();
      out.push(item);
      if (c === '&' || c === ';' || c === '\n') continue;
      this.space();
      if (this.i >= this.s.length || stop()) break;
      this.unexpected();
    }
    return out;
  }
  // A list that must hold something and end at one of these words (or a closing bracket).
  until(...ends: string[]): Script {
    const atEnd = () => ends.some(end => end === ')' || end === ';;' ? this.s.startsWith(end, this.i) || (end === ';;' && this.s.startsWith(';&', this.i)) : this.peek() === end);
    const body = this.script(atEnd);
    this.space();
    if (this.i >= this.s.length) this.fail('syntax error: unexpected end of file', true);
    if (!body.length && !ends.includes(';;')) this.unexpected();
    return body;
  }

  pipeline(): Pipeline {
    this.space();
    const out: Pipeline = { not: false, commands: [], both: [] };
    if (this.peek() === 'time') { this.i += 4; out.time = true; }
    while (this.peek() === '!') { this.i++; out.not = !out.not; }
    for (;;) {
      this.blank();
      out.commands.push(this.command());
      this.space();
      if (this.s[this.i] === '|' && this.s[this.i + 1] !== '|') {
        const both = this.s[this.i + 1] === '&';
        out.both.push(both);
        this.i += both ? 2 : 1;
      } else break;
    }
    return out;
  }

  redirects(): Redirect[] {
    const out: Redirect[] = [];
    for (;;) {
      this.space();
      const r = this.redirect();
      if (!r) return out;
      out.push(r);
    }
  }
  redirect(): Redirect | null {
    const m = /^(\d*)(&>>|&>|<<<|<<-|<<|>>|>\||>&|<&|<|>)/.exec(this.s.slice(this.i));
    if (!m || (m[1] && m[2].startsWith('&'))) return null;
    this.i += m[0].length;
    this.space();
    const op = (m[2] === '<<-' ? '<<' : m[2]) as Redirect['op'];
    const fd = m[1] ? Number(m[1]) : m[2].startsWith('<') ? 0 : 1;
    if (this.i >= this.s.length || '\n;&|<>()'.includes(this.s[this.i])) this.i >= this.s.length ? this.fail("syntax error near unexpected token `newline'") : this.unexpected();
    if (op === '<<') {
      const from = this.i;
      const word = this.word();
      const raw = this.s.slice(from, this.i);
      const redirect: Redirect = { fd, op, target: [] };
      this.pending.push({ redirect, delimiter: word.map(seg => seg.t === 'lit' ? seg.v : '').join('') || raw, quoted: /['"\\]/.test(raw), tabs: m[2] === '<<-' });
      return redirect;
    }
    return { fd, op, target: this.word() };
  }

  command(): Command {
    this.space();
    const word = this.peek();
    const line = this.line;
    if (this.s[this.i] === '(') {
      if (this.s[this.i + 1] === '(') {
        const end = this.closing(this.i + 2);
        const expr = this.s.slice(this.i + 2, end);
        this.i = end + 2;
        return { t: 'arith', expr, redirects: this.redirects() };
      }
      this.i++;
      const body = this.until(')');
      this.i++;
      return { t: 'group', sub: true, body, redirects: this.redirects() };
    }
    switch (word) {
      case '{': {
        this.i++;
        const body = this.until('}');
        this.take('}');
        return { t: 'group', sub: false, body, redirects: this.redirects() };
      }
      case 'if': {
        this.i += 2;
        const arms: { cond: Script; body: Script }[] = [];
        let otherwise: Script | undefined;
        for (;;) {
          const cond = this.until('then');
          this.take('then');
          arms.push({ cond, body: this.until('elif', 'else', 'fi') });
          const next = this.peek();
          this.i += next.length;
          if (next === 'elif') continue;
          if (next === 'else') { otherwise = this.until('fi'); this.take('fi'); }
          break;
        }
        return { t: 'if', arms, otherwise, redirects: this.redirects() };
      }
      case 'while': case 'until': {
        this.i += 5;
        const cond = this.until('do');
        return { t: 'while', until: word === 'until', cond, body: this.loop(), redirects: this.redirects() };
      }
      case 'for': {
        this.i += 3;
        this.space();
        if (this.s.startsWith('((', this.i)) {
          const end = this.closing(this.i + 2);
          const [init = '', cond = '', step = ''] = this.s.slice(this.i + 2, end).split(';');
          this.i = end + 2;
          this.space();
          if (this.s[this.i] === ';') this.i++;
          this.blank();
          return { t: 'cfor', init, cond, step, body: this.loop(), redirects: this.redirects() };
        }
        const name = NAME.exec(this.s.slice(this.i))?.[0] ?? this.unexpected();
        this.i += name.length;
        this.blank();
        let words: Word[] | null = null;
        if (this.peek() === 'in') {
          this.i += 2;
          words = [];
          for (;;) { this.space(); if (this.i >= this.s.length || '\n;'.includes(this.s[this.i])) break; if ('&|()<>'.includes(this.s[this.i])) this.unexpected(); words.push(this.word()); }
        }
        this.space();
        if (this.s[this.i] === ';') this.i++;
        this.blank();
        return { t: 'for', name, words, body: this.loop(), redirects: this.redirects() };
      }
      case 'case': {
        this.i += 4;
        this.space();
        const subject = this.word();
        this.blank();
        this.take('in');
        const arms: { patterns: Word[]; body: Script; end: ';;' | ';&' | ';;&' }[] = [];
        for (;;) {
          this.blank();
          if (this.i >= this.s.length) this.unexpected();
          if (this.peek() === 'esac') break;
          if (this.s[this.i] === '(') this.i++;
          const patterns: Word[] = [];
          for (;;) {
            this.space();
            patterns.push(this.word());
            this.space();
            if (this.s[this.i] === '|') { this.i++; continue; }
            if (this.s[this.i] !== ')') this.unexpected();
            this.i++;
            break;
          }
          const body = this.until(';;', 'esac');
          let end: ';;' | ';&' | ';;&' = ';;';
          if (this.s.startsWith(';;&', this.i)) { end = ';;&'; this.i += 3; }
          else if (this.s.startsWith(';;', this.i)) this.i += 2;
          else if (this.s.startsWith(';&', this.i)) { end = ';&'; this.i += 2; }
          arms.push({ patterns, body, end });
        }
        this.take('esac');
        return { t: 'case', word: subject, arms, redirects: this.redirects() };
      }
      case '[[': {
        this.i += 2;
        const words: Word[] = [];
        for (;;) {
          this.blank();
          if (this.i >= this.s.length) this.unexpected();
          if (this.peek() === ']]') { this.i += 2; break; }
          const last = words.at(-1)?.[0], regex = last?.t === 'lit' && !last.q && last.v === '=~';
          const op = /^(&&|\|\||[()<>])/.exec(this.s.slice(this.i));
          if (op && !regex) { this.i += op[0].length; words.push([{ t: 'lit', v: op[0], q: false }]); continue; }
          words.push(this.word(regex));
        }
        return { t: 'cond', words, redirects: this.redirects() };
      }
      case 'function': {
        this.i += 8;
        this.space();
        const name = this.peek().replace(/\(\)$/, '');
        this.i += name.length;
        this.space();
        if (this.s.startsWith('()', this.i)) this.i += 2;
        return this.definition(name);
      }
    }
    if (word === '' ? false : RESERVED.has(word) && word !== 'in' && word !== 'time') this.unexpected();
    const def = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*\([ \t]*\)/.exec(this.s.slice(this.i));
    if (def) { this.i += def[0].length; return this.definition(def[1]); }
    return this.simple(line);
  }
  definition(name: string): Command {
    this.blank();
    const from = this.i;
    const body = this.command();
    if (body.t === 'simple') this.fail(`syntax error near unexpected token \`${name}'`);
    return { t: 'function', name, body, src: this.s.slice(from, this.i).trim() };
  }
  loop(): Script {
    this.take('do');
    const body = this.until('done');
    this.take('done');
    return body;
  }
  // Where the )) that closes (( stands.
  closing(from: number): number {
    let depth = 0;
    for (let j = from; j < this.s.length; j++) {
      if (this.s[j] === '(') depth++;
      else if (this.s[j] === ')') { if (depth === 0 && this.s[j + 1] === ')') return j; depth--; }
    }
    return this.fail('syntax error: unexpected end of file', true);
  }

  simple(line: number): Simple {
    const out: Simple = { t: 'simple', assigns: [], words: [], redirects: [], line };
    const used = new Set<string>();
    for (;;) {
      this.space();
      const c = this.s[this.i];
      if (c === undefined || '\n;|)'.includes(c) || (c === '&' && this.s[this.i + 1] !== '>')) break;
      const redirect = this.redirect();
      if (redirect) { out.redirects.push(redirect); continue; }
      if (c === '(') this.unexpected();
      if (!out.words.length) {
        const assign = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=/.exec(this.s.slice(this.i));
        if (assign) {
          this.i += assign[0].length;
          if (this.s[this.i] === '(') {
            this.i++;
            const list: Word[] = [];
            for (;;) { this.blank(); if (this.i >= this.s.length) this.unexpected(); if (this.s[this.i] === ')') { this.i++; break; } list.push(this.word()); }
            out.assigns.push({ name: assign[1], value: [], list, append: assign[2] === '+' });
          } else out.assigns.push({ name: assign[1], value: this.atWordEnd() ? [] : this.word(), append: assign[2] === '+' });
          continue;
        }
        // An alias stands for text at the place of a command name.
        const name = this.peek();
        const alias = name && !used.has(name) ? this.aliases?.get(name) : undefined;
        if (alias !== undefined) {
          used.add(name);
          this.s = this.s.slice(0, this.i) + alias + this.s.slice(this.i + name.length);
          continue;
        }
      }
      out.words.push(this.word());
    }
    if (!out.words.length && !out.assigns.length && !out.redirects.length) this.unexpected();
    return out;
  }
  atWordEnd() { const c = this.s[this.i]; return c === undefined || META.includes(c); }

  // One word, up to an unquoted space or operator. In a regular expression after =~, ( | ) belong to the word.
  word(regex = false): Word {
    const out: Word = [];
    let lit = '';
    const flush = () => { if (lit) out.push({ t: 'lit', v: lit, q: false }); lit = ''; };
    let depth = 0;
    for (;;) {
      const c = this.s[this.i];
      if (c === undefined) break;
      if (regex && c === '(') { depth++; lit += c; this.i++; continue; }
      if (regex && c === ')' && depth > 0) { depth--; lit += c; this.i++; continue; }
      if (META.includes(c) && !(regex && (c === '|' || (depth > 0 && c === ' ')))) break;
      if (c === '\\') {
        if (this.i + 1 >= this.s.length) this.fail('syntax error: unexpected end of file', true);
        const next = this.s[this.i + 1];
        this.i += 2;
        if (next === '\n') { this.line++; continue; }
        flush();
        out.push({ t: 'lit', v: next, q: true });
      } else if (c === "'") {
        const end = this.s.indexOf("'", this.i + 1);
        if (end < 0) this.fail("unexpected EOF while looking for matching `''", true);
        flush();
        const v = this.s.slice(this.i + 1, end);
        out.push({ t: 'lit', v, q: true });
        this.line += v.split('\n').length - 1;
        this.i = end + 1;
      } else if (c === '"') {
        flush();
        this.i++;
        out.push(...this.quotedText('"'));
        this.i++;
      } else if (c === '$' && this.s[this.i + 1] === "'") {
        flush();
        let j = this.i + 2, v = '';
        while (this.s[j] !== "'") {
          if (j >= this.s.length) this.fail("unexpected EOF while looking for matching `''", true);
          if (this.s[j] === '\\') { v += this.s[j] + this.s[j + 1]; j += 2; } else v += this.s[j++];
        }
        out.push({ t: 'lit', v: escapes(v), q: true });
        this.i = j + 1;
      } else if (c === '$' || c === '`') {
        const seg = this.dollar(false);
        if (typeof seg === 'string') lit += seg; else { flush(); out.push(seg); }
      } else { lit += c; this.i++; }
    }
    flush();
    if (!out.length) this.unexpected();
    return out;
  }

  // Text inside double quotes (up to `end`, not taken), or a here-document (end = null).
  quotedText(end: '"' | null): Word {
    const out: Word = [];
    let lit = '';
    const flush = () => { if (lit) out.push({ t: 'lit', v: lit, q: true }); lit = ''; };
    for (;;) {
      const c = this.s[this.i];
      if (c === undefined) { if (end) this.fail('unexpected EOF while looking for matching `"\'', true); break; }
      if (c === end) break;
      if (c === '\\') {
        const next = this.s[this.i + 1];
        if (next === '\n') { this.i += 2; this.line++; continue; }
        if (next !== undefined && (next === '$' || next === '`' || next === '\\' || (next === '"' && end))) { lit += next; this.i += 2; } else { lit += c; this.i++; }
      } else if (c === '$' || c === '`') {
        const seg = this.dollar(true);
        if (typeof seg === 'string') lit += seg; else { flush(); out.push(seg); }
      } else { if (c === '\n') this.line++; lit += c; this.i++; }
    }
    flush();
    if (!out.length) out.push({ t: 'lit', v: '', q: true });
    return out;
  }

  // $name, ${...}, $(...), $((...)) or `...`; a lone $ is itself.
  dollar(q: boolean): Seg | string {
    if (this.s[this.i] === '`') {
      let j = this.i + 1, body = '';
      while (this.s[j] !== '`') {
        if (j >= this.s.length) this.fail('unexpected EOF while looking for matching ``\'', true);
        if (this.s[j] === '\\' && '`$\\'.includes(this.s[j + 1])) j++;
        body += this.s[j++];
      }
      this.i = j + 1;
      return { t: 'cmd', body: parse(body, this.aliases), q };
    }
    const next = this.s[this.i + 1];
    if (next === '(') {
      if (this.s[this.i + 2] === '(') {
        const end = this.closing(this.i + 3);
        const expr = new Parser(this.s.slice(this.i + 3, end)).quotedText(null);
        this.i = end + 2;
        return { t: 'arith', expr, q };
      }
      this.i += 2;
      const body = this.script(() => this.s[this.i] === ')');
      this.space();
      if (this.s[this.i] !== ')') this.unexpected();
      this.i++;
      return { t: 'cmd', body, q };
    }
    if (next === '{') return this.brace(q);
    const name = NAME.exec(this.s.slice(this.i + 1))?.[0] ?? (next !== undefined && '?#@*$!-0123456789'.includes(next) ? next : '');
    if (!name) { this.i++; return '$'; }
    this.i += 1 + name.length;
    return { t: 'var', name, q };
  }
  brace(q: boolean): Seg {
    this.i += 2;
    let length = false;
    if (this.s[this.i] === '#' && this.s[this.i + 1] !== '}') { length = true; this.i++; }
    const m = /^([A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?|[0-9]+|[?#@*$!-])/.exec(this.s.slice(this.i));
    if (!m) { const end = this.s.indexOf('}', this.i); this.fail(`\${${this.s.slice(this.i, end < 0 ? undefined : end)}}: bad substitution`, end < 0); }
    this.i += m[0].length;
    const seg: Seg = { t: 'var', name: m[0], q, ...(length && { length }) };
    if (this.s[this.i] === '}') { this.i++; return seg; }
    const op = /^(:-|:=|:\?|:\+|##|%%|\/\/|\^\^|,,|[-=?+#%/:^,])/.exec(this.s.slice(this.i))?.[0];
    if (!op) this.fail('bad substitution');
    this.i += op.length;
    seg.op = op;
    const until = (stops: string): Word => {
      const out: Word = [];
      let lit = '';
      const flush = () => { if (lit) out.push({ t: 'lit', v: lit, q: false }); lit = ''; };
      for (;;) {
        const c = this.s[this.i];
        if (c === undefined) this.fail("unexpected EOF while looking for matching `}'", true);
        if (stops.includes(c)) break;
        if (c === "'" && !q) { const end = this.s.indexOf("'", this.i + 1); flush(); out.push({ t: 'lit', v: this.s.slice(this.i + 1, end), q: true }); this.i = end + 1; }
        else if (c === '"') { flush(); this.i++; out.push(...this.quotedText('"')); this.i++; }
        else if (c === '\\') { flush(); out.push({ t: 'lit', v: this.s[this.i + 1] ?? '', q: true }); this.i += 2; }
        else if (c === '$' || c === '`') { const part = this.dollar(q); if (typeof part === 'string') lit += part; else { flush(); out.push(part); } }
        else { lit += c; this.i++; }
      }
      flush();
      return out;
    };
    if (op === '/' || op === '//' || op === ':') {
      seg.arg = until(op === ':' ? ':}' : '/}');
      if (this.s[this.i] !== '}') { this.i++; seg.arg2 = until('}'); }
    } else seg.arg = until('}');
    this.i++;
    return seg;
  }
}

// The escapes of $'...', echo -e and printf.
export function escapes(text: string, stopAtC = false): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '\\') { out += text[i]; continue; }
    const c = text[++i];
    if (c === undefined) { out += '\\'; break; }
    const simple: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b', E: '\x1b', '\\': '\\', "'": "'", '"': '"' };
    if (c in simple) out += simple[c];
    else if (c === 'c' && stopAtC) return `${out}\u0000`;
    else if (c === 'x') { const m = /^[0-9a-fA-F]{1,2}/.exec(text.slice(i + 1)); if (m) { out += String.fromCharCode(parseInt(m[0], 16)); i += m[0].length; } else out += '\\x'; }
    else if (c === 'u') { const m = /^[0-9a-fA-F]{1,4}/.exec(text.slice(i + 1)); if (m) { out += String.fromCharCode(parseInt(m[0], 16)); i += m[0].length; } else out += '\\u'; }
    else if (/[0-7]/.test(c)) { const m = /^[0-7]{1,4}/.exec(text.slice(i))!; out += String.fromCharCode(parseInt(m[0], 8) & 255); i += m[0].length - 1; }
    else out += `\\${c}`;
  }
  return out;
}
