// bc: sums with as many digits as asked for. Numbers are whole numbers (BigInt) with a count of digits after the point.
import { Killed, type Ctx } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { options, readFile, textPrograms } from './text-lib.ts';

interface Num { v: bigint; s: number }
const ten = (n: number) => 10n ** BigInt(n);
const rescale = (a: Num, s: number): Num => s >= a.s ? { v: a.v * ten(s - a.s), s } : { v: a.v / ten(a.s - s), s };
const whole = (n: number | bigint): Num => ({ v: BigInt(n), s: 0 });
const compare = (a: Num, b: Num) => { const s = Math.max(a.s, b.s), x = rescale(a, s).v, y = rescale(b, s).v; return x < y ? -1 : x > y ? 1 : 0; };
const squareRoot = (n: bigint) => { if (n < 2n) return n; let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2)); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; } };

type Expr =
  | { t: 'num'; text: string } | { t: 'var'; name: string } | { t: 'item'; name: string; at: Expr } | { t: 'array'; name: string } | { t: 'special'; name: 'scale' | 'ibase' | 'obase' | 'last' }
  | { t: 'assign'; op: string; to: Expr; v: Expr } | { t: 'step'; by: 1 | -1; before: boolean; to: Expr } | { t: 'neg' | 'not' | 'group'; v: Expr } | { t: 'binary'; op: string; a: Expr; b: Expr } | { t: 'call'; name: string; args: Expr[] };
type Stmt =
  | { t: 'expr'; v: Expr } | { t: 'string'; text: string } | { t: 'print'; items: (Expr | string)[] } | { t: 'block'; body: Stmt[] } | { t: 'if'; c: Expr; a: Stmt; b: Stmt | null } | { t: 'for'; init: Expr | null; c: Expr | null; step: Expr | null; body: Stmt }
  | { t: 'return'; v: Expr | null } | { t: 'break' | 'continue' | 'quit' | 'halt' | 'nothing' } | { t: 'define'; name: string; params: string[]; autos: string[]; body: Stmt[] };
interface Token { t: 'num' | 'name' | 'str' | 'op' | 'newline' | 'eof'; v: string; line: number }
class SyntaxBad extends Error { line: number; more: boolean; constructor(message: string, line: number, more = false) { super(message); this.line = line; this.more = more; } }
class RunBad extends Error {}
class Leave extends Error { kind: string; v?: Num; constructor(kind: string, v?: Num) { super(kind); this.kind = kind; this.v = v; } }
const WORDS = new Set(['if', 'else', 'while', 'for', 'break', 'continue', 'return', 'define', 'auto', 'quit', 'halt', 'print', 'length', 'sqrt', 'scale', 'ibase', 'obase', 'last', 'read', 'limits', 'void', 'warranty']);

class Reader {
  text: string; i = 0; line: number; ahead: Token | null = null; illegal: { c: string; line: number }[] = [];
  constructor(text: string, line = 1) { this.text = text; this.line = line; }
  peek(): Token { return this.ahead ??= this.scan(); }
  next(): Token { const token = this.peek(); this.ahead = null; return token; }
  scan(): Token {
    for (;;) {
      const rest = this.text.slice(this.i, this.i + 400);
      if (!rest) return { t: 'eof', v: '', line: this.line };
      const space = /^(?:[ \t\r]|\\\n)+/.exec(rest);
      if (space) { this.i += space[0].length; this.line += space[0].split('\n').length - 1; continue; }
      if (rest.startsWith('/*')) { const end = this.text.indexOf('*/', this.i + 2); if (end < 0) throw new SyntaxBad('EOF encountered in a comment.', this.line, true); this.line += this.text.slice(this.i, end).split('\n').length - 1; this.i = end + 2; continue; }
      if (rest[0] === '#') { const end = this.text.indexOf('\n', this.i); this.i = end < 0 ? this.text.length : end; continue; }
      if (rest[0] === '\n') { this.i++; this.line++; return { t: 'newline', v: '\n', line: this.line }; }
      if (rest[0] === '"') { const end = this.text.indexOf('"', this.i + 1); if (end < 0) throw new SyntaxBad('syntax error', this.line, true); const v = this.text.slice(this.i + 1, end); this.i = end + 1; this.line += v.split('\n').length - 1; return { t: 'str', v, line: this.line }; }
      const number = /^(?:[0-9A-F]+(?:\.[0-9A-F]*)?|\.[0-9A-F]+)/.exec(rest);
      const v = number?.[0] ?? /^[a-z][a-z0-9_]*/.exec(rest)?.[0] ?? /^(?:[-+*/%^=<>!]=|\+\+|--|&&|\|\||[-+*/%^=<>!(){}[\];,.])/.exec(rest)?.[0];
      if (!v) { this.illegal.push({ c: rest[0], line: this.line }); this.i += String.fromCodePoint(rest.codePointAt(0)!).length; continue; }
      this.i += v.length;
      return { t: number ? 'num' : /^[a-z]/.test(v) ? 'name' : 'op', v, line: this.line };
    }
  }
}
class Parser {
  r: Reader; loops = 0; inside = false;
  constructor(r: Reader) { this.r = r; }
  is(v: string) { const token = this.r.peek(); return token.v === v && token.t !== 'str' && token.t !== 'num'; }
  take(v: string) { if (!this.is(v)) return false; this.r.next(); return true; }
  need(v: string) { if (!this.take(v)) this.bad(); }
  bad(message = 'syntax error'): never { const token = this.r.peek(); throw new SyntaxBad(message, token.line, token.t === 'eof'); }
  lines() { while (this.r.peek().t === 'newline') this.r.next(); }
  // One line of input (a line may hold several statements, and a block several lines). Null at the end.
  item(): Stmt[] | null {
    const out: Stmt[] = [];
    if (this.r.peek().t === 'eof') return null;
    if (this.is('define')) return [this.define()];
    for (;;) {
      const token = this.r.peek();
      if (token.t === 'newline') { this.r.next(); return out; }
      if (token.t === 'eof') return out;
      if (this.take(';')) continue;
      out.push(this.statement());
      const after = this.r.peek();
      if (after.t !== 'newline' && after.t !== 'eof' && !this.is(';')) this.bad();
    }
  }
  names(close: string): string[] {
    const out: string[] = [];
    while (!this.is(close) && this.r.peek().t !== 'newline') { const token = this.r.next(); if (token.t !== 'name') this.bad(); out.push(this.take('[') ? (this.need(']'), `${token.v}[]`) : token.v); if (!this.take(',')) break; }
    return out;
  }
  define(): Stmt {
    this.r.next(); this.take('void');
    const name = this.r.next();
    if (name.t !== 'name' || WORDS.has(name.v)) this.bad();
    this.need('('); const params = this.names(')'); this.need(')'); this.lines(); this.need('{'); this.lines();
    let autos: string[] = [];
    if (this.take('auto')) { autos = this.names(';'); if (!this.take(';') && this.r.peek().t !== 'newline') this.bad(); }
    this.inside = true;
    const body = this.block();
    this.inside = false;
    return { t: 'define', name: name.v, params, autos, body };
  }
  block(): Stmt[] {
    const out: Stmt[] = [];
    for (;;) { while (this.r.peek().t === 'newline' || this.is(';')) this.r.next(); if (this.take('}')) return out; out.push(this.statement()); if (!this.is('}') && !this.is(';') && this.r.peek().t !== 'newline') this.bad(); }
  }
  body(loop: boolean): Stmt { this.lines(); if (loop) this.loops++; try { return this.is(';') ? { t: 'nothing' } : this.statement(); } finally { if (loop) this.loops--; } }
  statement(): Stmt {
    const token = this.r.peek();
    if (token.t === 'str') { this.r.next(); return { t: 'string', text: token.v }; }
    if (this.take('{')) return { t: 'block', body: this.block() };
    if (token.t === 'name') {
      switch (token.v) {
        case 'if': {
          this.r.next(); this.need('('); const c = this.expr(); this.need(')');
          const a = this.body(false);
          // "else" may stand after a ; on the same line.
          const saved = { i: this.r.i, line: this.r.line, ahead: this.r.ahead };
          if (this.is(';')) this.r.next();
          if (this.take('else')) return { t: 'if', c, a, b: this.body(false) };
          Object.assign(this.r, saved);
          return { t: 'if', c, a, b: null };
        }
        case 'while': { this.r.next(); this.need('('); const c = this.expr(); this.need(')'); return { t: 'for', init: null, c, step: null, body: this.body(true) }; }
        case 'for': { this.r.next(); this.need('('); const part = (close: string) => { const v = this.is(close) ? null : this.expr(); this.need(close); return v; }; const init = part(';'), c = part(';'), step = part(')'); return { t: 'for', init, c, step, body: this.body(true) }; }
        case 'break': case 'continue': this.r.next(); if (!this.loops) throw new SyntaxBad(token.v === 'break' ? 'Break outside a for/while' : 'Continue outside a for', token.line); return { t: token.v };
        case 'quit': case 'halt': this.r.next(); return { t: token.v };
        case 'limits': case 'warranty': this.r.next(); return { t: 'nothing' };
        case 'return': { this.r.next(); if (!this.inside) throw new SyntaxBad('Return outside of a function.', token.line); const v = this.r.peek().t === 'newline' || this.is(';') || this.is('}') ? null : this.expr(); return { t: 'return', v }; }
        case 'print': { this.r.next(); const items: (Expr | string)[] = []; do { const one = this.r.peek(); if (one.t === 'str') { this.r.next(); items.push(one.v); } else items.push(this.expr()); } while (this.take(',')); return { t: 'print', items }; }
        case 'auto': case 'define': case 'else': this.bad();
      }
    }
    return { t: 'expr', v: this.expr() };
  }
  expr(): Expr { let a = this.and(); while (this.take('||')) a = { t: 'binary', op: '||', a, b: this.and() }; return a; }
  and(): Expr { let a = this.not(); while (this.take('&&')) a = { t: 'binary', op: '&&', a, b: this.not() }; return a; }
  not(): Expr { return this.take('!') ? { t: 'not', v: this.not() } : this.relation(); }
  relation(): Expr { let a = this.assign(); for (;;) { const op = ['<', '<=', '>', '>=', '==', '!='].find(v => this.is(v)); if (!op) return a; this.r.next(); a = { t: 'binary', op, a, b: this.assign() }; } }
  assign(): Expr {
    const a = this.sum(), op = ['=', '+=', '-=', '*=', '/=', '%=', '^='].find(v => this.is(v));
    if (!op) return a;
    if (!['var', 'item', 'special'].includes(a.t)) this.bad();
    this.r.next();
    return { t: 'assign', op: op.slice(0, -1), to: a, v: this.assign() };
  }
  sum(): Expr { let a = this.product(); while (this.is('+') || this.is('-')) a = { t: 'binary', op: this.r.next().v, a, b: this.product() }; return a; }
  product(): Expr { let a = this.power(); while (this.is('*') || this.is('/') || this.is('%')) a = { t: 'binary', op: this.r.next().v, a, b: this.power() }; return a; }
  // -2^2 is 4 here: a sign belongs to its number.
  power(): Expr { const a = this.unary(); return this.take('^') ? { t: 'binary', op: '^', a, b: this.power() } : a; }
  unary(): Expr { return this.take('-') ? { t: 'neg', v: this.unary() } : this.primary(); }
  primary(): Expr {
    if (this.is('++') || this.is('--')) { const by = this.r.next().v === '++' ? 1 : -1, to = this.primary(); if (!['var', 'item', 'special'].includes(to.t)) this.bad(); return { t: 'step', by, before: true, to }; }
    const token = this.r.peek();
    if (token.t === 'num') { this.r.next(); return { t: 'num', text: token.v }; }
    if (this.take('(')) { const v = this.expr(); this.need(')'); return { t: 'group', v }; }
    if (this.take('.')) return { t: 'special', name: 'last' };
    if (token.t !== 'name') this.bad();
    if (WORDS.has(token.v) && !['length', 'sqrt', 'scale', 'ibase', 'obase', 'last', 'read'].includes(token.v)) this.bad();
    this.r.next();
    let out: Expr;
    if (token.v !== 'last' && token.v !== 'ibase' && token.v !== 'obase' && this.take('(')) {
      const args: Expr[] = [];
      while (!this.is(')')) { args.push(this.argument()); if (!this.take(',')) break; }
      this.need(')');
      out = { t: 'call', name: token.v, args };
      return out;
    }
    if (['length', 'sqrt', 'read'].includes(token.v)) this.bad();
    if (this.take('[')) { const at = this.expr(); this.need(']'); out = { t: 'item', name: token.v, at }; } else out = WORDS.has(token.v) ? { t: 'special', name: token.v as 'scale' } : { t: 'var', name: token.v };
    if (this.is('++') || this.is('--')) return { t: 'step', by: this.r.next().v === '++' ? 1 : -1, before: false, to: out };
    return out;
  }
  // An argument may be a whole array: f(a[]).
  argument(): Expr {
    const saved = { i: this.r.i, line: this.r.line, ahead: this.r.ahead }, token = this.r.peek();
    if (token.t === 'name') { this.r.next(); if (this.take('[') && this.take(']')) return { t: 'array', name: token.v }; Object.assign(this.r, saved); }
    return this.expr();
  }
}

class Calc {
  vars = new Map<string, Num>(); arrays = new Map<string, Map<string, Num>>(); functions = new Map<string, Extract<Stmt, { t: 'define' }>>();
  scale = 0; ibase = 10; obase = 10; last: Num = whole(0); math: boolean; out: (text: string) => void; warn: (text: string) => void; steps = 0; column = 0; depth = 0;
  constructor(math: boolean, out: (text: string) => void, warn: (text: string) => void) { this.math = math; this.out = out; this.warn = warn; if (math) this.scale = 20; }
  number(text: string): Num {
    const [a, b = ''] = text.split('.'), digits = a + b, base = BigInt(this.ibase);
    const value = (c: string) => { const n = parseInt(c, 16); return digits.length === 1 ? n : Math.min(n, this.ibase - 1); };
    if (this.ibase === 10) return { v: BigInt([...digits].map(value).join('') || '0'), s: b.length };
    let n = 0n;
    for (const c of a) n = n * base + BigInt(value(c));
    let part = 0n;
    for (const c of b) part = part * base + BigInt(value(c));
    return b ? { v: n * ten(b.length) + part * ten(b.length) / base ** BigInt(b.length), s: b.length } : whole(n);
  }
  text(n: Num): string {
    const sign = n.v < 0n ? '-' : '', v = n.v < 0n ? -n.v : n.v;
    if (v === 0n) return '0';
    const int = v / ten(n.s), rest = v % ten(n.s);
    if (this.obase === 10) return sign + (int ? String(int) : '') + (n.s ? `.${String(rest).padStart(n.s, '0')}` : '') || '0';
    const base = BigInt(this.obase), width = String(this.obase - 1).length, digit = (d: bigint) => this.obase > 16 ? ` ${String(d).padStart(width, '0')}` : d.toString(16).toUpperCase();
    let out = '';
    for (let k = int; k > 0n; k /= base) out = digit(k % base) + out;
    if (n.s) { out += '.'; let part = rest; for (let t = 1n; String(t).length <= n.s; t *= base) { part *= base; out += digit(part / ten(n.s)); part %= ten(n.s); } }
    return sign + out;
  }
  // Long numbers go on in the next line after a \.
  show(text: string) {
    for (const c of text) { if (c === '\n') { this.column = 0; this.out(c); continue; } if (this.column >= 68 && text.length > 68) { this.out('\\\n'); this.column = 0; } this.out(c); this.column++; }
  }
  divide(a: Num, b: Num, s: number): Num { if (b.v === 0n) throw new RunBad('Divide by zero'); return { v: a.v * ten(s + b.s) / (b.v * ten(a.s)), s }; }
  binary(op: string, a: Num, b: Num): Num {
    const s = Math.max(a.s, b.s);
    switch (op) {
      case '+': return { v: rescale(a, s).v + rescale(b, s).v, s };
      case '-': return { v: rescale(a, s).v - rescale(b, s).v, s };
      case '*': return rescale({ v: a.v * b.v, s: a.s + b.s }, Math.min(a.s + b.s, Math.max(this.scale, s)));
      case '/': return this.divide(a, b, this.scale);
      case '%': { if (b.v === 0n) throw new RunBad('Modulo by zero'); const r = Math.max(a.s, b.s + this.scale), q = this.divide(a, b, this.scale); return rescale(this.binaryExact(a, q, b), r); }
      case '^': {
        if (b.v % ten(b.s) !== 0n) this.warn('Runtime warning (func=(main), adr=8): non-zero scale in exponent');
        const n = Number(b.v / ten(b.s)), m = Math.abs(n);
        if (m > 100_000) throw new RunBad('exponent too large in raise');
        const p: Num = { v: a.v ** BigInt(m), s: a.s * m };
        return n < 0 ? this.divide(whole(1), p, this.scale) : rescale(p, Math.min(a.s * m, Math.max(this.scale, a.s)));
      }
    }
    const d = compare(a, b);
    return whole(({ '<': d < 0, '<=': d <= 0, '>': d > 0, '>=': d >= 0, '==': d === 0, '!=': d !== 0 } as Record<string, boolean>)[op] ? 1 : 0);
  }
  // a - q × b, all its digits kept.
  binaryExact(a: Num, q: Num, b: Num): Num { const s = Math.max(a.s, q.s + b.s); return { v: rescale(a, s).v - rescale({ v: q.v * b.v, s: q.s + b.s }, s).v, s }; }
  table(name: string) { let table = this.arrays.get(name); if (!table) { table = new Map(); this.arrays.set(name, table); } return table; }
  get(e: Expr): Num {
    if (e.t === 'var') return this.vars.get(e.name) ?? whole(0);
    if (e.t === 'item') return this.table(e.name).get(String(rescale(this.ev(e.at), 0).v)) ?? whole(0);
    if (e.t === 'special') return e.name === 'last' ? this.last : whole(this[e.name]);
    throw new RunBad('bad assignment');
  }
  set(e: Expr, v: Num) {
    if (e.t === 'var') this.vars.set(e.name, v); else if (e.t === 'item') this.table(e.name).set(String(rescale(this.ev(e.at), 0).v), v);
    else if (e.t === 'special') {
      if (e.name === 'last') { this.last = v; return; }
      const n = Number(rescale(v, 0).v);
      if (e.name === 'scale') { if (n < 0) this.warn('Runtime warning (func=(main), adr=3): negative scale, set to 0'); this.scale = Math.max(0, n); } else if (e.name === 'ibase') this.ibase = Math.min(16, Math.max(2, n)); else this.obase = Math.max(2, n);
    }
  }
  ev(e: Expr): Num {
    if (++this.steps > 3_000_000) throw new Killed(2);
    switch (e.t) {
      case 'num': return this.number(e.text);
      case 'var': case 'item': case 'special': return this.get(e);
      case 'group': return this.ev(e.v);
      case 'neg': { const n = this.ev(e.v); return { v: -n.v, s: n.s }; }
      case 'not': return whole(this.ev(e.v).v === 0n ? 1 : 0);
      case 'assign': { const right = this.ev(e.v), v = e.op ? this.binary(e.op, this.get(e.to), right) : right; this.set(e.to, v); return v; }
      case 'step': { const old = this.get(e.to), v = this.binary('+', old, whole(e.by)); this.set(e.to, v); return e.before ? v : old; }
      case 'binary': {
        if (e.op === '&&' || e.op === '||') { const a = this.ev(e.a).v !== 0n, b = this.ev(e.b).v !== 0n; return whole((e.op === '&&' ? a && b : a || b) ? 1 : 0); }
        const a = this.ev(e.a);
        return this.binary(e.op, a, this.ev(e.b));
      }
      case 'call': return this.call(e.name, e.args);
      case 'array': throw new RunBad('bad argument');
    }
  }
  call(name: string, args: Expr[]): Num {
    if (name === 'sqrt') { const n = this.ev(args[0]); if (n.v < 0n) throw new RunBad('Square root of a negative number'); const s = Math.max(this.scale, n.s); return { v: squareRoot(n.v * ten(2 * s - n.s)), s }; }
    if (name === 'length') { const n = this.ev(args[0]), digits = String(n.v < 0n ? -n.v : n.v); return whole(Math.max(digits.length, n.s)); }
    if (name === 'scale') return whole(this.ev(args[0]).s);
    if (name === 'read') throw new RunBad('read() は練習用の環境では使えません');
    const fn = this.functions.get(name);
    if (!fn) { if (this.math && 'scale'.includes(name) && name.length === 1) return this.library(name, this.ev(args[0])); throw new RunBad(`Function ${name} not defined.`); }
    if (args.length !== fn.params.length) throw new RunBad('Parameter number mismatch');
    if (this.depth > 500) throw new RunBad('stack overflow');
    const values = args.map((arg, k) => fn.params[k].endsWith('[]') && arg.t === 'array' ? new Map(this.table(arg.name)) : this.ev(arg));
    const names = [...fn.params, ...fn.autos], saved = names.map(one => one.endsWith('[]') ? this.arrays.get(one.slice(0, -2)) : this.vars.get(one));
    names.forEach((one, k) => { const v = values[k]; if (one.endsWith('[]')) this.arrays.set(one.slice(0, -2), v instanceof Map ? v : new Map()); else this.vars.set(one, v && !(v instanceof Map) ? v : whole(0)); });
    this.depth++;
    try { for (const s of fn.body) this.run(s); return whole(0); } catch (error) { if (error instanceof Leave && error.kind === 'return') return error.v ?? whole(0); throw error; } finally {
      this.depth--;
      names.forEach((one, k) => { const old = saved[k]; if (one.endsWith('[]')) { if (old instanceof Map) this.arrays.set(one.slice(0, -2), old); else this.arrays.delete(one.slice(0, -2)); } else if (old && !(old instanceof Map)) this.vars.set(one, old); else this.vars.delete(one); });
    }
  }
  // -l: s, c, a, l and e, worked out with some digits to spare.
  library(name: string, x: Num): Num {
    const p = this.scale + 20 + (name === 'e' ? Math.abs(Number(rescale(x, 0).v)) : 0), one = ten(p), cut = (n: bigint): Num => rescale({ v: n, s: p }, this.scale), v = rescale(x, p).v;
    const times = (a: bigint, b: bigint) => a * b / one;
    const arctan = (z: bigint): bigint => {
      let y = z, k = 0;
      while ((y < 0n ? -y : y) > one / 10n) { y = y * one / (one + squareRoot((one + times(y, y)) * one)); k++; }
      let sum = 0n, power = y;
      for (let n = 1n; power !== 0n; n += 2n) { sum += (n % 4n === 1n ? power : -power) / n; power = times(power, times(y, y)); }
      return sum << BigInt(k);
    };
    const exponential = (z: bigint): bigint => { let y = z, k = 0; while ((y < 0n ? -y : y) > one / 4n) { y /= 2n; k++; } let sum = one, term = one; for (let n = 1n; term !== 0n; n++) { term = times(term, y) / n; sum += term; } for (; k; k--) sum = times(sum, sum); return sum; };
    switch (name) {
      case 'e': return cut(exponential(v));
      case 'a': return cut(arctan(v));
      case 'l': {
        if (v <= 0n) return rescale({ v: 1n - ten(this.scale), s: 0 }, this.scale);
        let y = v, k = 0;
        while (y > one * 11n / 10n || y < one * 9n / 10n) { y = squareRoot(y * one); k++; }
        const z = (y - one) * one / (y + one);
        let sum = 0n, power = z;
        for (let n = 1n; power !== 0n; n += 2n) { sum += power / n; power = times(power, times(z, z)); }
        return cut(sum << BigInt(k + 1));
      }
      case 's': case 'c': {
        const pi = arctan(one) * 4n;
        let y = (name === 'c' ? v + pi / 2n : v) % (2n * pi);
        if (y > pi) y -= 2n * pi;
        if (y < -pi) y += 2n * pi;
        let sum = 0n, term = y;
        for (let n = 1n; term !== 0n; n += 2n) { sum += term; term = -times(term, times(y, y)) / ((n + 1n) * (n + 2n)); }
        // The last digits are worn: a 1 or a 0 comes back as itself.
        const near = (sum + ten(10) / 2n) / ten(10) * ten(10);
        return cut(near);
      }
    }
    throw new RunBad(`Function ${name} not defined.`);
  }
  run(s: Stmt): void {
    switch (s.t) {
      case 'expr': { const v = this.ev(s.v); if (s.v.t !== 'assign') { this.last = v; this.show(`${this.text(v)}\n`); } return; }
      case 'string': this.show(s.text); return;
      case 'print': for (const item of s.items) { if (typeof item !== 'string') { const v = this.ev(item); this.last = v; this.show(this.text(v)); } else this.show(item.replace(/\\([abfnqrt\\])/g, (_, c: string) => ({ a: '\u0007', b: '\b', f: '\f', n: '\n', q: '"', r: '\r', t: '\t', '\\': '\\' } as Record<string, string>)[c])); } return;
      case 'block': for (const one of s.body) this.run(one); return;
      case 'if': if (this.ev(s.c).v !== 0n) this.run(s.a); else if (s.b) this.run(s.b); return;
      case 'for':
        if (s.init) this.ev(s.init);
        while (!s.c || this.ev(s.c).v !== 0n) {
          if (++this.steps > 3_000_000) throw new Killed(2);
          try { this.run(s.body); } catch (error) { if (!(error instanceof Leave)) throw error; if (error.kind === 'break') return; if (error.kind !== 'continue') throw error; }
          if (s.step) this.ev(s.step);
        }
        return;
      case 'return': throw new Leave('return', s.v ? this.ev(s.v) : undefined);
      case 'break': case 'continue': case 'quit': case 'halt': throw new Leave(s.t);
      case 'define': this.functions.set(s.name, s);
    }
  }
}

async function bc(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['l|mathlib', 'q|quiet', 'i|interactive', 'w|warn', 's|standard'], {
    usage: '[options] [file ...]', does: '計算をします。小数点より下の桁数は scale で決めます（-l で、scale=20 と s c a l e の関数）。', version: 'bc 1.07.1',
    tail: 'usage: bc [options] [file ...]\n  -h  --help         print this usage and exit\n  -i  --interactive  force interactive mode\n  -l  --mathlib      use the predefined math routines\n  -q  --quiet        don\'t print initial banner\n  -s  --standard     non-standard bc constructs are errors\n  -w  --warn         warn about non-standard bc constructs\n  -v  --version      print version information and exit\n' });
  let held = '';
  const calc = new Calc(o.has('l'), text => { held += text; }, text => { flush(); ctx.err(`${text}\n`); });
  const flush = () => { ctx.out(held); held = ''; };
  // Runs a text, line by line. Says whether it ended bc, or stopped in the middle of something.
  const feed = (text: string, name: string, line: number, live: boolean): 'end' | 'more' | '' => {
    const reader = new Reader(text, line), parser = new Parser(reader);
    const strange = () => { for (const { c, line: at } of reader.illegal.splice(0)) { flush(); ctx.err(`${name} ${at}: illegal character: ${c}\n`); } };
    for (;;) {
      let item: Stmt[] | null;
      try { item = parser.item(); strange(); } catch (error) {
        if (!(error instanceof SyntaxBad)) throw error;
        if (live && error.more) return 'more';
        strange(); flush();
        ctx.err(`${name} ${error.line}: ${error.message}\n`);
        // The rest of the line is thrown away.
        if (reader.ahead?.t !== 'newline') { const end = reader.text.indexOf('\n', reader.i); if (end < 0) return ''; reader.i = end + 1; reader.line++; }
        reader.ahead = null; parser.loops = 0; parser.inside = false;
        continue;
      }
      if (item === null) return '';
      // quit counts as soon as it is read.
      if (item.some(s => s.t === 'quit')) { for (const s of item) { if (s.t === 'quit') break; calc.run(s); } flush(); return 'end'; }
      try { for (const s of item) calc.run(s); } catch (error) {
        flush();
        if (error instanceof Leave) { if (error.kind === 'halt' || error.kind === 'quit') return 'end'; } else if (error instanceof RunBad) ctx.err(`Runtime error (func=(main), adr=3): ${error.message}\n`); else throw error;
      }
      flush();
    }
  };
  for (const name of o.rest) {
    let text: string;
    try { text = readFile(ctx, name); } catch (error) { if (!(error instanceof FsError)) throw error; if (error.code === 'EISDIR') { ctx.err(`${name} 1: read() in flex scanner failed\n`); return 1; } ctx.err(`File ${name} is unavailable.\n`); return 1; }
    if (feed(text, name, 1, false) === 'end') return 0;
  }
  if (!ctx.in.tty) { feed(await ctx.in.all(), '(standard_in)', 1, false); return 0; }
  if (!o.has('q')) ctx.out('bc 1.07.1\nCopyright 1991-1994, 1997, 1998, 2000, 2004, 2006, 2008, 2012-2017 Free Software Foundation, Inc.\nThis is free software with ABSOLUTELY NO WARRANTY.\nFor details type `warranty\'. \n');
  let waiting = '', line = 1;
  for (;;) {
    const typed = await ctx.in.readLine();
    if (typed === null) return 0;
    waiting += `${typed}\n`;
    calc.steps = 0;
    const result = feed(waiting, '(standard_in)', line, true);
    if (result === 'end') return 0;
    if (result === 'more') continue;
    line += waiting.split('\n').length - 1; waiting = '';
  }
}
textPrograms({ bc });
