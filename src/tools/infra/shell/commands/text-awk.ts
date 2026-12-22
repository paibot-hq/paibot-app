// awk: mawk on Ubuntu (which counts bytes, not letters) and gawk on AlmaLinux, as far as one-liners and small programs go.
import { Buffer, Killed, Input, type Ctx } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { only } from '../world.ts';
import { formatDate } from '../zone.ts';
import { posixRegex, RegexError, type PosixRegExp } from '../regex.ts';
import { bin, isStdin, readFile, textPrograms, unbin, write } from './text-lib.ts';

// Reading the program
type Node =
  | { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'regex'; v: string }
  | { t: 'var'; name: string } | { t: 'index'; name: string; keys: Node[] } | { t: 'field'; of: Node }
  | { t: 'assign'; op: string; to: Node; v: Node } | { t: 'step'; by: 1 | -1; before: boolean; to: Node }
  | { t: 'unary'; op: '!' | '-' | '+'; v: Node } | { t: 'binary'; op: string; a: Node; b: Node } | { t: 'match'; not: boolean; a: Node; b: Node }
  | { t: 'and' | 'or'; a: Node; b: Node } | { t: 'cond'; c: Node; a: Node; b: Node } | { t: 'in'; keys: Node[]; name: string } | { t: 'group'; v: Node }
  | { t: 'call'; name: string; args: Node[] } | { t: 'builtin'; name: string; args: Node[] }
  | { t: 'getline'; to: Node | null; from: Node | null; command: boolean };
type Stmt =
  | { t: 'block'; body: Stmt[] } | { t: 'expr'; v: Node } | { t: 'print'; printf: boolean; args: Node[]; to: { op: string; name: Node } | null }
  | { t: 'if'; c: Node; a: Stmt; b: Stmt | null } | { t: 'while'; c: Node; body: Stmt; after: boolean } | { t: 'for'; init: Stmt | null; c: Node | null; step: Stmt | null; body: Stmt }
  | { t: 'forin'; name: string; array: string; body: Stmt } | { t: 'jump'; kind: 'next' | 'nextfile' | 'break' | 'continue' } | { t: 'exit' | 'return'; v: Node | null } | { t: 'delete'; name: string; keys: Node[] | null };
interface Rule { begin?: boolean; end?: boolean; from: Node | null; to: Node | null; body: Stmt | null; on: boolean }
interface Func { params: string[]; body: Stmt }
interface Token { t: 'num' | 'str' | 'regex' | 'name' | 'func' | 'word' | 'op' | 'newline' | 'eof'; v: string; line: number; at: number }

// `partial`: what a printf had made before it failed.
// `at`: where in the program a syntax error stands, which gawk points to.
class AwkError extends Error { partial = ''; at = -1; }
const WORDS = new Set(['BEGIN', 'END', 'function', 'func', 'if', 'else', 'while', 'for', 'do', 'break', 'continue', 'next', 'nextfile', 'exit', 'return', 'delete', 'in', 'getline', 'print', 'printf']);
const BUILTINS: Record<string, [number, number]> = { length: [0, 1], substr: [2, 3], index: [2, 2], split: [2, 3], sub: [2, 3], gsub: [2, 3], match: [2, 2], sprintf: [1, 99], toupper: [1, 1], tolower: [1, 1], sin: [1, 1], cos: [1, 1], atan2: [2, 2], exp: [1, 1], log: [1, 1], sqrt: [1, 1], int: [1, 1], rand: [0, 0], srand: [0, 1], system: [1, 1], close: [1, 1], fflush: [0, 1], systime: [0, 0], strftime: [0, 2] };
const GAWK: Record<string, [number, number]> = { gensub: [3, 4], asort: [1, 2], asorti: [1, 2] };
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', a: '\u0007', b: '\b', f: '\f', v: '\v' };
const unescape = (text: string) => text.replace(/\\(?:([0-7]{1,3})|([\s\S]))/g, (whole, octal?: string, c?: string) => octal ? String.fromCharCode(parseInt(octal, 8) & 255) : c === '\n' ? '' : ESCAPES[c!] ?? whole);

function lex(source: string, gawk: boolean): Token[] {
  const out: Token[] = [];
  let i = 0, line = 1;
  const push = (t: Token['t'], v: string) => { out.push({ t, v, line, at: i }); };
  while (i < source.length) {
    const c = source[i], rest = source.slice(i, i + 200);
    if (c === '\n') { push('newline', '\n'); line++; i++; continue; }
    if (/[ \t\r]/.test(c)) { i++; continue; }
    if (rest.startsWith('\\\n')) { i += 2; line++; continue; }
    if (c === '#') { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < source.length && source[j] !== '"') { if (source[j] === '\n') break; j += source[j] === '\\' ? 2 : 1; }
      if (source[j] !== '"') throw new AwkError(`line ${line}: runaway string constant ${source.slice(i, Math.min(i + 11, j))} ...`);
      push('str', unescape(source.slice(i + 1, j)));
      i = j + 1; continue;
    }
    const last = out[out.length - 1];
    if (c === '/' && !(last && (['num', 'str', 'name', 'regex'].includes(last.t) || (last.t === 'func') || [')', ']', '$', '++', '--'].includes(last.v)))) {
      let j = i + 1, inside = false;
      while (j < source.length && (source[j] !== '/' || inside)) {
        if (source[j] === '\n') break;
        if (source[j] === '\\') j++; else if (source[j] === '[' && !inside) { inside = true; if (source[j + 1] === '^') j++; if (source[j + 1] === ']') j++; } else if (source[j] === ']') inside = false;
        j++;
      }
      if (source[j] !== '/') throw new AwkError(`line ${line}: runaway regular expression ${source.slice(i, Math.min(i + 11, j))} ...`);
      push('regex', source.slice(i + 1, j).replace(/\\\//g, '/').replace(/\\"/g, '"'));
      i = j + 1; continue;
    }
    const n = /^(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/.exec(rest);
    if (n) { push('num', n[0]); i += n[0].length; continue; }
    const word = /^[A-Za-z_]\w*/.exec(rest);
    if (word) {
      const w = word[0];
      i += w.length;
      if (WORDS.has(w)) push('word', w === 'func' ? 'function' : w); else push(source[i] === '(' && !(w in BUILTINS) && !(gawk && w in GAWK) ? 'func' : 'name', w);
      continue;
    }
    const op = /^(?:\*\*=|\*\*|&&|\|\||\+\+|--|<=|>=|==|!=|!~|>>|[-+*/%^]=|[-+*/%^!~<>=?:,;(){}[\]$|])/.exec(rest);
    if (!op) throw new AwkError(`${line}: unexpected character '${c}'`);
    if (op[0].startsWith('**') && !gawk) { push('op', '*'); i++; continue; }
    push('op', op[0].replace('**', '^'));
    i += op[0].length;
  }
  push('newline', '\n');
  out[out.length - 1].line = line; line++;
  push('eof', '');
  return out;
}

class Parser {
  tokens: Token[]; i = 0; gawk: boolean;
  rules: Rule[] = []; functions = new Map<string, Func>(); calls: Token[] = [];
  constructor(source: string, gawk: boolean) { this.gawk = gawk; this.tokens = lex(source, gawk); this.program(); }
  get now() { return this.tokens[this.i]; }
  is(...values: string[]) { const { t, v } = this.now; return (t === 'op' || t === 'word') && values.includes(v); }
  take(value: string) { if (!this.is(value)) return false; this.i++; return true; }
  need(value: string) { if (!this.take(value)) this.bad(); }
  bad(): never { try { return this.wrong(); } catch (error) { if (error instanceof AwkError) error.at = this.now.at; throw error; } }
  wrong(): never {
    const { t, v, line } = this.now;
    if (t === 'eof' || (t === 'newline' && this.tokens[this.i + 1]?.t === 'eof')) {
      let open = 0;
      for (const token of this.tokens) if (token.t === 'op') open += token.v === '{' ? 1 : token.v === '}' ? -1 : 0;
      if (open > 0) throw new AwkError(`line ${this.tokens[this.tokens.length - 1].line}: missing } near end of file`);
    }
    if (v === '}' && t === 'op') throw new AwkError(`line ${line}: ${this.depth ? 'syntax error at or near }' : `extra '}'${this.tokens[this.i + 1].t === 'newline' ? `\nawk: line ${line}: syntax error at or near end of line` : ''}`}`);
    throw new AwkError(`line ${line}: syntax error at or near ${t === 'newline' || t === 'eof' ? 'end of line' : t === 'str' ? `"${v}"` : t === 'regex' ? `/${v}/` : v}`);
  }
  depth = 0; loops = 0; place: 'rule' | 'edge' | 'function' = 'rule';
  lines() { while (this.now.t === 'newline' || this.is(';')) this.i++; }
  breaks() { while (this.now.t === 'newline') this.i++; }
  program() {
    for (this.lines(); this.tokens[this.i].t !== 'eof'; this.lines()) {
      if (this.take('function')) {
        const { v, t } = this.now;
        if (t !== 'func' && t !== 'name') this.bad();
        this.i++;
        this.need('(');
        const params: string[] = [];
        while (!this.is(')')) { if (this.now.t !== 'name') this.bad(); params.push(this.now.v); this.i++; if (!this.take(',')) break; this.breaks(); }
        this.need(')');
        this.breaks();
        this.place = 'function';
        this.functions.set(v, { params, body: this.block() });
        continue;
      }
      const rule: Rule = { from: null, to: null, body: null, on: false };
      if (this.take('BEGIN')) rule.begin = true; else if (this.take('END')) rule.end = true;
      else if (!this.is('{')) { rule.from = this.expr(); if (this.take(',')) { this.breaks(); rule.to = this.expr(); } }
      this.place = rule.begin || rule.end ? 'edge' : 'rule';
      if (this.is('{')) rule.body = this.block(); else if (rule.begin || rule.end) this.bad(); else if (!['newline', 'eof'].includes(this.now.t) && !this.is(';')) this.bad();
      this.rules.push(rule);
    }
    for (const call of this.calls) if (!this.functions.has(call.v)) throw new AwkError(`line ${this.tokens[this.tokens.length - 1].line}: function ${call.v} never defined`);
  }
  block(): Stmt {
    this.need('{'); this.depth++;
    const body: Stmt[] = [];
    for (this.lines(); !this.is('}'); this.lines()) { if (this.now.t === 'eof') this.bad(); body.push(this.statement()); }
    this.i++; this.depth--;
    return { t: 'block', body };
  }
  // The end of a simple statement: ; or a new line, or a } to come.
  end() { if (this.now.t === 'newline') { this.i++; return; } if (this.take(';')) return; if (!this.is('}')) this.bad(); }
  loop(): Stmt { this.loops++; const body = this.body(); this.loops--; return body; }
  body(): Stmt { this.breaks(); if (this.take(';')) return { t: 'block', body: [] }; return this.statement(); }
  statement(): Stmt {
    if (this.is('{')) return this.block();
    if (this.take('if')) {
      this.need('('); const c = this.expr(); this.need(')');
      const a = this.body(), back = this.i;
      this.lines();
      if (this.take('else')) return { t: 'if', c, a, b: this.body() };
      this.i = back;
      return { t: 'if', c, a, b: null };
    }
    if (this.take('while')) { this.need('('); const c = this.expr(); this.need(')'); return { t: 'while', c, body: this.loop(), after: false }; }
    if (this.take('do')) { const body = this.loop(); this.lines(); this.need('while'); this.need('('); const c = this.expr(); this.need(')'); this.end(); return { t: 'while', c, body, after: true }; }
    if (this.take('for')) {
      this.need('(');
      const [a, b, c, d] = this.tokens.slice(this.i, this.i + 4);
      if (a.t === 'name' && b.v === 'in' && b.t === 'word' && c.t === 'name' && d.v === ')') { this.i += 4; return { t: 'forin', name: a.v, array: c.v, body: this.loop() }; }
      const init = this.is(';') ? null : this.simple(); this.need(';'); this.breaks();
      const test = this.is(';') ? null : this.expr(); this.need(';'); this.breaks();
      const step = this.is(')') ? null : this.simple(); this.need(')');
      return { t: 'for', init, c: test, step, body: this.loop() };
    }
    const s = this.simple();
    this.end();
    return s;
  }
  simple(): Stmt {
    for (const kind of ['next', 'nextfile', 'break', 'continue'] as const) {
      const { line } = this.now;
      if (!this.take(kind)) continue;
      if (kind.startsWith('next') && this.place !== 'rule') throw new AwkError(`line ${line}: improper use of ${kind}`);
      if (!kind.startsWith('next') && !this.loops) throw new AwkError(`line ${line}: ${kind} statement outside of loop`);
      return { t: 'jump', kind };
    }
    if (this.is('return') && this.place !== 'function') throw new AwkError(`line ${this.now.line}: return outside function body`);
    for (const kind of ['exit', 'return'] as const) if (this.take(kind)) return { t: kind, v: this.now.t === 'newline' || this.is(';', '}') ? null : this.expr() };
    if (this.take('delete')) { const { v, t } = this.now; if (t !== 'name') this.bad(); this.i++; return { t: 'delete', name: v, keys: this.take('[') ? this.list(']') : null }; }
    if (this.is('print', 'printf')) {
      const printf = this.now.v === 'printf';
      this.i++;
      let args: Node[] = [];
      const done = () => this.now.t === 'newline' || this.is(';', '}', '>', '>>', '|');
      if (!done()) {
        // print (a, b) > "file": the brackets belong to print, not to an expression.
        const back = this.i;
        let whole = false;
        if (this.take('(')) { try { args = this.list(')'); whole = done(); } catch (error) { if (!(error instanceof AwkError)) throw error; } }
        if (!whole) { this.i = back; args = [this.expr(true)]; while (this.take(',')) { this.breaks(); args.push(this.expr(true)); } }
      }
      let to: { op: string; name: Node } | null = null;
      if (this.is('>', '>>', '|')) { const op = this.now.v; this.i++; to = { op, name: this.expr(true) }; }
      return { t: 'print', printf, args, to };
    }
    return { t: 'expr', v: this.expr() };
  }
  list(close: string): Node[] {
    const out: Node[] = [];
    this.breaks();
    while (!this.is(close)) { out.push(this.expr()); this.breaks(); if (!this.take(',')) break; this.breaks(); }
    this.need(close);
    return out;
  }
  // `noGt`: in a print's list, > starts a redirection.
  expr(noGt = false): Node {
    const left = this.or(noGt);
    if (this.is('?')) { this.i++; this.breaks(); const a = this.expr(noGt); this.breaks(); this.need(':'); this.breaks(); return { t: 'cond', c: left, a, b: this.expr(noGt) }; }
    if (this.is('=', '+=', '-=', '*=', '/=', '%=', '^=')) {
      // "a == b = c" and the like: only the last part can be given a value.
      const op = this.now.v;
      if (!['var', 'index', 'field'].includes(left.t)) this.bad();
      this.i++; this.breaks();
      return { t: 'assign', op: op.slice(0, -1), to: left, v: this.expr(noGt) };
    }
    return left;
  }
  or(noGt: boolean): Node { let a = this.and(noGt); while (this.take('||')) { this.breaks(); a = { t: 'or', a, b: this.and(noGt) }; } return a; }
  and(noGt: boolean): Node { let a = this.within(noGt); while (this.take('&&')) { this.breaks(); a = { t: 'and', a, b: this.within(noGt) }; } return a; }
  within(noGt: boolean): Node {
    let a = this.matching(noGt);
    while (this.take('in')) { const { v, t } = this.now; if (t !== 'name') this.bad(); this.i++; a = { t: 'in', keys: [a], name: v }; }
    return a;
  }
  matching(noGt: boolean): Node {
    let a = this.compare(noGt);
    while (this.is('~', '!~')) { const not = this.now.v === '!~'; this.i++; a = { t: 'match', not, a, b: this.compare(noGt) }; }
    return a;
  }
  compare(noGt: boolean): Node {
    let a = this.concat();
    for (;;) {
      if (this.is('<', '<=', '==', '!=', '>=') || (!noGt && this.is('>'))) { const op = this.now.v; this.i++; a = { t: 'binary', op, a, b: this.concat() }; continue; }
      if (this.is('|') && this.tokens[this.i + 1].v === 'getline') { this.i += 2; a = { t: 'getline', to: this.target(), from: a, command: true }; continue; }
      return a;
    }
  }
  concat(): Node {
    let a = this.sum();
    while (['num', 'str', 'regex', 'name', 'func'].includes(this.now.t) || this.is('$', '(', '!', '-', '+', '++', '--')) { if (this.is('!') ) break; a = { t: 'binary', op: ' ', a, b: this.sum() }; }
    return a;
  }
  sum(): Node { let a = this.product(); while (this.is('+', '-')) { const op = this.now.v; this.i++; a = { t: 'binary', op, a, b: this.product() }; } return a; }
  product(): Node { let a = this.unary(); while (this.is('*', '/', '%')) { const op = this.now.v; this.i++; a = { t: 'binary', op, a, b: this.unary() }; } return a; }
  unary(): Node {
    for (const op of ['!', '-', '+'] as const) if (this.take(op)) return { t: 'unary', op, v: this.unary() };
    return this.power();
  }
  power(): Node {
    const a = this.postfix();
    if (!this.take('^')) return a;
    // Right to left, and -x may stand on the right.
    return { t: 'binary', op: '^', a, b: this.is('-', '+', '!') ? this.unary() : this.power() };
  }
  postfix(): Node {
    const a = this.primary();
    if (this.is('++', '--') && ['var', 'index', 'field'].includes(a.t)) { const by = this.now.v === '++' ? 1 : -1; this.i++; return { t: 'step', by, before: false, to: a }; }
    return a;
  }
  // What getline fills, when something is named.
  target(): Node | null { return this.now.t === 'name' && !(this.now.v in BUILTINS) || this.is('$') ? this.primary() : null; }
  primary(): Node {
    const { t, v } = this.now;
    if (t === 'num') { this.i++; return { t: 'num', v: /^0x/i.test(v) && !this.gawk ? 0 : Number(v) }; }
    if (t === 'str') { this.i++; return { t: 'str', v }; }
    if (t === 'regex') { this.i++; return { t: 'regex', v }; }
    if (t === 'func') { this.calls.push(this.now); this.i += 2; return { t: 'call', name: v, args: this.list(')') }; }
    if (t === 'name') {
      const table = v in BUILTINS ? BUILTINS : this.gawk && v in GAWK ? GAWK : null;
      if (table) {
        this.i++;
        const args = this.take('(') ? this.list(')') : v === 'length' ? [] : this.bad();
        if (v === 'length' && args.length > 1) throw new AwkError(`line ${this.now.line}: syntax error at or near ,`);
        if (args.length < table[v][0] || args.length > table[v][1]) throw new AwkError(`line ${this.now.line}: wrong number of arguments in call to ${v}`);
        return { t: 'builtin', name: v, args };
      }
      this.i++;
      return this.take('[') ? { t: 'index', name: v, keys: this.list(']') } : { t: 'var', name: v };
    }
    if (this.take('$')) {
      if (this.is('++', '--')) { const by = this.now.v === '++' ? 1 : -1; this.i++; return { t: 'field', of: { t: 'step', by, before: true, to: this.primary() } }; }
      return { t: 'field', of: this.is('-', '+', '!') ? this.unary() : this.primary() };
    }
    if (this.is('++', '--')) { const by = v === '++' ? 1 : -1; this.i++; const to = this.primary(); if (!['var', 'index', 'field'].includes(to.t)) this.bad(); return { t: 'step', by, before: true, to }; }
    if (this.take('(')) {
      const items = this.list(')');
      if (!items.length) this.bad();
      if (this.is('in') && items.length > 1) { this.i++; const name = this.now; if (name.t !== 'name') this.bad(); this.i++; return { t: 'in', keys: items, name: name.v }; }
      if (items.length > 1) { this.i--; this.bad(); }
      return { t: 'group', v: items[0] };
    }
    if (this.take('getline')) { const to = this.target(); return { t: 'getline', to, from: this.take('<') ? this.postfix() : null, command: false }; }
    return this.bad();
  }
}

// Values: a number, a string, a string that also counts as a number (a field that looks like one), or nothing yet.
interface Both { s: string; n: number }
type Value = number | string | Both | undefined;
// An array also knows which keys were given as numbers: mawk keeps those apart, which shows in the order of `for (k in a)`.
class Table extends Map<string, Value> { numbers = new Set<string>(); }
interface Cell { v?: Value; table?: Table; from?: Cell }
// Ends the program there and then, with status 2.
class Quit extends Error {}
class Jump extends Error { kind: string; v: Value; constructor(kind: string, v?: Value) { super(kind); this.kind = kind; this.v = v; } }

const LOOKS = /^[ \t\n\r\f\v]*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?[ \t\n\r\f\v]*$/;
const given = (s: string): Value => LOOKS.test(s) ? { s, n: Number(s) } : s;
const num = (v: Value): number => typeof v === 'number' ? v : v === undefined ? 0 : typeof v === 'string' ? Number(/^[ \t\n\r\f\v]*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/.exec(v)?.[1] ?? 0) : v.n;
const truth = (v: Value): boolean => typeof v === 'number' ? v !== 0 : v === undefined ? false : typeof v === 'string' ? v !== '' : v.n !== 0;

// C's printf for one value.
const infinite = (n: number) => Number.isNaN(n) ? '-nan' : n > 0 ? 'inf' : '-inf';
export function formatNumber(letter: string, precision: number | undefined, n: number, alternative = false): string {
  if (!Number.isFinite(n)) return infinite(n);
  const p = precision ?? 6;
  const exponent = (text: string) => text.replace(/e([-+])(\d)$/, 'e$10$2');
  switch (letter) {
    case 'f': return n.toFixed(Math.min(p, 100));
    case 'e': return exponent(n.toExponential(Math.min(p, 100)));
  }
  if (n === 0) return '0';
  const digits = Math.max(1, p), x = Number(n.toExponential(digits - 1).split('e')[1]);
  const text = x < -4 || x >= digits ? n.toExponential(digits - 1) : n.toFixed(Math.max(0, digits - 1 - x));
  return exponent(alternative || !text.includes('.') ? text : text.replace(/\.?0+(?=e|$)/, ''));
}
const NEEDED = (format: string) => `not enough arguments passed to printf("${format}")`;
function sprintf(format: string, args: Value[], text: (v: Value) => string, fail: (message: string) => never): string {
  let k = 0;
  let done = 0, made = '';
  const next = (): Value => { if (k >= args.length) stop(NEEDED(format)); return args[k++]; };
  const stop = (message: string): never => { try { return fail(message); } catch (error) { if (error instanceof AwkError) error.partial = made + format.slice(done, format.indexOf('%', done)); throw error; } };
  const one = (whole: string, flags: string, w: string, p: string | undefined, letter: string): string => {
    if (letter === '%' && whole === '%%') return '%';
    let width = w === '*' ? Math.trunc(num(next())) : Number(w || 0), left = flags.includes('-');
    if (width < 0) { left = true; width = -width; }
    const precision = p === undefined ? undefined : p === '*' ? Math.trunc(num(next())) : Number(p || 0);
    let body: string, numeric = true;
    switch (letter) {
      case 'd': case 'i': { const n = Math.trunc(num(next())); body = Number.isFinite(n) ? BigInt.asIntN(64, BigInt(Math.max(-(2 ** 63), Math.min(n, 2 ** 63 - 1024)))).toString() : n > 0 ? '9223372036854775807' : '-9223372036854775808'; if (precision !== undefined) body = body.replace(/\d+/, d => d.padStart(precision, '0')); break; }
      case 'o': case 'x': case 'X': case 'u': {
        const n = Math.trunc(num(next())), big = BigInt.asUintN(64, BigInt(Number.isFinite(n) ? n : 0));
        body = big.toString(letter === 'o' ? 8 : letter === 'u' ? 10 : 16);
        if (letter === 'X') body = body.toUpperCase();
        if (precision !== undefined) body = body.padStart(precision, '0');
        if (flags.includes('#') && n !== 0) body = (letter === 'o' ? '0' : letter === 'u' ? '' : `0${letter}`) + body;
        break;
      }
      case 'e': case 'f': case 'g': case 'E': case 'F': case 'G': body = formatNumber(letter.toLowerCase(), precision, num(next()), flags.includes('#')); if (letter < 'a') body = body.toUpperCase(); break;
      case 'c': { const v = next(); body = typeof v === 'number' ? String.fromCharCode(v & 0xffff) : text(v).slice(0, 1) || '\u0000'; numeric = false; break; }
      case 's': body = text(next()); if (precision !== undefined) body = body.slice(0, precision); numeric = false; break;
      default: return stop(`improper conversion(number ${k + 1}) in printf("${format}")`);
    }
    if (numeric && !body.startsWith('-') && 'dieEfFgG'.includes(letter)) body = (flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + body;
    if (left) return body.padEnd(width);
    if (numeric && flags.includes('0') && !(precision !== undefined && 'dioxXu'.includes(letter))) { const sign = /^[-+ ]?(?:0[xX])?/.exec(body)![0]; return sign + body.slice(sign.length).padStart(width - sign.length, '0'); }
    return body.padStart(width);
  };
  for (const m of format.matchAll(/%([-+ #0]*)(\*|\d*)(?:\.(\*|\d*))?(?:hh|h|ll|l|L)?([\s\S]|$)/g)) { const text_ = one(m[0], m[1], m[2], m[3], m[4]); made += format.slice(done, m.index) + text_; done = m.index + m[0].length; }
  return made + format.slice(done);
}

// The order mawk goes through an array in: by the hash of each key, in a table that doubles as it fills, the last used first.
// Keys given as numbers come from a table of their own, by their low bits, and are put in front.
function order(table: Table): string[] {
  let size = 64;
  while (table.size > size * 12) size *= 2;
  const hash = (key: string) => { let h = 0x811c9dc5; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ (key.charCodeAt(i) & 255), 0x01000193) >>> 0; return h % size; };
  const lists: string[][] = Array.from({ length: size }, () => []), numbers = [...table.keys()].filter(key => table.numbers.has(key)).reverse();
  for (const key of table.keys()) if (!table.numbers.has(key)) lists[hash(key)].unshift(key);
  for (const key of numbers.map((key, at) => ({ key, at })).sort((a, b) => (Number(a.key) & (size - 1)) - (Number(b.key) & (size - 1)) || a.at - b.at).map(({ key }) => key)) lists[hash(key)].unshift(key);
  return lists.flat();
}

// gawk's, near enough: numbers going up, then the rest as they came.
const plainOrder = (table: Table) => { const keys = [...table.keys()], number = (key: string) => /^\d+$/.test(key); return [...keys.filter(number).sort((a, b) => Number(a) - Number(b)), ...keys.filter(key => !number(key))]; };

class Awk {
  // mawk sees bytes, gawk letters.
  bytes: (text: string) => string; letters: (text: string) => string;
  ctx: Ctx; gawk: boolean; functions: Map<string, Func>; rules: Rule[];
  globals = new Map<string, Cell>(); locals: Map<string, Cell> | null = null;
  record = ''; fields: Value[] = []; nf = 0; split = true; joined = true;
  // What is still to read: the operands, then the text of the file now open.
  arg = 1; text = ''; at = 0; open = false; used = false; ended = false;
  sources = new Map<string, { text: string; at: number }>();
  writers = new Map<string, { op: string; text: string }>();
  pending = ''; status = 0; seed = 0; before = 0;
  ranges = new Set<Rule>();
  constructor(ctx: Ctx, parser: Parser, args: string[]) {
    this.ctx = ctx; this.gawk = parser.gawk; this.bytes = parser.gawk ? text => text : bin; this.letters = parser.gawk ? text => text : unbin; this.functions = parser.functions; this.rules = parser.rules;
    for (const [name, v] of Object.entries({ FS: ' ', OFS: ' ', ORS: '\n', RS: '\n', NR: 0, FNR: 0, NF: 0, RSTART: 0, RLENGTH: -1, SUBSEP: '\u001c', OFMT: '%.6g', CONVFMT: '%.6g', FILENAME: '' })) this.globals.set(name, { v });
    this.globals.set('ARGC', { v: args.length + 1 });
    this.globals.set('ARGV', { table: new Table([['0', 'awk'], ...args.map((arg, i): [string, Value] => [String(i + 1), given(this.bytes(arg))])]) });
    this.globals.set('ENVIRON', { table: new Table(ctx.sh.environment().map(([key, v]): [string, Value] => [key, given(this.bytes(v))])) });
  }
  get(name: string): Value { if (name === 'NF') this.parse(); return this.cell(name).v; }
  textOf(name: string) { return this.str(this.cell(name).v); }
  cell(name: string): Cell {
    const own = this.locals?.get(name);
    if (own) return own;
    let cell = this.globals.get(name);
    if (!cell) { cell = {}; this.globals.set(name, cell); }
    return cell;
  }
  table(name: string): Table {
    const cell = this.cell(name);
    if (!cell.table) { if (cell.v !== undefined) { throw new AwkError(`line 1: illegal reference to variable ${name}`); } const table = new Table(); for (let c: Cell | undefined = cell; c; c = c.from) c.table = table; }
    return cell.table!;
  }
  set(name: string, v: Value) {
    if (name === 'NF') { this.parse(); this.resize(Math.max(0, Math.trunc(num(v)))); this.joined = false; this.cell('NF').v = this.nf; return; }
    const cell = this.cell(name);
    if (cell.table) { throw new AwkError(`line 1: illegal reference to array ${name}`); }
    cell.v = v;
  }
  str(v: Value, format = 'CONVFMT'): string {
    if (typeof v === 'string') return v;
    if (v === undefined) return '';
    if (typeof v !== 'number') return v.s;
    if (Number.isInteger(v) && Math.abs(v) < 2 ** 63) return Object.is(v, -0) && this.gawk ? '-0' : BigInt(v).toString();
    const m = /^%(?:\.(\d+))?([efgd])$/.exec(this.str(this.globals.get(format)?.v) || '%.6g');
    if (m && m[2] !== 'd') return formatNumber(m[2], m[1] === undefined ? undefined : Number(m[1]), v);
    return sprintf(this.str(this.globals.get(format)?.v), [v], one => this.str(one), message => this.fail(message));
  }
  fail(message: string): never {
    this.parse();
    throw new AwkError(`run time error: ${message}\n\tFILENAME="${this.textOf('FILENAME')}" FNR=${this.textOf('FNR')} NR=${this.textOf('NR')}`);
  }
  regex(source: string): PosixRegExp {
    try { return posixRegex(source, { extended: true, global: true, sed: true, ascii: !this.gawk }); } catch (error) {
      if (!(error instanceof RegexError)) throw error;
      // What a pattern cannot begin with stands for itself here.
      try { return posixRegex(source, { extended: true, global: true, ascii: !this.gawk }); } catch { return this.fail(`regular expression compile failed (${error.message})\n${source}`); }
    }
  }

  // Records and fields
  setRecord(text: string) { this.record = text; this.split = false; this.joined = true; }
  pieces(text: string, by: string, isRegex = false): string[] {
    if (text === '') return [];
    if (by === ' ' && !isRegex) return text.split(/[ \t\n]+/).filter((part, i, all) => part !== '' || (i > 0 && i < all.length - 1));
    if (by === '') return [...text];
    if (by.length === 1 && !isRegex && by !== '\\') return text.split(by);
    const out: string[] = [], re = this.regex(by);
    let at = 0;
    for (const m of text.matchAll(re)) { if (!m[0]) continue; out.push(text.slice(at, m.index)); at = m.index + m[0].length; }
    return [...out, text.slice(at)];
  }
  parse() {
    if (this.split) return;
    this.split = true;
    const fs = this.textOf('FS');
    this.fields = (this.textOf('RS') === '' && fs !== ' ' ? this.record.split('\n').flatMap(line => this.pieces(line, fs)) : this.pieces(this.record, fs)).map(given);
    this.nf = this.fields.length;
    this.globals.get('NF')!.v = this.nf;
  }
  resize(n: number) { while (this.fields.length < n) this.fields.push(''); this.fields.length = n; this.nf = n; this.globals.get('NF')!.v = n; }
  whole(): string { if (!this.joined) { this.record = this.fields.map(field => this.str(field)).join(this.textOf('OFS')); this.joined = true; } return this.record; }
  field(n: number): Value {
    if (n < 0) this.fail(`negative field index $${n}`);
    if (n === 0) return given(this.whole());
    this.parse();
    return n > this.nf ? undefined : this.fields[n - 1];
  }
  setField(n: number, v: Value) {
    if (n < 0) this.fail(`negative field index $${n}`);
    if (n === 0) { this.setRecord(this.str(v)); this.parse(); return; }
    this.parse();
    if (n > this.nf) this.resize(n);
    this.fields[n - 1] = typeof v === 'number' ? this.str(v) === '' ? v : { s: this.str(v), n: v } : v;
    this.joined = false;
  }
  // The next record of a text, by RS.
  record_(source: { text: string; at: number }): string | null {
    const { text } = source, rs = this.textOf('RS');
    if (rs === '') while (text[source.at] === '\n') source.at++;
    if (source.at >= text.length) return null;
    let end = -1, size = 1;
    if (rs === '') { const m = /\n\n+/g; m.lastIndex = source.at; const hit = m.exec(text); if (hit) { end = hit.index; size = hit[0].length; } else if (text.endsWith('\n')) { end = text.length - 1; } } else if (rs.length === 1) end = text.indexOf(rs, source.at);
    else { const re = this.regex(rs); re.lastIndex = source.at; const hit = re.exec(text); if (hit) { end = hit.index; size = hit[0].length; } }
    const out = text.slice(source.at, end < 0 ? text.length : end);
    source.at = end < 0 ? text.length : end + size;
    return out;
  }
  // Goes on to the next file that opens; assignments among the operands are made on the way.
  async nextFile(): Promise<boolean> {
    for (;;) {
      const argc = num(this.globals.get('ARGC')!.v), argv = this.globals.get('ARGV')!.table!;
      if (this.arg >= argc) {
        if (this.used) { this.ended = true; return false; }
        this.used = true;
        this.source.text = this.bytes(await this.ctx.in.all()); this.source.at = 0;
        this.globals.get('FNR')!.v = 0;
        return true;
      }
      const name = this.str(argv.get(String(this.arg++)));
      if (name === '') continue;
      const assign = /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(name);
      if (assign) { this.set(assign[1], given(unescape(assign[2]))); continue; }
      this.used = true;
      const file = this.letters(name);
      let text: string;
      try { text = isStdin(file) ? await this.ctx.in.all() : readFile(this.ctx, file); } catch (error) {
        if (!(error instanceof FsError)) throw error;
        if (error.code === 'EISDIR') { if (this.gawk) { this.ctx.err(`awk: warning: command line argument \`${file}' is a directory: skipped\n`); continue; } throw new AwkError('read error (Is a directory)'); }
        this.ctx.err(this.gawk ? `awk: fatal: cannot open file \`${file}' for reading: ${error.message}\n` : `awk: cannot open "${file}" (${error.message})\n`);
        this.status = 2;
        if (this.gawk) throw new Quit();
        throw new Quit();
      }
      this.source.text = this.bytes(text); this.source.at = 0;
      this.globals.get('FILENAME')!.v = name; this.globals.get('FNR')!.v = 0;
      return true;
    }
  }
  source = { text: '', at: 0 };
  async nextRecord(): Promise<string | null> {
    for (;;) {
      if (this.open) { const record = this.record_(this.source); if (record !== null) return record; }
      if (this.ended || !await this.nextFile()) return null;
      this.open = true;
    }
  }
  count(...names: string[]) { for (const name of names) { const cell = this.globals.get(name)!; cell.v = num(cell.v) + 1; } }

  // Output. What is printed is held back until something else must come after it, so that a letter is never cut in two.
  flush() { if (this.pending) { this.ctx.out(this.letters(this.pending)); this.pending = ''; } }
  async shell(command: string, input: string | null, out: 'show' | 'keep'): Promise<{ text: string; status: number }> {
    const child = this.ctx.sh.fork(), buffer = new Buffer();
    if (input !== null) child.io.set(0, new Input(this.letters(input)));
    if (out === 'keep') child.io.set(1, buffer);
    return { status: await child.isolated(() => child.runText(this.letters(command))), text: this.bytes(buffer.text) };
  }
  async close(name: string): Promise<number> {
    const had = this.sources.delete(name), writer = this.writers.get(name);
    this.writers.delete(name);
    if (writer?.op === '|') { this.flush(); return (await this.shell(name, writer.text, 'show')).status; }
    return had || writer ? 0 : -1;
  }
  print(text: string, op?: string, name?: string) {
    if (!op) { this.pending += text; if (this.pending.length > 8192 && this.ctx.outTty) this.flush(); return; }
    if (name === '/dev/stdout' || name === '-') { this.pending += text; return; }
    if (name === '/dev/stderr') { this.flush(); this.ctx.err(this.letters(text)); return; }
    let writer = this.writers.get(name!);
    const file = this.letters(name!);
    if (!writer) {
      writer = { op, text: '' };
      if (op !== '|') { try { write(this.ctx, file, '', op === '>>'); } catch (error) { if (!(error instanceof FsError)) throw error; this.ctx.err(this.gawk ? `awk: fatal: cannot redirect to \`${file}': ${error.message}\n` : `awk: cannot open "${file}" for output (${error.message})\n`); throw new Jump('exit', 2); } }
      this.writers.set(name!, writer);
    }
    if (op === '|') writer.text += text; else write(this.ctx, file, this.letters(text), true);
  }

  // Expressions
  async key(keys: Node[]): Promise<string> { const parts: string[] = []; for (const key of keys) parts.push(this.str(await this.ev(key))); return parts.join(keys.length > 1 ? this.textOf('SUBSEP') : ''); }
  // The key of an element about to be used, which moves it to the front of its list.
  async touch(table: Table, keys: Node[]): Promise<string> {
    const v = keys.length === 1 ? await this.ev(keys[0]) : await this.key(keys), key = this.str(v), had = table.get(key);
    if (typeof v === 'number' && Number.isInteger(v) && !table.has(key)) table.numbers.add(key);
    if (table.delete(key)) table.set(key, had);
    return key;
  }
  async pattern(node: Node): Promise<PosixRegExp> { return this.regex(node.t === 'regex' ? node.v : this.str(await this.ev(node))); }
  async store(to: Node, v: Value) {
    if (to.t === 'var') this.set(to.name, v);
    else if (to.t === 'index') { const table = this.table(to.name); table.set(await this.touch(table, to.keys), v); } else if (to.t === 'field') this.setField(Math.trunc(num(await this.ev(to.of))), v);
    else if (to.t === 'group') await this.store(to.v, v);
  }
  compute(op: string, a: number, b: number): number {
    switch (op) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b; case '%': if (this.gawk && b === 0) this.fail('division by zero attempted in `%\''); return a % b; case '^': return a ** b;
    }
    if (this.gawk && b === 0) this.fail('division by zero attempted');
    return a / b;
  }
  async ev(node: Node): Promise<Value> {
    switch (node.t) {
      case 'num': case 'str': return node.v;
      case 'regex': return this.regex(node.v).test(this.whole()) ? 1 : 0;
      case 'var': { const v = this.get(node.name); if (v === undefined && this.cell(node.name).table) { throw new AwkError(`line 1: illegal reference to array ${node.name}`); } return v; }
      case 'index': { const table = this.table(node.name), key = await this.touch(table, node.keys); if (!table.has(key)) table.set(key, undefined); return table.get(key); }
      case 'field': return this.field(Math.trunc(num(await this.ev(node.of))));
      case 'group': return this.ev(node.v);
      case 'assign': {
        const right = await this.ev(node.v), v = node.op ? this.compute(node.op, num(await this.ev(node.to)), num(right)) : right;
        await this.store(node.to, v);
        return v;
      }
      case 'step': { const old = num(await this.ev(node.to)); await this.store(node.to, old + node.by); return node.before ? old + node.by : old; }
      case 'unary': { const v = await this.ev(node.v); return node.op === '!' ? truth(v) ? 0 : 1 : node.op === '-' ? 0 - num(v) : num(v); }
      case 'and': return truth(await this.ev(node.a)) && truth(await this.ev(node.b)) ? 1 : 0;
      case 'or': return truth(await this.ev(node.a)) || truth(await this.ev(node.b)) ? 1 : 0;
      case 'cond': return this.ev(truth(await this.ev(node.c)) ? node.a : node.b);
      case 'in': return this.table(node.name).has(await this.key(node.keys)) ? 1 : 0;
      case 'match': { const text = this.str(await this.ev(node.a)); return (await this.pattern(node.b)).test(text) !== node.not ? 1 : 0; }
      case 'binary': {
        const a = await this.ev(node.a), b = await this.ev(node.b);
        if (node.op === ' ') return this.str(a) + this.str(b);
        if (!/[<>=]/.test(node.op)) return this.compute(node.op, num(a), num(b));
        const numeric = typeof a !== 'string' && typeof b !== 'string', x = numeric ? num(a) : this.str(a), y = numeric ? num(b) : this.str(b);
        return ({ '<': x < y, '<=': x <= y, '>': x > y, '>=': x >= y, '==': x === y, '!=': x !== y } as Record<string, boolean>)[node.op] ? 1 : 0;
      }
      case 'getline': return this.getline(node);
      case 'call': return this.call(node.name, node.args);
      case 'builtin': return this.builtin(node.name, node.args);
    }
  }
  async getline(node: Extract<Node, { t: 'getline' }>): Promise<number> {
    let record: string | null;
    if (!node.from) {
      record = await this.nextRecord();
      if (record === null) return 0;
      this.count('NR', 'FNR');
    } else {
      const name = this.str(await this.ev(node.from));
      let source = this.sources.get(name);
      if (!source) {
        if (node.command) { this.flush(); source = { text: (await this.shell(name, null, 'keep')).text, at: 0 }; } else { try { source = { text: this.bytes(isStdin(name) ? await this.ctx.in.all() : readFile(this.ctx, this.letters(name))), at: 0 }; } catch (error) { if (error instanceof FsError) return -1; throw error; } }
        this.sources.set(name, source);
      }
      record = this.record_(source);
      if (record === null) return 0;
      if (node.command) this.count('NR');
    }
    if (node.to) await this.store(node.to, given(record)); else this.setRecord(record);
    return 1;
  }
  async call(name: string, args: Node[]): Promise<Value> {
    const fn = this.functions.get(name)!, locals = new Map<string, Cell>();
    if (args.length > fn.params.length) throw new AwkError(`line 1: too many arguments in call to ${name}`);
    for (let k = 0; k < fn.params.length; k++) {
      const arg = args[k];
      if (!arg) { locals.set(fn.params[k], {}); continue; }
      // An array goes by reference, and so does a name that may yet become one.
      if (arg.t === 'var') { const cell = this.cell(arg.name); locals.set(fn.params[k], cell.table ? { table: cell.table } : { v: this.get(arg.name), ...(cell.v === undefined && { from: cell }) }); } else locals.set(fn.params[k], { v: await this.ev(arg) });
    }
    if (++this.before > 400) throw new AwkError('run time error: evaluation stack overflow');
    const saved = this.locals;
    this.locals = locals;
    try { await this.run(fn.body); return undefined; } catch (error) { if (error instanceof Jump && error.kind === 'return') return error.v; throw error; } finally { this.locals = saved; this.before--; }
  }
  async builtin(name: string, args: Node[]): Promise<Value> {
    const at = async (k: number) => this.ev(args[k]), text = async (k: number) => this.str(await at(k)), n = async (k: number) => num(await at(k));
    switch (name) {
      case 'length': { if (!args.length) return this.whole().length; const [arg] = args; if (arg.t === 'var' && this.cell(arg.name).table) return this.cell(arg.name).table!.size; return (await text(0)).length; }
      case 'substr': {
        const s = await text(0), round = (v: number) => { const f = Math.floor(v), d = v - f; return d > 0.5 || (d === 0.5 && f % 2 !== 0) ? f + 1 : f; };
        if (this.gawk) { const from = Math.max(1, round(await n(1))); return args[2] ? s.slice(from - 1, from - 1 + Math.max(0, round(await n(2)))) : s.slice(from - 1); }
// This mawk makes a piece that starts before the string longer, not shorter.
        let from = Math.trunc(await n(1)), size = args[2] ? Math.floor(await n(2)) : Infinity;
        if (from < 1) { size -= from; from = 1; }
        return size > 0 ? s.slice(from - 1, from - 1 + size) : '';
      }
      case 'index': return (await text(0)).indexOf(await text(1)) + 1;
      case 'split': {
        const s = await text(0);
        if (args[1].t !== 'var') this.fail('split: second argument is not an array');
        const parts = this.pieces(s, args[2] ? args[2].t === 'regex' ? args[2].v : await text(2) : this.textOf('FS'), args[2]?.t === 'regex'), table = this.table((args[1] as { name: string }).name);
        table.clear();
        parts.forEach((part, k) => { table.set(String(k + 1), given(part)); table.numbers.add(String(k + 1)); });
        return parts.length;
      }
      case 'sub': case 'gsub': {
        const re = await this.pattern(args[0]), by = await text(1), to = args[2] ?? { t: 'field', of: { t: 'num', v: 0 } } as Node, s = this.str(await this.ev(to));
        let out = '', from = 0, ended = -1, count = 0;
        re.lastIndex = 0;
        for (;;) {
          const m = re.exec(s);
          if (!m) break;
          if (m[0] === '' && m.index === ended) { if (m.index >= s.length) break; re.lastIndex = m.index + 1; out += s.slice(from, m.index + 1); from = m.index + 1; ended = -1; continue; }
          count++;
          out += s.slice(from, m.index) + by.replace(/\\\\&|\\&|&/g, hit => hit === '&' ? m[0] : hit === '\\&' ? '&' : `\\${m[0]}`);
          from = ended = m.index + m[0].length;
          re.lastIndex = from;
          if (name === 'sub') break;
        }
        if (count) await this.store(to, out + s.slice(from));
        return count;
      }
      case 'gensub': {
        const re = await this.pattern(args[0]), by = await text(1), how = await text(2), s = args[3] ? await text(3) : this.whole();
        let count = 0;
        return s.replace(re, (...m: unknown[]) => { count++; if (!/^[gG]/.test(how) && count !== Math.max(1, num(how))) return m[0] as string; return by.replace(/\\(\d|&|\\)|&/g, (hit, d?: string) => hit === '&' ? m[0] as string : /\d/.test(d!) ? (typeof m[Number(d)] === 'string' && Number(d) <= re.groups ? m[Number(d)] as string : '') : d!); });
      }
      case 'asort': case 'asorti': {
        const source = this.table((args[0] as { name: string }).name), dest = args[1] ? this.table((args[1] as { name: string }).name) : source;
        const all = name === 'asort' ? [...source.values()] : [...source.keys()] as Value[];
        all.sort((a, b) => typeof a !== 'string' && typeof b !== 'string' ? num(a) - num(b) : typeof a !== 'string' ? -1 : typeof b !== 'string' ? 1 : a < b ? -1 : a > b ? 1 : 0);
        dest.clear(); all.forEach((v, k) => dest.set(String(k + 1), v));
        return all.length;
      }
      case 'match': {
        const s = await text(0), re = await this.pattern(args[1]);
        re.lastIndex = 0;
        const m = re.exec(s);
        this.set('RSTART', m ? m.index + 1 : 0); this.set('RLENGTH', m ? m[0].length : -1);
        return m ? m.index + 1 : 0;
      }
      case 'sprintf': { const [format, ...rest] = await this.all(args); return sprintf(this.str(format), rest, v => this.str(v), message => this.fail(message)); }
      case 'toupper': return this.gawk ? (await text(0)).toUpperCase() : (await text(0)).replace(/[a-z]+/g, s => s.toUpperCase());
      case 'tolower': return this.gawk ? (await text(0)).toLowerCase() : (await text(0)).replace(/[A-Z]+/g, s => s.toLowerCase());
      case 'sin': return Math.sin(await n(0)); case 'cos': return Math.cos(await n(0)); case 'atan2': return Math.atan2(await n(0), await n(1));
      case 'exp': return Math.exp(await n(0)); case 'log': return Math.log(await n(0)); case 'sqrt': return Math.sqrt(await n(0)); case 'int': return Math.trunc(await n(0));
      case 'rand': return this.ctx.m.world.random();
      case 'srand': { const old = this.seed; this.seed = args.length ? await n(0) : Math.floor(this.ctx.m.now() / 1000); this.ctx.m.world.seed = Math.abs(Math.trunc(this.seed) * 7919 + 20270118) % 2147483648; return old; }
      case 'systime': return Math.floor(this.ctx.m.now() / 1000);
      case 'strftime': return this.bytes(formatDate(this.ctx.m, this.ctx.sh, (args.length > 1 ? await n(1) : Math.floor(this.ctx.m.now() / 1000)) * 1000, args.length ? this.letters(await text(0)) : '%c'));
      case 'system': { const command = await text(0); this.flush(); return (await this.shell(command, null, 'show')).status; }
      case 'close': return this.close(await text(0));
      case 'fflush': this.flush(); return 0;
    }
    return undefined;
  }
  async all(nodes: Node[]): Promise<Value[]> { const out: Value[] = []; for (const node of nodes) out.push(await this.ev(node)); return out; }

  // Statements
  async loop(body: Stmt): Promise<boolean> {
    await this.breathe();
    try { await this.run(body); return true; } catch (error) { if (error instanceof Jump && error.kind === 'continue') return true; if (error instanceof Jump && error.kind === 'break') return false; throw error; }
  }
  steps = 0;
  async breathe() { if (++this.steps % 50 === 0) await this.ctx.sh.breathe(); if (this.ctx.sh.host.instant && this.steps > 3_000_000) throw new Killed(2); }
  async run(s: Stmt): Promise<void> {
    switch (s.t) {
      case 'block': for (const one of s.body) await this.run(one); return;
      case 'expr': await this.ev(s.v); return;
      case 'print': {
        const args = await this.all(s.args);
        const text = s.printf ? args.length ? sprintf(this.str(args[0]), args.slice(1), v => this.str(v), message => this.fail(message)) : this.fail('printf: no format')
          : (args.length ? args.map(v => this.str(v, 'OFMT')).join(this.textOf('OFS')) : this.whole()) + this.textOf('ORS');
        if (s.to) this.print(text, s.to.op, this.str(await this.ev(s.to.name))); else this.print(text);
        return;
      }
      case 'if': if (truth(await this.ev(s.c))) await this.run(s.a); else if (s.b) await this.run(s.b); return;
      case 'while': if (s.after && !await this.loop(s.body)) return; while (truth(await this.ev(s.c))) if (!await this.loop(s.body)) return; return;
      case 'for': if (s.init) await this.run(s.init); while (!s.c || truth(await this.ev(s.c))) { if (!await this.loop(s.body)) return; if (s.step) await this.run(s.step); } return;
      case 'forin': for (const key of (this.gawk ? plainOrder : order)(this.table(s.array))) { this.set(s.name, given(key)); if (!await this.loop(s.body)) return; } return;
      case 'jump': throw new Jump(s.kind);
      case 'exit': throw new Jump('exit', s.v ? num(await this.ev(s.v)) : undefined);
      case 'return': throw new Jump('return', s.v ? await this.ev(s.v) : undefined);
      case 'delete': if (s.keys) this.table(s.name).delete(await this.key(s.keys)); else this.table(s.name).clear(); return;
    }
  }
  async rule(rule: Rule) {
    if (rule.from) {
      if (rule.to) {
        if (!rule.on) { if (!truth(await this.ev(rule.from))) return; rule.on = true; }
        if (truth(await this.ev(rule.to))) rule.on = false;
      } else if (!truth(await this.ev(rule.from))) return;
    }
    if (rule.body) await this.run(rule.body); else this.print(this.whole() + this.textOf('ORS'));
  }
  async main(): Promise<number> {
    let code: number | null = null;
    const quits = async (run: () => Promise<void>) => { try { await run(); return false; } catch (error) { if (!(error instanceof Jump) || error.kind !== 'exit') throw error; if (error.v !== undefined || code === null) code = Math.trunc(num(error.v)) & 255; return true; } };
    const main = this.rules.filter(rule => !rule.begin && !rule.end), ends = this.rules.filter(rule => rule.end);
    const over = await quits(async () => { for (const rule of this.rules) if (rule.begin) await this.rule(rule); });
    if (!over && (main.length || ends.length)) {
      await quits(async () => {
        for (;;) {
          const record = await this.nextRecord();
          if (record === null) return;
          this.count('NR', 'FNR'); this.setRecord(record);
          await this.breathe();
          try { for (const rule of main) await this.rule(rule); } catch (error) {
            if (!(error instanceof Jump) || !error.kind.startsWith('next')) throw error;
            if (error.kind === 'nextfile') this.open = false;
          }
        }
      });
    }
    if (!over) await quits(async () => { for (const rule of ends) await this.rule(rule); });
    this.flush();
    for (const name of [...this.writers.keys()]) await this.close(name);
    return code ?? this.status;
  }
}

const USAGE = `Usage: mawk [Options] [Program] [file ...]

Program:
    The -f option value is the name of a file containing program text.
    If no -f option is given, a "--" ends option processing; the following
    parameters are the program text.

Options:
    -f program-file  Program  text is read from file instead of from the
                     command-line.  Multiple -f options are accepted.
    -F value         sets the field separator, FS, to value.
    -v var=value     assigns value to program variable var.
    --               unambiguous end of options.

    Implementation-specific options are prefixed with "-W".  They can be
    abbreviated:

    -W version       show version information and exit.
    -W compat        pre-POSIX 2001.
    -W dump          show assembler-like listing of program and exit.
    -W help          show this message and exit.
    -W interactive   set unbuffered output, line-buffered input.
    -W exec file     use file as program as well as last option.
    -W posix         stricter POSIX checking.
    -W random=number set initial random seed.
    -W sprintf=number adjust size of sprintf buffer.
    -W usage         show this message and exit.
`;
// The same faults in gawk's words: it shows the line, and points at the place.
function gawkWords(error: AwkError, source: string): string {
  const run = /^run time error: ([^\n]*)/.exec(error.message);
  if (run) return `awk: cmd. line:1: fatal: ${run[1].startsWith('not enough arguments') ? 'not enough arguments to satisfy format string' : run[1]}\n`;
  const m = /^(?:line )?(\d+): ([\s\S]*)$/.exec(error.message), line = Number(m?.[1] ?? 1), what = m?.[2] ?? error.message, missing = /^function (\S+) never defined/.exec(what);
  if (missing) return `awk: cmd. line:1: fatal: function \`${missing[1]}' not defined\n`;
  if (error.at < 0) return `awk: cmd. line:${line}: ${what}\n`;
  const from = source.lastIndexOf('\n', Math.min(error.at, source.length) - 1) + 1, end = source.indexOf('\n', from), head = `awk: cmd. line:${source.slice(0, from).split('\n').length}: `;
  return `${head}${source.slice(from, end < 0 ? undefined : end)}\n${head}${' '.repeat(Math.max(0, Math.min(error.at, source.length) - from))}^ ${error.at >= source.length ? 'unexpected newline or end of string' : 'syntax error'}\n`;
}
async function awk(ctx: Ctx, args: string[]) {
  const gawk = ctx.m.distro === 'rhel';
  const assigns: string[] = [], programs: string[] = [];
  let fs: string | null = null;
  while (args[0]?.startsWith('-') && args[0] !== '-') {
    const arg = args.shift()!;
    if (arg === '--') break;
    const m = /^-([vFfW])([\s\S]*)$/.exec(arg);
    if (arg === '--version' || arg === '-V' || (m?.[1] === 'W' && (m[2] || args[0]).startsWith('v'))) { ctx.out(gawk ? 'GNU Awk 5.1.0, API: 3.0 (GNU MPFR 4.1.0, GNU MP 6.2.0)\n' : 'mawk 1.3.4 20240123\n'); return 0; }
    if (!m) { ctx.err(gawk ? `awk: ${arg.startsWith('--') ? `unrecognized option '${arg}'` : `invalid option -- '${arg[1]}'`}\n` : `awk: not an option: ${arg}\n`); return gawk ? 1 : 2; }
    const v = m[2] || args.shift();
    if (v === undefined) { ctx.err(gawk ? `awk: option requires an argument -- '${m[1]}'\n` : `awk: option -${m[1]} lacks argument\n`); return 2; }
    if (m[1] === 'v') { if (!/^[A-Za-z_]\w*=/.test(v)) { ctx.err(`awk: improper assignment: -v ${v}\n`); return 2; } assigns.push(v); }
    if (m[1] === 'F') fs = v === 't' && gawk ? '\t' : unescape(v);
    if (m[1] === 'f') { try { programs.push(isStdin(v) ? await ctx.in.all() : readFile(ctx, v)); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(gawk ? `awk: fatal: cannot open source file \`${v}' for reading: ${error.message}\n` : `awk: cannot open "${v}" (${error.message})\n`); return 2; } }
  }
  if (!programs.length) { const text = args.shift(); if (text === undefined) { if (gawk) { ctx.err('Usage: awk [POSIX or GNU style options] -f progfile [--] file ...\nUsage: awk [POSIX or GNU style options] [--] \'program\' file ...\n'); return 1; } ctx.out(USAGE); return 0; } programs.push(text); }
  let run: Awk | null = null;
  try {
    run = new Awk(ctx, new Parser(gawk ? programs.join('\n') : bin(programs.join('\n')), gawk), args);
    if (fs !== null) run.set('FS', run.bytes(fs));
    for (const v of assigns) { const eq = v.indexOf('='); run.set(v.slice(0, eq), given(unescape(run.bytes(v.slice(eq + 1))))); }
    return await run.main();
  } catch (error) {
    if (error instanceof Quit) return 2;
    if (!(error instanceof AwkError)) throw error;
    run?.flush();
    ctx.err(gawk ? gawkWords(error, programs.join('\n')) : `awk: ${error.message}\n`);
    ctx.out(error.partial);
    return gawk && !error.message.startsWith('run time') ? 1 : 2;
  }
}
textPrograms({ awk, mawk: awk, gawk: awk });
only('ubuntu', 'mawk');
only('rhel', 'gawk');
