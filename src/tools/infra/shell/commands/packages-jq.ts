// jq: paths, pipes, the usual functions, making objects and arrays. Its own words for errors.
import { programs, type Ctx } from '../shell.ts';
import { unsupported } from './packages-model.ts';

type Json = null | boolean | number | string | Json[] | Map<string, Json>;
class Wrong extends Error { status: number; constructor(message: string, status = 5) { super(message); this.status = status; } }
const kind = (v: Json) => v === null ? 'null' : Array.isArray(v) ? 'array' : v instanceof Map ? 'object' : typeof v as 'boolean' | 'number' | 'string';

// Reads every value of a text, one after another.
export function readJson(text: string): Json[] {
  let i = 0;
  const place = (at = i) => { const before = text.slice(0, at); return `at line ${before.split('\n').length}, column ${at - (before.lastIndexOf('\n') + 1)}`; };
  const fail = (what: string, at = i): never => { throw new Wrong(`parse error: ${what} ${place(Math.min(at, text.length))}`, 2); };
  const space = () => { while (/\s/.test(text[i] ?? '')) i++; };
  const string = (): string => {
    const start = i++;
    while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    if (i >= text.length) fail('Unfinished string at EOF', text.length);
    try { return JSON.parse(text.slice(start, ++i).replace(/[\n\t]/g, c => c === '\n' ? '\\n' : '\\t')) as string; } catch { return fail('Invalid escape'); }
  };
  const value = (): Json => {
    space();
    const c = text[i];
    if (c === undefined) return fail('Unfinished JSON term at EOF', text.length);
    if (c === '"') return string();
    if (c === '[') {
      const list: Json[] = [];
      i++; space();
      if (text[i] === ']') { i++; return list; }
      for (;;) { list.push(value()); space(); if (text[i] === ',') { i++; space(); if (text[i] === ']') fail('Expected another array element', i + 1); continue; } if (text[i] === ']') { i++; return list; } fail(text[i] === undefined ? 'Unfinished JSON term at EOF' : text[i] === ':' ? "':' not as part of an object" : "Expected separator between values", i + 1); }
    }
    if (c === '{') {
      const map = new Map<string, Json>();
      i++; space();
      if (text[i] === '}') { i++; return map; }
      for (;;) {
        space();
        if (text[i] === undefined) fail('Unfinished JSON term at EOF', text.length);
        const key = value(); space();
        if (text[i] !== ':') fail(text[i] === undefined ? 'Unfinished JSON term at EOF' : 'Objects must consist of key:value pairs', i + 1);
        if (typeof key !== 'string') fail('Object keys must be strings', i + 1);
        i++; map.set(String(key), value()); space();
        if (text[i] === ',') { i++; space(); if (text[i] === '}') fail('Expected another key-value pair', i + 1); continue; }
        if (text[i] === '}') { i++; return map; }
        fail(text[i] === undefined ? 'Unfinished JSON term at EOF' : 'Expected separator between values', i + 1);
      }
    }
    if (/[\]},:]/.test(c)) return fail(c === ':' ? "':' not as part of an object" : c === ',' ? "Expected value before ','" : `Unmatched '${c}'`, i + 1);
    const word = /^[^\s\[\]{},:"]+/.exec(text.slice(i))![0], end = i + word.length;
    i = end;
    if (word === 'true' || word === 'false') return word === 'true';
    if (word === 'null') return null;
    if (/^-?\d+(\.\d*)?([eE][-+]?\d+)?$/.test(word)) return Number(word);
    return fail(text[end] === undefined ? 'Invalid numeric literal at EOF' : 'Invalid numeric literal', end + 1);
  };
  const out: Json[] = [];
  for (space(); i < text.length; space()) out.push(value());
  return out;
}
const PLAIN = { null: '', bool: '', number: '', string: '', shape: '', key: '' };
type Colours = typeof PLAIN;
interface Look { indent: string; colours: Colours | null; sort: boolean; ascii: boolean }
const digits = (n: number) => Number.isNaN(n) ? 'null' : !Number.isFinite(n) ? (n > 0 ? '1.7976931348623157e+308' : '-1.7976931348623157e+308') : Object.is(n, -0) ? '-0' : Math.abs(n) >= 1e17 && Math.abs(n) < 1e21 ? String(BigInt(n)) : String(n).replace(/e([+-])(\d)$/, 'e$10$2');
const quote = (text: string, ascii = false) => { const out = JSON.stringify(text).replace(/\x7f/g, '\\u007f'); return ascii ? out.replace(/[\u0080-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) : out; };
export function writeJson(v: Json, look: Look, depth = 0): string {
  const { colours: c } = look, off = c ? '\x1b[0m' : '', shape = c?.shape ?? '', wrap = (text: string, colour: string) => c ? `${colour}${text}${off}` : text;
  if (v === null) return wrap('null', c?.null ?? '');
  if (typeof v === 'boolean') return wrap(String(v), c?.bool ?? '');
  if (typeof v === 'number') return wrap(digits(v), c?.number ?? '');
  if (typeof v === 'string') return wrap(quote(v, look.ascii), c?.string ?? '');
  const inner = look.indent ? `\n${look.indent.repeat(depth + 1)}` : '', outer = look.indent ? `\n${look.indent.repeat(depth)}` : '';
  if (Array.isArray(v)) {
    if (!v.length) return wrap('[]', shape);
    return `${shape}[${v.map((item, i) => `${i ? `${shape},` : ''}${inner}${writeJson(item, look, depth + 1)}`).join('')}${shape}${outer}${shape}]${off}`;
  }
  const keys = [...v.keys()];
  if (look.sort) keys.sort(order);
  if (!keys.length) return wrap('{}', shape);
  return `${shape}{${keys.map((key, i) => `${i ? `${shape},` : ''}${inner}${off}${wrap(quote(key, look.ascii), c?.key ?? '')}${shape}:${look.indent ? ' ' : ''}${off}${writeJson(v.get(key)!, look, depth + 1)}`).join('')}${shape}${outer}${shape}}${off}`;
}
const compact = (v: Json) => writeJson(v, { indent: '', colours: null, sort: false, ascii: false });
const order = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const RANK = ['null', 'false', 'true', 'number', 'string', 'array', 'object'];
const rankOf = (v: Json) => RANK.indexOf(typeof v === 'boolean' ? String(v) : kind(v));
export function compareJson(a: Json, b: Json): number {
  const by = rankOf(a) - rankOf(b);
  if (by) return by;
  if (typeof a === 'number') return a - (b as number);
  if (typeof a === 'string') return order(a, b as string);
  if (Array.isArray(a)) { const other = b as Json[]; for (let i = 0; i < Math.min(a.length, other.length); i++) { const d = compareJson(a[i], other[i]); if (d) return d; } return a.length - other.length; }
  if (a instanceof Map) { const other = b as Map<string, Json>, x = [...a.keys()].sort(order), y = [...other.keys()].sort(order), d = compareJson(x, y); if (d) return d; for (const key of x) { const e = compareJson(a.get(key)!, other.get(key)!); if (e) return e; } }
  return 0;
}

// The language
type Node =
  | { t: 'self' } | { t: 'all' } | { t: 'lit'; v: Json } | { t: 'text'; parts: (string | Node)[]; as: string } | { t: 'field'; of: Node; key: Node; soft: boolean } | { t: 'slice'; of: Node; from: Node | null; to: Node | null; soft: boolean }
  | { t: 'each'; of: Node; soft: boolean } | { t: 'pipe' | 'comma'; a: Node; b: Node } | { t: 'op'; op: string; a: Node; b: Node } | { t: 'neg'; a: Node } | { t: 'array'; a: Node | null } | { t: 'object'; pairs: [Node, Node | null][] }
  | { t: 'call'; name: string; args: Node[] } | { t: 'if'; tests: [Node, Node][]; other: Node | null } | { t: 'as'; of: Node; name: string; then: Node } | { t: 'var'; name: string } | { t: 'reduce'; of: Node; name: string; from: Node; step: Node } | { t: 'format'; name: string } | { t: 'try'; a: Node; b: Node | null } | { t: 'set'; op: string; a: Node; b: Node };
interface Token { v: string; kind: 'id' | 'num' | 'str' | 'op' | 'var' | 'field' | 'format'; parts?: (string | Node)[]; at: number }
class Parser {
  tokens: Token[] = []; i = 0; source: string;
  constructor(source: string) { this.source = source; this.scan(); }
  fail(at?: Token, wants = ''): never {
    const what = at ? at.kind === 'op' ? `unexpected '${at.v}'` : at.kind === 'id' ? 'unexpected IDENT' : at.kind === 'str' ? 'unexpected QQSTRING_START' : at.kind === 'num' ? 'unexpected LITERAL' : at.kind === 'field' ? 'unexpected FIELD' : `unexpected '${at.v[0]}'` : 'unexpected end of file';
    throw new Wrong(`error: syntax error, ${what}${wants} (Unix shell quoting issues?) at <top-level>, line 1:\n${this.source}${at ? ' '.repeat(4) : ''}\njq: 1 compile error`, 3);
  }
  scan() {
    const s = this.source;
    for (let i = 0; i < s.length;) {
      const rest = s.slice(i), at = i, push = (v: string, k: Token['kind'], length: number, parts?: (string | Node)[]) => { this.tokens.push({ v, kind: k, at, parts }); i += length; };
      let m: RegExpExecArray | null;
      if ((m = /^(\s+|#[^\n]*)/.exec(rest))) { i += m[0].length; continue; }
      if (rest[0] === '"') { const { parts, length } = this.string(rest); push('', 'str', length, parts); continue; }
      if ((m = /^\.([A-Za-z_]\w*)/.exec(rest))) { push(m[1], 'field', m[0].length); continue; }
      if ((m = /^\d+(\.\d+)?([eE][-+]?\d+)?|^\.\d+/.exec(rest))) { push(m[0], 'num', m[0].length); continue; }
      if ((m = /^\$(\w+)/.exec(rest))) { push(m[1], 'var', m[0].length); continue; }
      if ((m = /^@(\w+)/.exec(rest))) { push(m[1], 'format', m[0].length); continue; }
      if ((m = /^[A-Za-z_]\w*/.exec(rest))) { push(m[0], 'id', m[0].length); continue; }
      if ((m = /^(\/\/=|\|=|\+=|-=|\*=|\/=|==|!=|<=|>=|\/\/|\.\.|[.|,()[\]{}:;?+\-*/%<>=])/.exec(rest))) { push(m[0], 'op', m[0].length); continue; }
      throw new Wrong(`error: syntax error, unexpected INVALID_CHARACTER (Unix shell quoting issues?) at <top-level>, line 1:\n${s}\njq: 1 compile error`, 3);
    }
  }
  string(rest: string): { parts: (string | Node)[]; length: number } {
    const parts: (string | Node)[] = [];
    let text = '', i = 1;
    for (;;) {
      const c = rest[i];
      if (c === undefined) throw new Wrong(`error: syntax error, unexpected end of file, expecting QQSTRING_TEXT or QQSTRING_INTERP_START or QQSTRING_END (Unix shell quoting issues?) at <top-level>, line 1:\n${this.source}\njq: 1 compile error`, 3);
      if (c === '"') { parts.push(text); return { parts, length: i + 1 }; }
      if (c === '\\' && rest[i + 1] === '(') {
        let depth = 1, j = i + 2;
        for (; j < rest.length && depth; j++) if (rest[j] === '(') depth++; else if (rest[j] === ')') depth--; else if (rest[j] === '"') j += this.string(rest.slice(j)).length - 1;
        parts.push(text, new Parser(rest.slice(i + 2, j - 1)).whole()); text = ''; i = j; continue;
      }
      if (c === '\\') { const e = /^\\(u[\da-fA-F]{4}|.)/.exec(rest.slice(i)); try { text += JSON.parse(`"${e?.[0]}"`) as string; } catch { this.fail(); } i += e![0].length; continue; }
      text += c; i++;
    }
  }
  peek(v: string) { const t = this.tokens[this.i]; return t !== undefined && t.v === v && (t.kind === 'op' || t.kind === 'id'); }
  take(v: string) { if (!this.peek(v)) return false; this.i++; return true; }
  need(v: string) { if (!this.take(v)) this.fail(this.tokens[this.i]); }
  whole(): Node { if (!this.tokens.length) return { t: 'self' }; const node = this.pipe(); if (this.i < this.tokens.length) this.fail(this.tokens[this.i], ', expecting end of file'); return node; }
  pipe(): Node {
    const a = this.comma();
    if (this.take('as')) { const name = this.tokens[this.i++]; if (name?.kind !== 'var') this.fail(name); this.need('|'); return { t: 'as', of: a, name: name.v, then: this.pipe() }; }
    return this.take('|') ? { t: 'pipe', a, b: this.pipe() } : a;
  }
  comma(): Node { let a = this.binary(0); while (this.take(',')) a = { t: 'comma', a, b: this.binary(0) }; return a; }
  static LEVELS = [['//'], ['=', '|=', '+=', '-=', '*=', '/=', '//='], ['or'], ['and'], ['==', '!=', '<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];
  binary(level: number): Node {
    const ops = Parser.LEVELS[level];
    if (!ops) return this.postfix();
    let a = this.binary(level + 1);
    for (;;) {
      const op = ops.find(one => this.peek(one));
      if (!op) return a;
      this.i++;
      const b = level === 0 ? this.binary(0) : this.binary(level + 1);
      a = level === 1 ? { t: 'set', op, a, b } : { t: 'op', op, a, b };
    }
  }
  postfix(): Node {
    let node = this.term();
    for (;;) {
      const t = this.tokens[this.i];
      if (t?.kind === 'field') { this.i++; node = { t: 'field', of: node, key: { t: 'lit', v: t.v }, soft: this.take('?') }; }
      else if (this.peek('.') && this.tokens[this.i + 1]?.kind === 'str') { this.i++; node = { t: 'field', of: node, key: this.term(), soft: this.take('?') }; }
      else if (this.peek('.') && this.tokens[this.i + 1]?.v === '[') this.i++;
      else if (this.take('[')) node = this.index(node);
      else if (this.take('?')) node = { t: 'try', a: node, b: null };
      else return node;
    }
  }
  index(of: Node): Node {
    if (this.take(']')) return { t: 'each', of, soft: this.take('?') };
    if (this.take(':')) { const to = this.pipe(); this.need(']'); return { t: 'slice', of, from: null, to, soft: this.take('?') }; }
    const key = this.pipe();
    if (this.take(':')) { const to = this.peek(']') ? null : this.pipe(); this.need(']'); return { t: 'slice', of, from: key, to, soft: this.take('?') }; }
    this.need(']');
    return { t: 'field', of, key, soft: this.take('?') };
  }
  term(): Node {
    const t = this.tokens[this.i++];
    if (!t) this.fail();
    if (t.kind === 'num') return { t: 'lit', v: Number(t.v) };
    if (t.kind === 'str') return { t: 'text', parts: t.parts!, as: 'text' };
    if (t.kind === 'var') return { t: 'var', name: t.v };
    if (t.kind === 'format') { const next = this.tokens[this.i]; if (next?.kind === 'str') { this.i++; return { t: 'text', parts: next.parts!, as: t.v }; } return { t: 'format', name: t.v }; }
    if (t.kind === 'field') return { t: 'field', of: { t: 'self' }, key: { t: 'lit', v: t.v }, soft: this.take('?') };
    if (t.kind === 'op') {
      if (t.v === '.') { const next = this.tokens[this.i]; if (next?.kind === 'str') return { t: 'field', of: { t: 'self' }, key: this.term(), soft: this.take('?') }; if (this.take('[')) return this.index({ t: 'self' }); return { t: 'self' }; }
      if (t.v === '..') return { t: 'all' };
      if (t.v === '(') { const node = this.pipe(); this.need(')'); return node; }
      if (t.v === '[') { if (this.take(']')) return { t: 'array', a: null }; const node = this.pipe(); this.need(']'); return { t: 'array', a: node }; }
      if (t.v === '-') return { t: 'neg', a: this.postfix() };
      if (t.v === '{') return this.object();
      this.i--; this.fail(t);
    }
    switch (t.v) {
      case 'true': return { t: 'lit', v: true }; case 'false': return { t: 'lit', v: false }; case 'null': return { t: 'lit', v: null };
      case 'if': {
        const tests: [Node, Node][] = [];
        let other: Node | null = null;
        do { const test = this.pipe(); this.need('then'); tests.push([test, this.pipe()]); } while (this.take('elif'));
        if (this.take('else')) other = this.pipe();
        this.need('end');
        return { t: 'if', tests, other };
      }
      case 'reduce': { const of = this.postfix(); this.need('as'); const name = this.tokens[this.i++]; this.need('('); const from = this.pipe(); this.need(';'); const step = this.pipe(); this.need(')'); return { t: 'reduce', of, name: name.v, from, step }; }
      case 'try': { const a = this.postfix(); return { t: 'try', a, b: this.take('catch') ? this.postfix() : null }; }
    }
    const args: Node[] = [];
    if (this.take('(')) { do args.push(this.pipe()); while (this.take(';')); this.need(')'); }
    if (!(`${t.v}/${args.length}` in CALLS)) throw new Wrong(`error: ${t.v}/${args.length} is not defined at <top-level>, line 1:\n${this.source}\njq: 1 compile error`, 3);
    return { t: 'call', name: t.v, args };
  }
  object(): Node {
    const pairs: [Node, Node | null][] = [];
    while (!this.take('}')) {
      const t = this.tokens[this.i++];
      if (!t) this.fail();
      const key: Node = t.kind === 'id' ? { t: 'lit', v: t.v } : t.kind === 'str' ? { t: 'text', parts: t.parts!, as: 'text' } : t.kind === 'var' ? { t: 'lit', v: t.v } : t.kind === 'num' ? { t: 'lit', v: t.v } : t.v === '(' ? (() => { const inner = this.pipe(); this.need(')'); return inner; })() : this.fail(t);
      let value: Node | null = t.kind === 'var' ? { t: 'var', name: t.v } : null;
      if (this.take(':')) { value = this.binary(0); while (this.take('|')) value = { t: 'pipe', a: value, b: this.binary(0) }; }
      pairs.push([key, value]);
      if (!this.take(',') && !this.peek('}')) this.fail(this.tokens[this.i]);
    }
    return { t: 'object', pairs };
  }
}
type Env = Map<string, Json>;
const truth = (v: Json) => v !== null && v !== false;
const shown = (v: Json) => { const text = compact(v); return `${kind(v)} (${text.length > 11 ? `${text.slice(0, 10)}...` : text})`; };
const list = (v: Json, what = 'iterated over'): Json[] => { if (Array.isArray(v)) return v; if (v instanceof Map && what === 'iterated over') return [...v.values()]; throw new Wrong(`Cannot iterate over ${v === null ? 'null' : what === 'iterated over' ? shown(v) : kind(v)}`); };
const text = (v: Json, what: string): string => { if (typeof v !== 'string') throw new Wrong(`${shown(v)} ${what}`); return v; };
function field(v: Json, key: Json): Json {
  if (v === null && (typeof key === 'string' || typeof key === 'number' || key === null)) return null;
  if (v instanceof Map && typeof key === 'string') return v.get(key) ?? null;
  if (Array.isArray(v) && typeof key === 'number') return v[key < 0 ? v.length + Math.floor(key) : Math.floor(key)] ?? null;
  throw new Wrong(`Cannot index ${kind(v)} with ${typeof key === 'string' ? `string "${key}"` : kind(key)}`);
}
function math(op: string, a: Json, b: Json): Json {
  switch (op) {
    case '==': return compareJson(a, b) === 0; case '!=': return compareJson(a, b) !== 0; case '<': return compareJson(a, b) < 0; case '<=': return compareJson(a, b) <= 0; case '>': return compareJson(a, b) > 0; case '>=': return compareJson(a, b) >= 0;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    if ((op === '/' || op === '%') && b === 0) throw new Wrong(`${shown(a)} and ${shown(b)} cannot be divided because the divisor is zero`);
    return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : Math.trunc(a) % Math.trunc(b);
  }
  if (op === '+') { if (a === null) return b; if (b === null) return a; if (typeof a === 'string' && typeof b === 'string') return a + b; if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b]; if (a instanceof Map && b instanceof Map) return new Map([...a, ...b]); }
  if (op === '-' && Array.isArray(a) && Array.isArray(b)) return a.filter(x => !b.some(y => compareJson(x, y) === 0));
  if (op === '*' && typeof a === 'string' && typeof b === 'number') return b > 0 ? a.repeat(Math.max(1, Math.floor(b))) : null;
  if (op === '*' && a instanceof Map && b instanceof Map) { const out = new Map(a); for (const [key, v] of b) { const old = out.get(key); out.set(key, old instanceof Map && v instanceof Map ? math('*', old, v) : v); } return out; }
  if (op === '/' && typeof a === 'string' && typeof b === 'string') return a.split(b);
  throw new Wrong(`${shown(a)} and ${shown(b)} cannot be ${{ '+': 'added', '-': 'subtracted', '*': 'multiplied', '/': 'divided', '%': 'divided' }[op]}`);
}
const FORMATS: Record<string, (v: Json) => string> = {
  text: v => typeof v === 'string' ? v : compact(v), json: compact,
  csv: v => list(v, 'csv').map(cell => typeof cell === 'string' ? `"${cell.replace(/"/g, '""')}"` : cell === null ? '' : typeof cell === 'object' ? bad(cell, 'csv') : compact(cell)).join(','),
  tsv: v => list(v, 'tsv').map(cell => typeof cell === 'string' ? cell.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n') : cell === null ? '' : typeof cell === 'object' ? bad(cell, 'tsv') : compact(cell)).join('\t'),
  html: v => FORMATS.text(v).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]!), uri: v => encodeURIComponent(FORMATS.text(v)).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`),
  sh: v => (Array.isArray(v) ? v : [v]).map(one => typeof one === 'string' ? `'${one.replace(/'/g, "'\\''")}'` : compact(one)).join(' '), base64: v => btoa(String.fromCharCode(...new TextEncoder().encode(FORMATS.text(v)))), base64d: v => new TextDecoder().decode(Uint8Array.from(atob(FORMATS.text(v)), c => c.charCodeAt(0))),
};
const bad = (v: Json, what: string): never => { throw new Wrong(`${shown(v)} is not valid in a ${what} row`); };
const format = (name: string, v: Json) => { const fn = FORMATS[name]; if (!fn) throw new Wrong(`${name} is not a valid format`); return fn(v); };
const sorted = (v: Json, by: (one: Json) => Json) => { if (!Array.isArray(v)) throw new Wrong(`${shown(v)} cannot be sorted, as it is not an array`); return v.map(one => ({ one, key: by(one) })).sort((a, b) => compareJson(a.key, b.key)); };
const groups = (v: Json, by: (one: Json) => Json): Json[][] => { const out: { key: Json; list: Json[] }[] = []; for (const { one, key } of sorted(v, by)) { const last = out.at(-1); if (last && compareJson(last.key, key) === 0) last.list.push(one); else out.push({ key, list: [one] }); } return out.map(({ list: all }) => all); };
const contains = (a: Json, b: Json): boolean => typeof a === 'string' && typeof b === 'string' ? a.includes(b) : Array.isArray(a) && Array.isArray(b) ? b.every(x => a.some(y => kind(x) === kind(y) && contains(y, x))) : a instanceof Map && b instanceof Map ? [...b].every(([key, x]) => a.has(key) && contains(a.get(key)!, x)) : compareJson(a, b) === 0;
const flat = (v: Json[], depth: number): Json[] => v.flatMap(one => Array.isArray(one) && depth > 0 ? flat(one, depth - 1) : [one]);
const keysOf = (v: Json): Json[] => { if (Array.isArray(v)) return v.map((_, i) => i); if (v instanceof Map) return [...v.keys()].sort(order); throw new Wrong(`${shown(v)} has no keys`); };
const entries = (v: Json): Json[] => { if (!(v instanceof Map)) throw new Wrong(`${shown(v)} has no keys`); return [...v].map(([key, value]) => new Map<string, Json>([['key', key], ['value', value]])); };
const fromEntries = (v: Json): Json => new Map(list(v).map(one => { const get = (...names: string[]) => names.map(name => field(one, name)).find(got => got !== null) ?? null, key = get('key', 'k', 'name', 'Name', 'Key', 'K'); return [typeof key === 'string' ? key : compact(key), get('value', 'v', 'Value', 'V')] as [string, Json]; }));
const regex = (v: Json, flags = '') => new RegExp(text(v, 'cannot be matched, as it is not a string'), `u${flags.replace(/[^gimsx]/g, '').replace('x', '')}`);
type Call = (v: Json, run: ((v: Json) => Json[])[]) => Json[];
const CALLS: Record<string, Call> = {
  'length/0': v => [v === null ? 0 : typeof v === 'number' ? Math.abs(v) : typeof v === 'boolean' ? (() => { throw new Wrong(`${shown(v)} has no length`); })() : typeof v === 'string' ? [...v].length : Array.isArray(v) ? v.length : v.size],
  'keys/0': v => [keysOf(v)], 'keys_unsorted/0': v => [v instanceof Map ? [...v.keys()] : keysOf(v)], 'values/0': v => v === null ? [] : [v], 'nulls/0': v => v === null ? [v] : [], 'strings/0': v => typeof v === 'string' ? [v] : [], 'numbers/0': v => typeof v === 'number' ? [v] : [], 'objects/0': v => v instanceof Map ? [v] : [], 'arrays/0': v => Array.isArray(v) ? [v] : [],
  'map/1': (v, [f]) => [list(v).flatMap(f)], 'map_values/1': (v, [f]) => [v instanceof Map ? new Map([...v].flatMap(([key, one]) => { const got = f(one); return got.length ? [[key, got[0]] as [string, Json]] : []; })) : list(v).flatMap(one => f(one).slice(0, 1))],
  'select/1': (v, [f]) => f(v).flatMap(ok => truth(ok) ? [v] : []), 'empty/0': () => [], 'not/0': v => [!truth(v)], 'type/0': v => [kind(v)], 'error/0': v => { throw new Wrong(FORMATS.text(v)); }, 'error/1': (v, [f]) => { throw new Wrong(FORMATS.text(f(v)[0])); },
  'sort/0': v => [sorted(v, one => one).map(({ one }) => one)], 'sort_by/1': (v, [f]) => [sorted(v, one => f(one)).map(({ one }) => one)], 'group_by/1': (v, [f]) => [groups(v, one => f(one))], 'unique/0': v => [groups(v, one => one).map(all => all[0])], 'unique_by/1': (v, [f]) => [groups(v, one => f(one)).map(all => all[0])],
  'min/0': v => [sorted(v, one => one)[0]?.one ?? null], 'max/0': v => [sorted(v, one => one).at(-1)?.one ?? null], 'min_by/1': (v, [f]) => [sorted(v, one => f(one))[0]?.one ?? null], 'max_by/1': (v, [f]) => [sorted(v, one => f(one)).at(-1)?.one ?? null],
  'add/0': v => [list(v).reduce<Json>((a, b) => math('+', a, b), null)], 'add/1': (v, [f]) => [f(v).reduce<Json>((a, b) => math('+', a, b), null)], 'any/0': v => [list(v).some(truth)], 'all/0': v => [list(v).every(truth)], 'any/1': (v, [f]) => [list(v).some(one => f(one).some(truth))], 'all/1': (v, [f]) => [list(v).every(one => f(one).every(truth))],
  'first/0': v => [field(v, 0)], 'last/0': v => [field(v, -1)], 'first/1': (v, [f]) => f(v).slice(0, 1), 'last/1': (v, [f]) => f(v).slice(-1), 'limit/2': (v, [n, f]) => f(v).slice(0, Number(n(v)[0])), 'nth/1': (v, [n]) => [field(v, n(v)[0])], 'reverse/0': v => [typeof v === 'string' ? [...v].reverse().join('') : v === null ? [] : [...list(v)].reverse()], 'flatten/0': v => [flat(list(v), Infinity)], 'flatten/1': (v, [n]) => [flat(list(v), Number(n(v)[0]))],
  'has/1': (v, [f]) => f(v).map(key => { if (v instanceof Map && typeof key === 'string') return v.has(key); if (Array.isArray(v) && typeof key === 'number') return key >= 0 && key < v.length; throw new Wrong(`Cannot check whether ${kind(v)} has a ${typeof key === 'string' ? 'string' : kind(key)} key`); }), 'in/1': (v, [f]) => f(v).map(one => one instanceof Map ? one.has(String(v)) : Array.isArray(one) && typeof v === 'number' && v < one.length), 'contains/1': (v, [f]) => f(v).map(b => contains(v, b)), 'inside/1': (v, [f]) => f(v).map(b => contains(b, v)), 'index/1': (v, [f]) => f(v).map(b => { const at = typeof v === 'string' ? v.indexOf(String(b)) : list(v).findIndex(one => compareJson(one, b) === 0); return at < 0 ? null : at; }),
  'join/1': (v, [f]) => f(v).map(sep => list(v).map(one => one === null ? '' : typeof one === 'object' ? String(math('+', '', one)) : FORMATS.text(one)).join(String(sep))), 'split/1': (v, [f]) => f(v).map(sep => text(v, 'cannot be split').split(String(sep))), 'tostring/0': v => [FORMATS.text(v)], 'tojson/0': v => [compact(v)], 'fromjson/0': v => [readJson(String(v))[0] ?? null],
  'tonumber/0': v => { if (typeof v === 'number') return [v]; const n = typeof v === 'string' && v.trim() ? Number(v) : NaN; if (Number.isNaN(n)) throw new Wrong(`${shown(v)} cannot be parsed as a number`); return [n]; },
  'to_entries/0': v => [entries(v)], 'from_entries/0': v => [fromEntries(v)], 'with_entries/1': (v, [f]) => [fromEntries(entries(v).flatMap(f))], 'del/1': v => [v], 'paths/0': v => paths(v).slice(1),
  'range/1': (v, [n]) => Array.from({ length: Math.max(0, Math.min(100000, Math.ceil(Number(n(v)[0])))) }, (_, i) => i), 'range/2': (v, [a, b]) => { const from = Number(a(v)[0]), to = Number(b(v)[0]); return Array.from({ length: Math.max(0, Math.min(100000, Math.ceil(to - from))) }, (_, i) => from + i); },
  'floor/0': v => [Math.floor(Number(v))], 'ceil/0': v => [Math.ceil(Number(v))], 'round/0': v => [Math.round(Number(v))], 'sqrt/0': v => [Math.sqrt(Number(v))], 'fabs/0': v => [Math.abs(Number(v))], 'abs/0': v => [Math.abs(Number(v))],
  'ascii_downcase/0': v => [text(v, 'cannot be downcased').toLowerCase()], 'ascii_upcase/0': v => [text(v, 'cannot be upcased').toUpperCase()], 'startswith/1': (v, [f]) => f(v).map(b => { if (typeof v !== 'string' || typeof b !== 'string') throw new Wrong('startswith() requires string inputs'); return v.startsWith(b); }), 'endswith/1': (v, [f]) => f(v).map(b => { if (typeof v !== 'string' || typeof b !== 'string') throw new Wrong('endswith() requires string inputs'); return v.endsWith(b); }),
  'ltrimstr/1': (v, [f]) => f(v).map(b => typeof v === 'string' && v.startsWith(String(b)) ? v.slice(String(b).length) : v), 'rtrimstr/1': (v, [f]) => f(v).map(b => typeof v === 'string' && String(b) && v.endsWith(String(b)) ? v.slice(0, -String(b).length) : v), 'trim/0': v => [String(v).trim()], 'explode/0': v => [[...String(v)].map(c => c.codePointAt(0)!)], 'implode/0': v => [list(v).map(n => String.fromCodePoint(Number(n))).join('')],
  'test/1': (v, [f]) => f(v).map(b => regex(b).test(text(v, 'cannot be matched, as it is not a string'))), 'test/2': (v, [f, g]) => [regex(f(v)[0], String(g(v)[0])).test(text(v, 'cannot be matched, as it is not a string'))], 'sub/2': (v, [f, g]) => [text(v, 'cannot be matched, as it is not a string').replace(regex(f(v)[0]), String(g(v)[0]))], 'gsub/2': (v, [f, g]) => [text(v, 'cannot be matched, as it is not a string').replace(regex(f(v)[0], 'g'), String(g(v)[0]))], 'recurse/0': v => every(v), 'input/0': () => { throw new Wrong('No more inputs'); }, 'now/0': () => [0],
};
const every = (v: Json): Json[] => [v, ...v !== null && typeof v === 'object' ? list(v).flatMap(every) : []];
const paths = (v: Json, at: Json[] = []): Json[] => [at, ...Array.isArray(v) ? v.flatMap((one, i) => paths(one, [...at, i])) : v instanceof Map ? [...v].flatMap(([key, one]) => paths(one, [...at, key])) : []];

// The places a path names, and a value with one place changed.
function places(node: Node, v: Json, env: Env): Json[][] {
  switch (node.t) {
    case 'self': return [[]];
    case 'field': return places(node.of, v, env).flatMap(path => evaluate(node.key, v, env).map(key => [...path, key]));
    case 'each': return places(node.of, v, env).flatMap(path => { const here = at(v, path); return (Array.isArray(here) ? here.map((_, i) => i as Json) : here instanceof Map ? [...here.keys()] : list(here)).map(key => [...path, key]); });
    case 'pipe': return places(node.a, v, env).flatMap(path => places(node.b, at(v, path), env).map(more => [...path, ...more]));
    case 'comma': return [...places(node.a, v, env), ...places(node.b, v, env)];
    case 'call': if (node.name === 'select') return evaluate(node.args[0], v, env).some(truth) ? [[]] : []; break;
    case 'try': try { return places(node.a, v, env); } catch { return []; }
  }
  throw new Wrong(`Invalid path expression with result ${compact(evaluate(node, v, env)[0] ?? null).slice(0, 10)}`);
}
const at = (v: Json, path: Json[]): Json => path.reduce<Json>(field, v);
function put(v: Json, path: Json[], change: (old: Json) => Json | undefined): Json {
  if (!path.length) return change(v) ?? null;
  const [key, ...rest] = path, last = rest.length === 0, next = field(v, key), now = last ? change(next) : put(next, rest, change);
  if (typeof key === 'number') { const copy = [...(v as Json[] | null) ?? []], i = key < 0 ? copy.length + key : key; if (last && now === undefined) copy.splice(i, 1); else { while (copy.length < i) copy.push(null); copy[i] = now ?? null; } return copy; }
  const copy = new Map(v as Map<string, Json> | null ?? []);
  if (last && now === undefined) copy.delete(String(key)); else copy.set(String(key), now ?? null);
  return copy;
}
const soft = (on: boolean, fn: () => Json[]): Json[] => { if (!on) return fn(); try { return fn(); } catch { return []; } };
function evaluate(node: Node, v: Json, env: Env): Json[] {
  switch (node.t) {
    case 'self': return [v];
    case 'all': return every(v);
    case 'lit': return [node.v];
    case 'var': { if (node.name === 'ENV') return [new Map()]; if (!env.has(node.name)) throw new Wrong(`error: $${node.name} is not defined at <top-level>, line 1:\n$${node.name}\njq: 1 compile error`, 3); return [env.get(node.name)!]; }
    case 'text': return node.parts.reduce<string[]>((all, part) => typeof part === 'string' ? all.map(one => one + part) : evaluate(part, v, env).flatMap(got => all.map(one => one + format(node.as, node.as === 'csv' || node.as === 'tsv' || node.as === 'sh' ? got : got))), ['']);
    case 'format': return [format(node.name, v)];
    case 'field': return evaluate(node.of, v, env).flatMap(of => evaluate(node.key, v, env).flatMap(key => soft(node.soft, () => [field(of, key)])));
    case 'slice': return evaluate(node.of, v, env).flatMap(of => soft(node.soft, () => { if (of === null) return [null]; if (typeof of !== 'string' && !Array.isArray(of)) throw new Wrong(`Cannot index ${kind(of)} with object`); const end = (one: Node | null) => { const got = one ? evaluate(one, v, env)[0] : null; return got === null ? undefined : Number(got); }; return [typeof of === 'string' ? [...of].slice(end(node.from), end(node.to)).join('') : of.slice(end(node.from), end(node.to))]; }));
    case 'each': return evaluate(node.of, v, env).flatMap(of => soft(node.soft, () => list(of)));
    case 'pipe': return evaluate(node.a, v, env).flatMap(one => evaluate(node.b, one, env));
    case 'comma': return [...evaluate(node.a, v, env), ...evaluate(node.b, v, env)];
    case 'neg': return evaluate(node.a, v, env).map(n => { if (typeof n !== 'number') throw new Wrong(`${shown(n)} cannot be negated`); return -n; });
    case 'array': return [node.a ? evaluate(node.a, v, env) : []];
    case 'object': return node.pairs.reduce<Map<string, Json>[]>((all, [key, value]) => evaluate(key, v, env).flatMap(name => {
      if (typeof name !== 'string') throw new Wrong(`Object keys must be strings`);
      return (value ? evaluate(value, v, env) : [field(v, name)]).flatMap(got => all.map(one => new Map([...one, [name, got]])));
    }), [new Map()]);
    case 'if': { for (const [test, then] of node.tests) { if (evaluate(test, v, env).some(truth)) return evaluate(then, v, env); } return node.other ? evaluate(node.other, v, env) : [v]; }
    case 'as': return evaluate(node.of, v, env).flatMap(one => evaluate(node.then, v, new Map([...env, [node.name, one]])));
    case 'reduce': return [evaluate(node.of, v, env).reduce<Json>((sum, one) => evaluate(node.step, sum, new Map([...env, [node.name, one]])).at(-1) ?? null, evaluate(node.from, v, env)[0] ?? null)];
    case 'try': try { return evaluate(node.a, v, env); } catch (error) { if (!(error instanceof Wrong)) throw error; return node.b ? evaluate(node.b, error.message, env) : []; }
    case 'op': {
      if (node.op === '//') { let good: Json[] = []; try { good = evaluate(node.a, v, env).filter(truth); } catch { /* the other side */ } return good.length ? good : evaluate(node.b, v, env); }
      if (node.op === 'and' || node.op === 'or') return evaluate(node.a, v, env).flatMap(a => truth(a) === (node.op === 'or') ? [node.op === 'or'] : evaluate(node.b, v, env).map(truth));
      return evaluate(node.b, v, env).flatMap(b => evaluate(node.a, v, env).map(a => math(node.op, a, b)));
    }
    case 'set': {
      const { op } = node, change = op === '|=' ? (old: Json) => evaluate(node.b, old, env)[0] : ((right: Json) => (old: Json) => op === '=' ? right : op === '//=' ? truth(old) ? old : right : math(op[0], old, right))(evaluate(node.b, v, env)[0] ?? null);
      return [places(node.a, v, env).reduce<Json>((now, path) => put(now, path, change), v)];
    }
    case 'call': {
      if (node.name === 'del') return [places(node.args[0], v, env).reverse().reduce<Json>((now, path) => put(now, path, () => undefined), v)];
      return CALLS[`${node.name}/${node.args.length}`](v, node.args.map(arg => (one: Json) => evaluate(arg, one, env)));
    }
  }
}

const HELP = (version: string) => `Usage:\tjq [OPTIONS] FILTER [FILES...]
\tjq [OPTIONS] -n FILTER

jq is a tool for processing JSON inputs, applying the given filter to
its JSON text inputs and producing the filter's results as JSON on
standard output.
（${version}。使えるオプションだけを載せています）

Command options:
  -n, --null-input          use \`null\` as the single input value;
  -R, --raw-input           read each line as string instead of JSON;
  -s, --slurp               read all inputs into an array and use it as
                            the single input value;
  -c, --compact-output      compact instead of pretty-printed output;
  -r, --raw-output          output strings without escapes and quotes;
  -j, --join-output         implies -r and output without newline after
                            each output;
  -a, --ascii-output        output strings by only ASCII characters
                            using escape sequences;
  -S, --sort-keys           sort keys of each object on output;
  -C, --color-output        colorize JSON output;
  -M, --monochrome-output   disable colored output;
      --tab                 use tabs for indentation;
      --indent n            use n spaces for indentation (max 7 spaces);
  -f, --from-file file      load filter from the file;
      --arg name value      set $name to the string value;
      --argjson name value  set $name to the JSON value;
  -e, --exit-status         set exit status code based on the output;
  -V, --version             show the version;
  -h, --help                show the help;
`;
const LONG: Record<string, string> = { 'null-input': 'n', 'raw-input': 'R', slurp: 's', 'compact-output': 'c', 'raw-output': 'r', 'join-output': 'j', 'ascii-output': 'a', 'sort-keys': 'S', 'color-output': 'C', 'monochrome-output': 'M', tab: 't', 'from-file': 'f', 'exit-status': 'e', version: 'V', help: 'h' };
programs({
  async jq(ctx: Ctx, args) {
    const { m, sh } = ctx, on = new Set<string>(), words: string[] = [], env: Env = new Map(), old = m.distro === 'rhel', version = old ? 'jq-1.6' : 'jq-1.7';
    let indent = '  ';
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '--arg' || arg === '--argjson') {
        if (args.length < i + 3) { ctx.err(`jq: ${arg} takes two parameters (e.g. ${arg} varname ${arg === '--arg' ? 'value' : 'text'})\nUse jq --help for help with command-line options,\nor see the jq manpage, or online docs  at https://jqlang.github.io/jq\n`); return 2; }
        const name = args[++i], value = args[++i];
        if (arg === '--arg') env.set(name, value); else { try { env.set(name, readJson(value)[0] ?? null); } catch { ctx.err(`jq: Invalid JSON text passed to --argjson\n`); return 2; } }
      } else if (arg === '--indent') indent = ' '.repeat(Number(args[++i]));
      else if (['--args', '--jsonargs', '--slurpfile', '--rawfile', '--stream', '--seq', '-L', '--unbuffered'].includes(arg)) return unsupported(ctx, arg);
      else if (arg.startsWith('--') && arg.length > 2 && LONG[arg.slice(2)]) on.add(LONG[arg.slice(2)]);
      else if (/^-[nRscrjaSCMfeVh]+$/.test(arg)) for (const c of arg.slice(1)) on.add(c);
      else if (/^-./.test(arg)) { ctx.err(`jq: Unknown option${old ? ' arguments' : ` ${arg}`}\nUse jq --help for help with command-line options,\nor see the jq manpage, or online docs  at https://${old ? 'stedolan' : 'jqlang'}.github.io/jq\n`); return 2; }
      else words.push(arg);
    }
    if (on.has('h')) { ctx.out(HELP(version)); return 0; }
    if (on.has('V')) { ctx.out(`${version}\n`); return 0; }
    if (!words.length && (ctx.in.tty || ctx.outTty)) { ctx.err(HELP(version)); return 2; }
    const files = words.slice(1);
    let status = 0, last: Json = null, any = false;
    const fail = (error: unknown, where = '') => { if (!(error instanceof Wrong)) throw error; ctx.err(`jq: ${error.message.startsWith('error:') || error.message.startsWith('parse') ? '' : `error${where}: `}${error.message}\n`); return error.status; };
    let filter: Node;
    try { filter = new Parser(on.has('f') ? m.fs.read(words[0], sh.cred, sh.cwd) : words[0] ?? '.').whole(); } catch (error) { return fail(error); }
    const colours: Colours | null = on.has('C') || (ctx.outTty && !on.has('M')) ? { null: old ? '\x1b[1;30m' : '\x1b[0;90m', bool: '\x1b[0;39m', number: '\x1b[0;39m', string: '\x1b[0;32m', shape: '\x1b[1;39m', key: old ? '\x1b[34;1m' : '\x1b[1;34m' } : null;
    const look: Look = { indent: on.has('c') ? '' : on.has('t') ? '\t' : indent, colours, sort: on.has('S'), ascii: on.has('a') };
    const each = (v: Json, where: string) => {
      try {
        for (const got of evaluate(filter, v, env)) { any = true; last = got; ctx.out((on.has('r') || on.has('j')) && typeof got === 'string' ? got : writeJson(got, look)); if (!on.has('j')) ctx.out('\n'); }
      } catch (error) { status = fail(error, ` (at ${where})`); }
    };
    if (on.has('n')) each(null, '<unknown>');
    else {
      const texts: { text: string; name: string }[] = [], values: Json[] = [];
      for (const file of files) { try { texts.push({ text: m.fs.read(file, sh.cred, sh.cwd), name: file }); } catch { const node = m.fs.has(file, sh.cred, sh.cwd); ctx.err(`jq: error: Could not open ${file}: ${node?.type === 'd' ? 'Is a directory' : node ? 'Permission denied' : 'No such file or directory'}\n`.replace('open ', old ? 'open ' : 'open file ')); status = 2; } }
      if (!files.length) texts.push({ text: await ctx.in.all(), name: '<stdin>' });
      for (const { text: body, name } of texts) {
        if (on.has('R')) { for (const line of on.has('s') ? [body] : body.replace(/\n$/, '').split('\n')) each(line, `${name}:1`); continue; }
        let all: Json[] = [], broken: unknown = null;
        try { all = readJson(body); } catch (error) { broken = error; }
        if (on.has('s')) values.push(...all); else all.forEach(v => each(v, `${name}:${body.split('\n').length - 1}`));
        if (broken) { fail(broken); return old ? 2 : 5; }
      }
      if (on.has('s') && !on.has('R')) each(values, `${texts.at(-1)?.name ?? '<unknown>'}:${texts.at(-1)?.text.split('\n').length ?? 1}`);
    }
    if (status) return status;
    return on.has('e') ? !any ? 4 : truth(last) ? 0 : 1 : 0;
  },
});
