// The part of Go's text/template, with the functions of Sprig and Helm, that small charts use (./helm.ts).
import { bin, unbin } from '../shell/vfs.ts';
import { sha256 } from '../shell/commands/text-digest.ts';
import { readYaml, writeYaml, type Obj, type Value } from './yaml.ts';

type Any = Value | undefined | ((...args: Any[]) => Any);
// `fail` and `required` stop with their own words; the others name the place.
export class TemplateError extends Error {}
class Told extends Error {}
type Expr = { t: 'lit'; v: Value } | { t: 'field'; path: string[] } | { t: 'var'; name: string; path: string[] } | { t: 'call'; name: string; args: Expr[] } | { t: 'pipe'; steps: Expr[] } | { t: 'in'; of: Expr; path: string[] };
type Node = { t: 'text'; v: string } | { t: 'out'; e: Expr; at: Place; src: string } | { t: 'set'; name: string; e: Expr; fresh: boolean; at: Place; src: string } | { t: 'if'; arms: { e: Expr | null; src: string; at: Place; body: Node[] }[] } | { t: 'range'; vars: string[]; e: Expr; body: Node[]; other: Node[]; at: Place; src: string } | { t: 'with'; name?: string; e: Expr; body: Node[]; other: Node[]; at: Place; src: string } | { t: 'call'; name: string; e: Expr | null; at: Place; src: string };
interface Place { file: string; line: number; col: number }
export interface Templates { [name: string]: Node[] }

// ---- Reading ----
interface Token { text?: string; code?: string; line: number; col: number }
function tokens(source: string): Token[] {
  const out: Token[] = [];
  let at = 0, trim = false;
  const place = (i: number) => { const before = source.slice(0, i); return { line: before.split('\n').length, col: i - before.lastIndexOf('\n') - 1 }; };
  while (at < source.length) {
    const open = source.indexOf('{{', at);
    let text = source.slice(at, open < 0 ? source.length : open);
    if (trim) text = text.replace(/^\s+/, '');
    trim = false;
    if (open < 0) { out.push({ text, ...place(at) }); break; }
    let from = open + 2;
    if (/^-\s/.test(source.slice(from, from + 2))) { text = text.replace(/\s+$/, ''); from++; }
    out.push({ text, ...place(at) });
    let end = from, quote = '';
    if (/^\s*\/\*/.test(source.slice(from))) { end = source.indexOf('*/', from); if (end < 0) throw new TemplateError(`:${place(open).line}: unclosed comment`); end = source.indexOf('}}', end); } else for (; end < source.length; end++) {
      const c = source[end];
      if (quote) { if (c === '\\' && quote === '"') end++; else if (c === quote) quote = ''; else if (c === '\n' && quote === '"') throw new TemplateError(`:${place(open).line}: unterminated quoted string`); } else if (c === '"' || c === '`') quote = c; else if (source.startsWith('}}', end)) break;
    }
    if (end < 0 || end >= source.length) throw new TemplateError(`:${place(open).line}: unclosed action`);
    let code = source.slice(from, end);
    if (/\s-$/.test(code)) { trim = true; code = code.slice(0, -1); }
    const start = from + code.length - code.trimStart().length;
    out.push({ code: code.trim(), ...place(start) });
    at = end + 2;
  }
  return out;
}
const WORD = /^(?:"(?:[^"\\]|\\.)*"|`[^`]*`|'(?:[^'\\]|\\.)'|-?\d+(?:\.\d+)?(?![\w])|\$?[A-Za-z_]\w*(?:\.\w+)*|\$(?:\.\w+)*|(?:\.\w+)+|\.|:=|=|\||\(|\)|,)/;
function lex(code: string, line: number): string[] {
  const out: string[] = [];
  for (let rest = code.trim(); rest;) { const m = WORD.exec(rest); if (!m) throw new TemplateError(`:${line}: unexpected ${JSON.stringify(rest[0])} in operand`); const space = /\s$/.test(code.slice(0, code.length - rest.length)); out.push(space && m[0].startsWith('.') ? ` ${m[0]}` : m[0]); rest = rest.slice(m[0].length); const gap = rest.length - rest.trimStart().length; rest = rest.trimStart(); if (gap && rest.startsWith('.')) out.push(''); }
  return out.filter(Boolean).map(w => w.trim());
}
function expression(words: string[], line: number): Expr {
  let i = 0;
  const wrong = (word?: string) => new TemplateError(`:${line}: ${word === undefined ? 'missing value for command' : `unexpected ${JSON.stringify(word)} in command`}`);
  const operand = (): Expr => {
    const w = words[i++];
    if (w === undefined) throw wrong();
    if (w === '(') { const inner = pipe(); if (words[i++] !== ')') throw new TemplateError(`:${line}: unclosed left paren`); if (/^\.\w/.test(words[i] ?? '')) return { t: 'in', of: inner, path: words[i++].slice(1).split('.') }; return inner; }
    if (w[0] === '"') return { t: 'lit', v: JSON.parse(w.replace(/\\'/g, "'")) as string };
    if (w[0] === '`') return { t: 'lit', v: w.slice(1, -1) };
    if (w[0] === "'") return { t: 'lit', v: w.charCodeAt(1) };
    if (/^-?\d/.test(w)) return { t: 'lit', v: Number(w) };
    if (w === 'true' || w === 'false') return { t: 'lit', v: w === 'true' };
    if (w === 'nil') return { t: 'lit', v: null };
    if (w[0] === '$') { const [name, ...path] = w.split('.'); return { t: 'var', name, path }; }
    if (w[0] === '.') return { t: 'field', path: w === '.' ? [] : w.slice(1).split('.') };
    if (/^[A-Za-z_]\w*$/.test(w)) { if (!(w in FUNCTIONS) && !['include', 'tpl', 'and', 'or'].includes(w)) throw new TemplateError(`:${line}: function ${JSON.stringify(w)} not defined`); return { t: 'call', name: w, args: [] }; }
    throw wrong(w);
  };
  const command = (): Expr => {
    const first = operand();
    if (first.t === 'call' && !first.args.length) while (i < words.length && words[i] !== '|' && words[i] !== ')') first.args.push(operand());
    else if (i < words.length && words[i] !== '|' && words[i] !== ')') throw new TemplateError(`:${line}: can't give argument to non-function ${words[i - 1]}`);
    return first;
  };
  const pipe = (): Expr => { const steps = [command()]; while (words[i] === '|') { i++; steps.push(command()); } return steps.length > 1 ? { t: 'pipe', steps } : steps[0]; };
  const out = pipe();
  if (i < words.length) throw wrong(words[i]);
  return out;
}
export function parse(name: string, source: string, into: Templates) {
  try {
    const list = tokens(source);
    let i = 0;
    const block = (until: RegExp | null, opened = 0): { body: Node[]; end: string; line: number; col: number } => {
      const body: Node[] = [];
      for (; i < list.length;) {
        const { text, code, line, col } = list[i++], at = { file: name, line, col };
        if (text !== undefined) { if (text) body.push({ t: 'text', v: text }); continue; }
        if (!code || code.startsWith('/*')) continue;
        const word = /^\w+/.exec(code)?.[0] ?? '', rest = code.slice(word.length).trim(), e = (src: string) => expression(lex(src, line), line);
        if (/^(end|else)$/.test(word)) { if (!until?.test(word)) throw new TemplateError(`:${line}: unexpected {{${word}}}`); return { body, end: code, line, col }; }
        if (word === 'if') {
          const arms: Extract<Node, { t: 'if' }>['arms'] = [];
          for (let src = rest, here = at; ;) {
            const inner = block(/^(end|else)$/, line);
            arms.push({ e: src === '\0' ? null : e(src), src, at: here, body: inner.body });
            if (inner.end === 'end') break;
            const more = /^else\s+if\s+([\s\S]+)$/.exec(inner.end);
            src = more ? more[1] : '\0'; here = { file: name, line: inner.line, col: inner.col };
          }
          body.push({ t: 'if', arms });
        } else if (word === 'range' || word === 'with') {
          const m = /^((?:\$\w+\s*,\s*)?\$\w+)\s*:=\s*([\s\S]+)$/.exec(rest), src = m ? m[2] : rest, vars = m ? m[1].split(',').map(v => v.trim()) : [], first = block(/^(end|else)$/, line), other = first.end === 'end' ? [] : block(/^end$/, line).body;
          body.push(word === 'range' ? { t: 'range', vars, e: e(src), src, at, body: first.body, other } : { t: 'with', name: vars[0], e: e(src), src, at, body: first.body, other });
        } else if (word === 'define') { const id = JSON.parse(rest) as string; into[id] = block(/^end$/, line).body; } else if (word === 'template' || word === 'block') { const m = /^("[^"]*")\s*([\s\S]*)$/.exec(rest); if (!m) throw new TemplateError(`:${line}: unexpected ${JSON.stringify(rest)} in template clause`); const id = JSON.parse(m[1]) as string; if (word === 'block') into[id] ??= block(/^end$/, line).body; body.push({ t: 'call', name: id, e: m[2] ? e(m[2]) : null, at, src: code }); } else {
          const m = /^(\$\w*)\s*(:?=)(?!=)\s*([\s\S]+)$/.exec(code);
          body.push(m ? { t: 'set', name: m[1], fresh: m[2] === ':=', e: e(m[3]), src: m[3], at } : { t: 'out', e: e(code), src: code, at });
        }
      }
      if (until) throw new TemplateError(`:${opened}: unexpected EOF`);
      return { body, end: '', line: 0, col: 0 };
    };
    into[name] = block(null).body;
  } catch (error) { if (error instanceof TemplateError && error.message.startsWith(':')) throw new TemplateError(`parse error at (${name}${error.message.replace(/^(:\d+): /, '$1): ')}`); if (error instanceof SyntaxError) throw new TemplateError(`parse error at (${name}): ${error.message}`); throw error; }
}

// ---- Functions ----
const isMap = (value: Any): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const empty = (value: Any) => value === undefined || value === null || value === false || value === 0 || value === '' || (Array.isArray(value) ? !value.length : isMap(value) && !Object.keys(value).length);
const show = (value: Any): string => value === undefined || value === null ? '' : Array.isArray(value) ? `[${value.map(show).join(' ')}]` : isMap(value) ? `map[${Object.keys(value).sort().map(key => `${key}:${show(value[key]) || '<nil>'}`).join(' ')}]` : String(value);
const num = (value: Any) => { const n = Number(value ?? 0); return Number.isNaN(n) ? 0 : n; }, str = (value: Any) => show(value);
const indent = (n: number, text: string) => text.split('\n').map(line => ' '.repeat(n) + line).join('\n');
const ordered = (value: Value): Value => Array.isArray(value) ? value.map(ordered) : isMap(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const printf = (form: Any, ...args: Any[]) => { let i = 0; return str(form).replace(/%([-+#0]*)(\d*)(?:\.(\d+))?([sdvqtfx%])/g, (_, flags: string, wide: string, exact: string | undefined, kind: string) => { if (kind === '%') return '%'; if (i >= args.length) return `%!${kind}(MISSING)`; const value = args[i++], text = kind === 'q' ? JSON.stringify(str(value)) : kind === 'f' ? num(value).toFixed(Number(exact ?? 6)) : kind === 'x' ? num(value).toString(16) : kind === 'd' && typeof value !== 'number' ? `%!d(${typeof value === 'string' ? 'string' : typeof value}=${str(value)})` : str(value); return flags.includes('-') ? text.padEnd(Number(wide)) : text.padStart(Number(wide), flags.includes('0') ? '0' : ' '); }); };
const compare = (a: Any, b: Any) => { if (typeof a !== typeof b) throw new Error('incompatible types for comparison'); return (a as string) < (b as string) ? -1 : (a as string) > (b as string) ? 1 : 0; };
const list = (value: Any): Value[] => Array.isArray(value) ? value : [];
const version = (text: string) => text.replace(/^v/, '').split(/[.+-]/).slice(0, 3).map(part => Number(part) || 0);
const semver = (rule: string, text: string) => rule.split(/\s*,\s*|\s+(?=[<>=^~])/).every(one => { const m = /^([<>=!^~]*)\s*(.+)$/.exec(one)!, [a, b] = [version(text), version(m[2])], c = a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; return m[1] === '>=' ? c >= 0 : m[1] === '>' ? c > 0 : m[1] === '<=' ? c <= 0 : m[1] === '<' ? c < 0 : m[1] === '^' ? c >= 0 && a[0] === b[0] : m[1] === '~' ? c >= 0 && a[0] === b[0] && a[1] === b[1] : m[1] === '!=' ? c !== 0 : c === 0; });
const FUNCTIONS: Record<string, (...args: Any[]) => Any> = {
  default: (other, value) => empty(value) ? other : value, quote: (...args) => args.filter(a => a !== undefined && a !== null).map(a => JSON.stringify(str(a))).join(' '), squote: (...args) => args.filter(a => a !== undefined && a !== null).map(a => `'${str(a)}'`).join(' '),
  toYaml: value => value === undefined ? 'null' : writeYaml(value as Value).replace(/\n$/, ''), toJson: value => JSON.stringify(ordered(value as Value ?? null)), fromYaml: text => readYaml(str(text))[0] ?? {},
  indent: (n, text) => indent(num(n), str(text)), nindent: (n, text) => `\n${indent(num(n), str(text))}`,
  eq: (a, ...rest) => rest.some(b => { if (a === undefined || a === null || b === undefined || b === null) return (a ?? null) === (b ?? null); return compare(a, b) === 0; }), ne: (a, b) => a === undefined || a === null || b === undefined || b === null ? (a ?? null) !== (b ?? null) : compare(a, b) !== 0, lt: (a, b) => compare(a, b) < 0, le: (a, b) => compare(a, b) <= 0, gt: (a, b) => compare(a, b) > 0, ge: (a, b) => compare(a, b) >= 0,
  not: value => empty(value), empty, coalesce: (...args) => args.find(a => !empty(a)) ?? null, ternary: (yes, no, test) => test ? yes : no,
  printf, print: (...args) => args.map(str).join(''), println: (...args) => `${args.map(str).join(' ')}\n`,
  trunc: (n, text) => num(n) < 0 ? str(text).slice(num(n)) : str(text).slice(0, num(n)), trimSuffix: (end, text) => str(end) && str(text).endsWith(str(end)) ? str(text).slice(0, -str(end).length) : str(text), trimPrefix: (start, text) => str(text).startsWith(str(start)) ? str(text).slice(str(start).length) : str(text), trim: text => str(text).trim(), trimAll: (set, text) => { let out = str(text); while (out && str(set).includes(out[0])) out = out.slice(1); while (out && str(set).includes(out.at(-1)!)) out = out.slice(0, -1); return out; },
  upper: text => str(text).toUpperCase(), lower: text => str(text).toLowerCase(), title: text => str(text).replace(/\b\w/g, c => c.toUpperCase()), replace: (a, b, text) => str(text).split(str(a)).join(str(b)), contains: (part, text) => str(text).includes(str(part)), hasPrefix: (part, text) => str(text).startsWith(str(part)), hasSuffix: (part, text) => str(text).endsWith(str(part)), repeat: (n, text) => str(text).repeat(num(n)), splitList: (by, text) => str(text).split(str(by)), join: (by, value) => list(value).map(str).join(str(by)), regexMatch: (rule, text) => new RegExp(str(rule)).test(str(text)), nospace: text => str(text).replace(/\s/g, ''), cat: (...args) => args.map(str).join(' '),
  hasKey: (map, key) => isMap(map) && str(key) in map, dict: (...args) => { const out: Obj = {}; for (let i = 0; i < args.length; i += 2) out[str(args[i])] = (args[i + 1] ?? '') as Value; return out; }, list: (...args) => args as Value[], tuple: (...args) => args as Value[], get: (map, key) => isMap(map) ? map[str(key)] ?? '' : '', set: (map, key, value) => { (map as Obj)[str(key)] = value as Value; return map; }, keys: (...maps) => maps.flatMap(map => isMap(map) ? Object.keys(map) : []), pick: (map, ...names) => Object.fromEntries(Object.entries(map as Obj).filter(([key]) => names.includes(key))), omit: (map, ...names) => Object.fromEntries(Object.entries(map as Obj).filter(([key]) => !names.includes(key))), merge: (...maps) => (maps as Obj[]).reduceRight((out, map) => ({ ...out, ...map }), {}), index: (value, ...path) => path.reduce<Any>((at, key) => Array.isArray(at) ? at[num(key)] : isMap(at) ? at[str(key)] : undefined, value),
  first: value => list(value)[0], last: value => list(value).at(-1), has: (one, value) => list(value).some(other => JSON.stringify(other) === JSON.stringify(one)), append: (value, one) => [...list(value), one as Value], sortAlpha: value => [...list(value)].sort(), uniq: value => [...new Set(list(value))], len: value => typeof value === 'string' ? bin(value).length : Array.isArray(value) ? value.length : isMap(value) ? Object.keys(value).length : (() => { throw new Error('error calling len: len of nil pointer'); })(),
  int: value => Math.trunc(num(value)), int64: value => Math.trunc(num(value)), float64: num, toString: str, atoi: value => Math.trunc(num(value)), add: (...args) => args.reduce<number>((n, a) => n + num(a), 0), sub: (a, b) => num(a) - num(b), mul: (...args) => args.reduce<number>((n, a) => n * num(a), 1), div: (a, b) => Math.trunc(num(a) / num(b)), mod: (a, b) => num(a) % num(b), add1: a => num(a) + 1, max: (...args) => Math.max(...args.map(num)), min: (...args) => Math.min(...args.map(num)), until: n => Array.from({ length: num(n) }, (_, i) => i),
  b64enc: text => btoa(bin(str(text))), b64dec: text => { try { return unbin(atob(str(text))); } catch { return 'illegal base64 data at input byte 0'; } }, sha256sum: text => sha256(bin(str(text))), kindIs: (kind, value) => str(kind) === (value === null || value === undefined ? 'invalid' : Array.isArray(value) ? 'slice' : typeof value === 'object' ? 'map' : typeof value === 'boolean' ? 'bool' : typeof value === 'number' ? 'float64' : 'string'),
  semverCompare: (rule, text) => semver(str(rule), str(text)), required: (words, value) => { if (value === undefined || value === null || value === '') throw new Told(str(words)); return value; }, fail: words => { throw new Told(str(words)); }, lookup: () => ({}),
};

// ---- Running ----
type Scope = Map<string, Any>[];
class Runner {
  templates: Templates; root: Obj; depth = 0;
  constructor(templates: Templates, root: Obj) { this.templates = templates; this.root = root; }
  private go(value: Any, path: string[]): Any {
    let at = value;
    for (const key of path) {
      if (at === undefined || at === null) throw new Error(`nil pointer evaluating interface {}.${key}`);
      if (typeof at === 'function' || !isMap(at)) throw new Error(`can't evaluate field ${key} in type ${Array.isArray(at) ? '[]interface {}' : typeof at === 'number' ? 'float64' : typeof at === 'boolean' ? 'bool' : 'string'}`);
      at = at[key];
    }
    return at;
  }
  private eval(e: Expr, dot: Any, vars: Scope, last: Any[] = []): Any {
    switch (e.t) {
      case 'lit': return e.v;
      case 'field': return this.go(dot, e.path);
      case 'var': { const scope = vars.find(one => one.has(e.name)); if (!scope) throw new Error(`undefined variable "${e.name}"`); return this.go(scope.get(e.name), e.path); }
      case 'in': return this.go(this.eval(e.of, dot, vars), e.path);
      case 'pipe': return e.steps.reduce<Any>((value, one, i) => this.eval(one, dot, vars, i ? [value] : []), undefined);
      case 'call': {
        if (e.name === 'and' || e.name === 'or') { let value: Any; for (const one of [...e.args.map(arg => () => this.eval(arg, dot, vars)), ...last.map(v => () => v)]) { value = one(); if (empty(value) === (e.name === 'and')) return value; } return value; }
        const args = [...e.args.map(arg => this.eval(arg, dot, vars)), ...last];
        if (e.name === 'include') { const name = str(args[0]); if (!this.templates[name]) throw new Error(`error calling include: template: no template "${name}" associated with template "gotpl"`); return this.run(this.templates[name], args[1], name); }
        if (e.name === 'tpl') { const own: Templates = { ...this.templates }; parse('gotpl', str(args[0]), own); return new Runner(own, this.root).run(own.gotpl, args[1], 'gotpl'); }
        return FUNCTIONS[e.name](...args);
      }
    }
  }
  run(nodes: Node[], dot: Any, name: string): string { if (++this.depth > 100) throw new Error('rendering template has a nested reference name: unable to execute template'); const out = this.walk(nodes, dot, [new Map([['$', dot]])], name); this.depth--; return out; }
  private at<T>(place: Place, src: string, what: string, act: () => T): T {
    try { return act(); } catch (error) {
      if (error instanceof TemplateError) throw error;
      if (error instanceof Told) throw new TemplateError(`execution error at (${place.file}:${place.line}:${place.col}): ${error.message}`);
      throw new TemplateError(`template: ${place.file}:${place.line}:${place.col}: executing "${what}" at <${src.length > 40 ? `${src.slice(0, 37)}...` : src}>: ${(error as Error).message}`);
    }
  }
  private walk(nodes: Node[], dot: Any, vars: Scope, name: string): string {
    let out = '';
    for (const n of nodes) {
      if (n.t === 'text') out += n.v;
      else if (n.t === 'out') out += this.at(n.at, n.src, name, () => show(this.eval(n.e, dot, vars)));
      else if (n.t === 'set') { const value = this.at(n.at, n.src, name, () => this.eval(n.e, dot, vars)); (n.fresh ? vars[0] : vars.find(one => one.has(n.name)) ?? vars[0]).set(n.name, value); }
      else if (n.t === 'if') { const arm = n.arms.find(one => !one.e || !empty(this.at(one.at, one.src, name, () => this.eval(one.e!, dot, vars)))); if (arm) out += this.walk(arm.body, dot, [new Map(), ...vars], name); }
      else if (n.t === 'with') { const value = this.at(n.at, n.src, name, () => this.eval(n.e, dot, vars)); out += empty(value) ? this.walk(n.other, dot, [new Map(), ...vars], name) : this.walk(n.body, value, [new Map(n.name ? [[n.name, value]] : []), ...vars], name); }
      else if (n.t === 'range') {
        const value = this.at(n.at, n.src, name, () => { const got = this.eval(n.e, dot, vars); if (got !== null && got !== undefined && typeof got !== 'object' && typeof got !== 'number') throw new Error(`range can't iterate over ${str(got)}`); return got; });
        const pairs: [Any, Any][] = typeof value === 'number' ? Array.from({ length: value }, (_, i) => [i, i]) : Array.isArray(value) ? value.map((one, i) => [i, one]) : isMap(value) ? Object.keys(value).sort().map(key => [key, value[key]]) : [];
        if (!pairs.length) out += this.walk(n.other, dot, [new Map(), ...vars], name);
        for (const [key, one] of pairs) out += this.walk(n.body, one, [new Map<string, Any>(n.vars.length > 1 ? [[n.vars[0], key], [n.vars[1], one]] : n.vars.length ? [[n.vars[0], one]] : []), ...vars], name);
      } else out += this.at(n.at, n.src, name, () => { if (!this.templates[n.name]) throw new Error(`template "${n.name}" not defined`); return this.run(this.templates[n.name], n.e ? this.eval(n.e, dot, vars) : undefined, n.name); });
    }
    return out;
  }
}
export const render = (templates: Templates, name: string, root: Obj) => new Runner(templates, root).run(templates[name], root, name);
