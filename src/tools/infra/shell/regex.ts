// POSIX regular expressions (basic, as grep and sed read them, and extended, as grep -E) as JS ones, with the words GNU grep and
// GNU sed use for a wrong one. JS takes the first alternative that fits where POSIX takes the longest; `PosixRegExp` looks further.
import { byteChar } from './vfs.ts';

export class RegexError extends Error {}
export interface RegexOptions {
  extended?: boolean; ignoreCase?: boolean; fixed?: boolean; global?: boolean; whole?: '' | 'word' | 'line';
  // sed's: \n, \t and others stand for characters, stricter about what a * may follow; ^ and $ at each line (M).
  sed?: boolean; multiline?: boolean;
  // grep -P: as JS reads it, or nearly.
  perl?: boolean;
  // Letters and such are the ASCII ones only (mawk, which works on bytes).
  ascii?: boolean;
  // Ranges end in ASCII letters only, as in the C.UTF-8 locale: [ぁ-ん] is an error there, and fine in ja_JP.UTF-8.
  asciiRanges?: boolean;
}

const WORD = '[\\p{L}\\p{N}_]', NOT_WORD = '[^\\p{L}\\p{N}_]';
const SPACE = '\\t-\\r \\u0085\\u1680\\u2000-\\u2006\\u2008-\\u200a\\u2028\\u2029\\u205f\\u3000';
const CLASSES: Record<string, string> = {
  alpha: '\\p{L}', digit: '0-9', alnum: '\\p{L}\\p{N}', upper: '\\p{Lu}', lower: '\\p{Ll}', space: SPACE, blank: ' \\t\\u3000', punct: '\\p{P}\\p{S}',
  xdigit: '0-9A-Fa-f', cntrl: '\\p{Cc}', print: '\\p{L}\\p{N}\\p{M}\\p{P}\\p{S}\\p{Zs}', graph: '\\p{L}\\p{N}\\p{M}\\p{P}\\p{S}',
};
const ASCII: Record<string, string> = {
  alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\t-\\r ', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f', cntrl: '\\x00-\\x1f\\x7f', print: ' -~', graph: '!-~',
};
const literal = (c: string) => /[\\^$.*+?()[\]{}|/]/.test(c) ? `\\${c}` : c;
const inClass = (c: string) => /[\\\]^[-]/.test(c) ? `\\${c}` : c;

export class PosixRegExp extends RegExp {
  // Whether a longer match may exist than the first that JS finds; what grep warns about; how many groups there are.
  longest = false;
  warnings: string[] = [];
  groups = 0;
  private further = new Map<number, RegExp>();
  // matchAll works on a copy, which must know as much.
  constructor(pattern: string | RegExp, flags?: string) { super(pattern, flags); if (pattern instanceof PosixRegExp) { this.longest = pattern.longest; this.groups = pattern.groups; } }
  override exec(text: string): RegExpExecArray | null {
    const found = super.exec(text);
    let m = found!;
    if (!found || !this.longest || text.length > 4000) return found;
    const at = m.index;
    for (let tries = 0; tries < 60 && at + m[0].length < text.length; tries++) {
      const end: number = [...text.slice(0, at + m[0].length)].length;
      let re = this.further.get(end);
      if (!re) { re = new RegExp(`(?:${this.source})(?<!(?<![\\s\\S])[\\s\\S]{0,${end}})`, `${this.flags.replace(/[gy]/g, '')}y`); this.further.set(end, re); }
      re.lastIndex = at;
      const more: RegExpExecArray | null = re.exec(text);
      if (!more) break;
      m = more;
    }
    if (this.global || this.sticky) this.lastIndex = at + m[0].length;
    return m;
  }
  // Whether it matches anywhere, always from the start of the text.
  override test(text: string): boolean { this.lastIndex = 0; const found = super.exec(text) !== null; this.lastIndex = 0; return found; }
}

const cache = new Map<string, PosixRegExp>();
export function posixRegex(source: string, options: RegexOptions = {}): PosixRegExp {
  const key = JSON.stringify([source, options]);
  let re = cache.get(key);
  if (!re) {
    const { extended = false, ignoreCase = false, fixed = false, global = false, whole = '', sed = false, multiline = false, perl = false, ascii = false, asciiRanges = false } = options;
    const warnings: string[] = [];
    let groups = 0, longest = false, body: string, flags = `${ignoreCase ? 'i' : ''}${multiline ? 'm' : ''}${global ? 'g' : ''}su`;
    const lines = sed ? [source] : source.split('\n');
    if (fixed) body = [...lines].sort((a, b) => b.length - a.length).map(line => [...line].map(literal).join('')).join('|');
    else if (perl) { const p = perlSource(source); body = p.body; if (p.ignoreCase && !flags.includes('i')) flags += 'i'; }
    else {
      const parts = lines.map(line => { const t = translate(line, extended, sed, groups, { classes: ascii ? ASCII : CLASSES, asciiRanges }); groups = t.groups; longest ||= t.longest; warnings.push(...t.warnings); return t.body; });
      body = parts.join('|'); longest ||= parts.length > 1;
    }
    if (whole === 'word') body = `(?<!${WORD})(?:${body})(?!${WORD})`;
    if (whole === 'line') body = `^(?:${body})$`;
    try { re = new PosixRegExp(body, flags); } catch { throw new RegexError(perl ? perlError(source) : 'Invalid regular expression'); }
    re.longest = longest; re.warnings = warnings; re.groups = groups;
    if (cache.size > 500) cache.clear();
    cache.set(key, re);
  }
  re.lastIndex = 0;
  return re;
}
export const toRegex = (source: string, options: RegexOptions = {}): RegExp => posixRegex(source, options);

const SED_ESCAPES: Record<string, string> = { n: '\n', t: '\t', f: '\f', v: '\v', a: '\u0007', r: '\r' };
// \d065, \o101, \x41 of sed: the character and how long it is written.
export function numbered(text: string): [string, number] | null {
  const m = /^\\(?:d(\d{3})|o([0-7]{3})|x([0-9A-Fa-f]{1,2}))/.exec(text);
  return m ? [byteChar(m[1] ? Number(m[1]) & 255 : parseInt(m[2] ?? m[3], m[2] ? 8 : 16)), m[0].length] : null;
}

interface Tables { classes: Record<string, string>; asciiRanges: boolean }
// A bracket expression from its [ on: as JS writes it, and where it ends.
function bracket(source: string, start: number, sed: boolean, { classes, asciiRanges }: Tables): { body: string; end: number } {
  const unmatched = () => new RegexError('Unmatched [, [^, [:, [., or [=');
  let i = start + 1;
  const negated = source[i] === '^';
  if (negated) i++;
  const first = i;
  let body = '', plainOnly = true;
  // One end of a range, or null for a class.
  const one = (): string | null => {
    if (source[i] === '[' && ':.='.includes(source[i + 1] ?? '?')) {
      const kind = source[i + 1], end = source.indexOf(`${kind}]`, i + 2);
      if (end < 0) throw unmatched();
      const name = source.slice(i + 2, end);
      i = end + 2;
      if (kind === ':') { if (!classes[name]) throw new RegexError('Invalid character class name'); body += classes[name]; plainOnly = false; return null; }
      if ([...name].length !== 1) throw new RegexError('Invalid collation character');
      return name;
    }
    if (sed && source[i] === '\\') {
      const n = numbered(source.slice(i));
      if (n) { i += n[1]; return n[0]; }
      if (SED_ESCAPES[source[i + 1]]) { i += 2; return SED_ESCAPES[source[i - 1]]; }
    }
    const c = String.fromCodePoint(source.codePointAt(i)!);
    i += c.length;
    return c;
  };
  for (;;) {
    if (i >= source.length) throw unmatched();
    if (source[i] === ']' && i > first) break;
    const from = one();
    if (from === null) continue;
    if (source[i] === '-' && source[i + 1] !== ']' && i + 1 < source.length) {
      i++;
      const to = one();
      if (asciiRanges && (from > '\u007f' || (to !== null && to > '\u007f'))) throw new RegexError('Invalid collation character');
      if (to === null || to.codePointAt(0)! < from.codePointAt(0)!) throw new RegexError('Invalid range end');
      body += `${inClass(from)}-${inClass(to)}`;
    } else body += inClass(from);
  }
  if (plainOnly && !negated && /^:.*:$/s.test(source.slice(first, i)) && i - first > 1) throw new RegexError('character class syntax is [[:space:]], not [:space:]');
  return { body: `[${negated ? '^' : ''}${body}]`, end: i };
}

function translate(source: string, extended: boolean, sed: boolean, base: number, tables: Tables): { body: string; groups: number; longest: boolean; warnings: string[] } {
  let out = '', groups = base, longest = false;
  // Where the last atom begins (a * applies to it), -1 when there is none; whether it already has a * of its own.
  let atom = -1, repeated = false;
  const open: { at: number; number: number }[] = [], closed = new Set<number>(), warnings: string[] = [];
  const add = (text: string) => { atom = out.length; repeated = false; out += text; };
  const repeat = (text: string) => {
    if (repeated) out = `${out.slice(0, atom)}(?:${out.slice(atom)})`;
    if (out[out.length - 1] === ')') longest = true;
    out += text; repeated = true;
  };
  for (let i = 0; i < source.length; i++) {
    const c = String.fromCodePoint(source.codePointAt(i)!);
    if (c === '[') { const b = bracket(source, i, sed, tables); add(b.body); i = b.end; continue; }
    let token = c, special: boolean;
    if (c === '\\') {
      const n = sed ? numbered(source.slice(i)) : null;
      if (n) { add(literal(n[0])); i += n[1] - 1; continue; }
      if (i + 1 >= source.length) throw new RegexError('Trailing backslash');
      token = String.fromCodePoint(source.codePointAt(i + 1)!);
      i += token.length;
      if (/[1-9]/.test(token)) {
        const number = Number(token) + base;
        if (!closed.has(number)) throw new RegexError('Invalid back reference');
        add(`(?:\\${number})`); continue;
      }
      switch (token) {
        case '<': out += `(?<!${WORD})(?=${WORD})`; atom = -1; continue;
        case '>': out += `(?<=${WORD})(?!${WORD})`; atom = -1; continue;
        case 'b': out += `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`; atom = -1; continue;
        case 'B': out += `(?:(?<=${WORD})(?=${WORD})|(?<!${WORD})(?!${WORD}))`; atom = -1; continue;
        case '`': out += '(?<![\\s\\S])'; continue;
        case "'": out += '(?![\\s\\S])'; continue;
        case 'w': add(WORD); continue;
        case 'W': add(NOT_WORD); continue;
        case 's': add(`[${SPACE}]`); continue;
        case 'S': add(`[^${SPACE}]`); continue;
      }
      if (sed && SED_ESCAPES[token]) { add(literal(SED_ESCAPES[token])); continue; }
      special = !extended && '(){|+?'.includes(token);
    } else { special = (extended ? '(){|+?*.^$' : '*.^$').includes(c); i += c.length - 1; }
    if (!special) { add(literal(token)); continue; }
    switch (token) {
      case '(': open.push({ at: out.length, number: ++groups }); out += '('; atom = -1; repeated = false; continue;
      case ')': {
        const group = open.pop();
        if (!group) { if (extended && !sed) { add('\\)'); continue; } throw new RegexError('Unmatched ) or \\)'); }
        out += ')'; atom = group.at; repeated = false; closed.add(group.number);
        continue;
      }
      case '|': out += '|'; atom = -1; repeated = false; longest = true; continue;
      // Not a byte that is no part of a letter.
      case '.': add('[^\\udc80-\\udcff]'); continue;
      case '^': if (extended || out === '' || /(^|[^\\])[(|]$/.test(out)) { out += '^'; atom = -1; repeated = false; } else add('\\^'); continue;
      case '$': {
        const rest = source.slice(i + 1);
        if (extended || rest === '' || rest.startsWith('\\)') || rest.startsWith('\\|')) { out += '$'; atom = -1; } else add('\\$');
        continue;
      }
      case '*': case '+': case '?':
        if (atom < 0) {
          if (!extended) { add(literal(token)); continue; }
          if (sed) throw new RegexError('Invalid preceding regular expression');
          warnings.push(`${token} at start of expression`);
          continue;
        }
        if (sed && !extended && repeated) throw new RegexError('Invalid preceding regular expression');
        repeat(token);
        continue;
      case '{': {
        const rest = source.slice(i), m = (extended ? /^\{(\d*)(,?)(\d*)\}/ : /^\{(\d*)(,?)(\d*)\\\}/).exec(rest);
        if (!m || (!m[1] && !m[2])) {
          if (extended && !sed) { add('\\{'); continue; }
          throw new RegexError(rest.includes(extended ? '}' : '\\}') ? 'Invalid content of \\{\\}' : 'Unmatched \\{');
        }
        const from = Number(m[1] || 0), to = m[2] ? m[3] ? Number(m[3]) : Infinity : from;
        if (to < from) throw new RegexError('Invalid content of \\{\\}');
        if (from > 32767 || (to !== Infinity && to > 32767)) throw new RegexError('Regular expression too big');
        i += m[0].length - 1;
        if (atom < 0) {
          if (sed) throw new RegexError('Invalid preceding regular expression');
          if (extended) warnings.push('{...} at start of expression'); else add([...`{${m[1]}${m[2]}${m[3]}}`].map(literal).join(''));
          continue;
        }
        if (sed && !extended && repeated) throw new RegexError('Invalid preceding regular expression');
        repeat(`{${from}${m[2]}${m[3]}}`);
      }
    }
  }
  if (open.length) throw new RegexError('Unmatched ( or \\(');
  return { body: out, groups, longest, warnings };
}

// Perl's writing where JS has another: \h, \A, \z, \K, POSIX classes, (?i) at the start, and backslashes JS does not allow.
function perlSource(source: string): { body: string; ignoreCase: boolean } {
  let ignoreCase = false, text = source.replace(/^\(\?i\)/, () => { ignoreCase = true; return ''; });
  const kept = text.search(/(?<!\\)(?:\\\\)*\\K/);
  if (kept >= 0) { const at = text.indexOf('\\K', kept); text = `(?<=${text.slice(0, at)})${text.slice(at + 2)}`; }
  const body = text.replace(/\[:(\w+):\]/g, (whole, name: string) => CLASSES[name] ?? whole).replace(/\\([\s\S])/g, (whole, c: string) => {
    if (c === 'h') return '[ \\t]';
    if (c === 'A') return '(?<![\\s\\S])';
    if (c === 'z' || c === 'Z') return '(?![\\s\\S])';
    return /[A-Za-z0-9^$\\.*+?()[\]{}|/-]/.test(c) ? whole : c;
  }).replace(/(\[[^\]]*\])|\\-/g, (whole, set?: string) => set ?? (whole === '\\-' ? '-' : whole));
  return { body, ignoreCase };
}
const perlError = (source: string) => {
  const opened = (source.match(/(?<!\\)\(/g) ?? []).length, shut = (source.match(/(?<!\\)\)/g) ?? []).length;
  return opened > shut ? 'missing closing parenthesis' : opened < shut ? 'unmatched closing parenthesis' : /\[[^\]]*$/.test(source) ? 'missing terminating ] for character class' : /^[*+?]|\([*+]/.test(source) ? 'quantifier does not follow a repeatable item' : 'unrecognized character follows \\';
};
