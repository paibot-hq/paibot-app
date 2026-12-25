// The part of YAML that manifests use, read into plain values and written back as kubectl prints it. A mistake is told with its line, in the
// words of the reader that kubectl uses ("yaml: line 5: mapping values are not allowed in this context"), as near as this one can tell them apart.
export type Value = null | boolean | number | string | Value[] | { [key: string]: Value };
export type Obj = Record<string, Value>;
export class YamlError extends Error {}

const KEY = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#[\]{},"'&*!|>%@`-][^#]*?|-[^\s#][^#]*?)\s*:(?=\s|$)/;
interface Line { n: number; indent: number; text: string }

// A document for each part between "---" lines; empty ones are left out.
export function readYaml(text: string): Value[] {
  const raw = text.replace(/\r/g, '').split('\n'), docs: Value[] = [];
  let from = 0;
  if (!raw.at(-1)) raw.pop();
  for (let at = 0; at <= raw.length; at++) {
    if (at < raw.length && !/^---(\s|$)/.test(raw[at])) continue;
    const value = new Reader(raw.slice(from, at), from).read();
    if (value !== undefined) docs.push(value);
    from = at + 1;
  }
  return docs;
}

class Reader {
  raw: string[]; first: number; lines: Line[] = []; at = 0;
  constructor(raw: string[], first: number) {
    this.raw = raw; this.first = first;
    raw.forEach((line, i) => {
      const text = bare(line);
      if (!text.trim()) return;
      if (/^ *\t/.test(line)) throw new YamlError(`yaml: line ${first + i + 1}: found character that cannot start any token`);
      this.lines.push({ n: i, indent: line.length - line.trimStart().length, text: text.trim() });
    });
  }
  private fault(message: string, line: Line) { return new YamlError(`yaml: line ${this.first + line.n + 1}: ${message}`); }
  read(): Value | undefined {
    if (!this.lines.length) return undefined;
    const value = this.block(this.lines[0].indent, -1), rest = this.lines[this.at];
    if (rest) throw this.fault(KEY.test(rest.text) ? 'did not find expected key' : 'could not find expected \':\'', rest);
    return value;
  }
  // `parent`: how far in stands what it belongs to.
  private block(indent: number, parent: number): Value {
    const line = this.lines[this.at];
    if (/^-(\s|$)/.test(line.text)) return this.sequence(indent);
    if (KEY.test(line.text)) return this.mapping(indent);
    this.at++;
    // JSON over several lines.
    let whole = line.text;
    while (/^[[{]/.test(whole) && this.lines[this.at] && open(whole)) whole += ` ${this.lines[this.at++].text}`;
    // Words go on over the lines that are further in; a key among them cannot stand there (the line before it has lost its colon).
    if (!/^[[{"'|>]/.test(whole)) for (let next = this.lines[this.at]; next && next.indent > parent; next = this.lines[this.at]) {
      if (/:(\s|$)/.test(next.text)) throw this.fault('mapping values are not allowed in this context', next);
      whole += ` ${next.text}`; this.at++;
    }
    return this.inline(whole, line);
  }
  private sequence(indent: number): Value[] {
    const items: Value[] = [];
    for (let line = this.lines[this.at]; line?.indent === indent && /^-(\s|$)/.test(line.text); line = this.lines[this.at]) {
      const rest = line.text.slice(1), inner = indent + 1 + rest.length - rest.trimStart().length;
      if (!rest.trim()) { this.at++; const next = this.lines[this.at]; items.push(next && next.indent > indent ? this.block(next.indent, indent) : null); continue; }
      if (KEY.test(rest.trim()) || /^-(\s|$)/.test(rest.trim())) { this.lines[this.at] = { ...line, indent: inner, text: rest.trim() }; items.push(this.block(inner, indent)); continue; }
      this.at++;
      items.push(this.scalar(rest.trim(), line, indent));
    }
    const next = this.lines[this.at];
    if (next && next.indent > indent) throw this.fault("did not find expected '-' indicator", next);
    return items;
  }
  private mapping(indent: number): Obj {
    const map: Obj = {};
    for (let line = this.lines[this.at]; line?.indent === indent; line = this.lines[this.at]) {
      const m = KEY.exec(line.text);
      if (!m) { if (/^-(\s|$)/.test(line.text)) throw this.fault('did not find expected key', line); throw this.fault("could not find expected ':'", line); }
      const key = unquote(m[1]), rest = line.text.slice(m[0].length).trim();
      if (key in map) throw this.fault(`mapping key "${key}" already defined`, line);
      this.at++;
      const next = this.lines[this.at];
      if (rest) map[key] = this.scalar(rest, line, indent);
      else map[key] = next && (next.indent > indent || (next.indent === indent && /^-(\s|$)/.test(next.text))) ? this.block(next.indent, indent) : null;
      const after = this.lines[this.at];
      if (after && after.indent > indent) throw this.fault(rest && KEY.test(after.text) ? 'mapping values are not allowed in this context' : 'did not find expected key', after);
    }
    return map;
  }
  // A value on the same line as its key or dash, with the lines further in that belong to it.
  private scalar(text: string, line: Line, indent: number): Value {
    const block = /^([|>])([+-]?)(\d?)([+-]?)$/.exec(text);
    if (block) return this.literal(line, indent, block[1], block[2] || block[4], Number(block[3]));
    if (!/^[[{"']/.test(text) && KEY.test(text)) throw this.fault('mapping values are not allowed in this context', line);
    let whole = text;
    while (this.lines[this.at] && (this.lines[this.at].indent > indent || (/^[[{]/.test(text) && open(whole)))) {
      const next = this.lines[this.at];
      if (!/^[[{"']/.test(text) && KEY.test(next.text)) throw this.fault('mapping values are not allowed in this context', next);
      whole += ` ${next.text}`; this.at++;
    }
    return this.inline(whole, line);
  }
  private literal(line: Line, indent: number, style: string, chomp: string, said: number): string {
    const taken: string[] = [];
    let inner = said && indent + said, n = line.n + 1;
    for (; n < this.raw.length; n++) {
      const text = this.raw[n], depth = text.length - text.trimStart().length;
      if (!text.trim()) { taken.push(''); continue; }
      if (depth <= indent) break;
      inner ||= depth;
      taken.push(text.slice(Math.min(inner, depth)));
    }
    while (this.lines[this.at] && this.lines[this.at].n < n) this.at++;
    let end = taken.length;
    while (end && !taken[end - 1]) end--;
    const body = style === '|' ? taken.slice(0, end).join('\n') : taken.slice(0, end).join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ').replace(/\n\n/g, '\n');
    return body + (chomp === '-' ? '' : chomp === '+' ? '\n'.repeat(taken.length - end + 1) : body && '\n');
  }
  private inline(text: string, line: Line): Value {
    if (!/^[[{]/.test(text)) {
      if (/^["']/.test(text) && !/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')$/.test(text)) throw this.fault(text.length > 1 && text.endsWith(text[0]) ? 'did not find expected key' : 'found unexpected end of stream', line);
      if (/^[@`%]/.test(text)) throw this.fault('found character that cannot start any token', line);
      return plain(text);
    }
    let at = 0;
    const space = () => { while (text[at] === ' ') at++; };
    const one = (): Value => {
      space();
      const open = text[at];
      if (open === '[' || open === '{') {
        const close = open === '[' ? ']' : '}', list: Value[] = [], map: Obj = {};
        at++;
        for (space(); text[at] !== close; space()) {
          if (at >= text.length) throw this.fault(`did not find expected ',' or '${close}'`, line);
          const value = one();
          space();
          if (open === '[') list.push(value);
          else if (text[at] === ':') { at++; map[String(value)] = one(); space(); } else map[String(value)] = null;
          if (text[at] === ',') at++; else if (text[at] !== close) throw this.fault(`did not find expected ',' or '${close}'`, line);
        }
        at++;
        return open === '[' ? list : map;
      }
      const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|(?:[^,[\]{}:]|:(?=[^\s,]))*)/.exec(text.slice(at))!;
      at += m[0].length;
      return plain(m[0].trim());
    };
    const value = one();
    space();
    if (at < text.length) throw this.fault('did not find expected key', line);
    return value;
  }
}

// Whether a list or a map in brackets goes on; brackets within quotes do not count.
const open = (text: string) => { const s = text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'/g, ''); return (s.match(/[[{]/g)?.length ?? 0) > (s.match(/[\]}]/g)?.length ?? 0); };
// A line without its comment.
function bare(line: string): string {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { if (c === '\\' && quote === '"') i++; else if (c === quote) quote = ''; }
    else if ((c === '"' || c === "'") && /[\s[{,:-]/.test(line[i - 1] ?? ' ')) quote = c;
    else if (c === '#' && /\s/.test(line[i - 1] ?? ' ')) return line.slice(0, i);
  }
  return line;
}
const unquote = (text: string) => text[0] === '"' ? JSON.parse(text) as string : text[0] === "'" ? text.slice(1, -1).replace(/''/g, "'") : text;
function plain(text: string): Value {
  if (/^["']/.test(text)) { try { return unquote(text); } catch { return text.slice(1, -1); } }
  if (text === '' || text === '~' || /^(null|Null|NULL)$/.test(text)) return null;
  if (/^(true|True|TRUE)$/.test(text)) return true;
  if (/^(false|False|FALSE)$/.test(text)) return false;
  if (/^0o?[0-7]+$/.test(text)) return parseInt(text.replace('o', ''), 8);
  if (/^[-+]?(\d+|\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(text)) return Number(text);
  return text;
}

// As kubectl prints: keys in alphabetical order, lists not indented under their key, words quoted only when they would read as something else.
export function writeYaml(value: Value, indent = 0): string {
  const pad = ' '.repeat(indent);
  if (Array.isArray(value)) return value.length ? value.map(one => typeof one === 'string' && one.includes('\n') ? `${pad}- ${lines(one, pad)}` : simple(one) ? `${pad}- ${word(one)}\n` : `${pad}- ${writeYaml(one, indent + 2).slice(indent + 2)}`).join('') : `${pad}[]\n`;
  if (value && typeof value === 'object') {
    return Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => {
      const one = value[key], name = word(key);
      if (typeof one === 'string' && one.includes('\n')) return `${pad}${name}: ${lines(one, pad)}`;
      if (simple(one)) return `${pad}${name}: ${word(one)}\n`;
      return `${pad}${name}:\n${writeYaml(one, Array.isArray(one) ? indent : indent + 2)}`;
    }).join('');
  }
  return `${pad}${word(value)}\n`;
}
// A text of several lines, two further in than what it belongs to. One that begins with a space or an empty line says how far that is; spaces at the end of a line would be lost to the eye.
const lines = (text: string, pad: string) => / \n| $|\t|\r/.test(text) || !text.trim() ? `${JSON.stringify(text)}\n` : `|${/^[ \n]/.test(text) ? '2' : ''}${/\n\n$/.test(text) ? '+' : text.endsWith('\n') ? '' : '-'}\n${text.replace(/\n$/, '').split('\n').map(line => line && `${pad}  ${line}`).join('\n')}\n`;
const simple = (value: Value) => value === null || typeof value !== 'object' || !Object.keys(value).length;
// '10:00' too was a number once, and is quoted.
function word(value: Value): string {
  if (value !== null && typeof value === 'object') return Array.isArray(value) ? '[]' : '{}';
  if (typeof value !== 'string') return String(value);
  if (value === '' || typeof plain(value) !== 'string' || /^(yes|no|on|off|y|n)$/i.test(value) || /^\d{4}-\d\d-\d\dT/.test(value) || /^[-+]?\d[\d_]*(:[0-5]?\d)+(\.[\d_]*)?$/.test(value)) return JSON.stringify(value);
  return /^[\s\-?:,[\]{}#&*!|>'"%@`]|: |\s#|:$|\s$/.test(value) && !/^-[^\s]/.test(value) ? `'${value.replace(/'/g, "''")}'` : value;
}
