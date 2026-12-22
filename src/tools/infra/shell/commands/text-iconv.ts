// Character codes for iconv: UTF-8 and the others a Japanese text may be in. The tables come from the browser's own decoder.
type Unit = { char: string; length: number } | null;
export interface Charset { decode(data: string, at: number): Unit; encode(char: string): string | null; start?: string; end?(): string }

const TABLES = new Map<string, { to: Map<string, string>; from: Map<string, string> }>();
// Signs the browser reads as Windows does, and glibc as the JIS standard has them.
const JIS: Record<string, string> = { '\uff5e': '\u301c', '\u2225': '\u2016', '\uff0d': '\u2212', '\uffe0': '\u00a2', '\uffe1': '\u00a3', '\uffe2': '\u00ac' };
const WINDOWS = Object.fromEntries(Object.entries(JIS).map(([a, b]) => [b, a]));
function table(kind: 'sjis' | 'cp932' | 'euc') {
  let found = TABLES.get(kind);
  if (found) return found;
  found = { to: new Map(), from: new Map() };
  const decoder = new TextDecoder(kind === 'euc' ? 'euc-jp' : 'shift_jis');
  // The rows of the standard first, then the makers' additions, which CP932 alone takes.
  const leads: number[] = [];
  const add = (from: number, to: number) => { for (let n = from; n <= to; n++) leads.push(n); };
  if (kind === 'euc') { add(0xa1, 0xa8); add(0xb0, 0xf4); } else { add(0x81, 0x84); add(0x88, 0x9f); add(0xe0, 0xea); if (kind === 'cp932') { add(0x87, 0x87); add(0xfa, 0xfc); add(0xed, 0xee); } }
  for (const lead of leads) for (let trail = kind === 'euc' ? 0xa1 : 0x40; trail <= 0xfe; trail++) {
    if (kind !== 'euc' && (trail === 0x7f || trail > 0xfc)) continue;
    let char = decoder.decode(Uint8Array.of(lead, trail));
    if ([...char].length !== 1 || char === '\ufffd') continue;
    if (kind !== 'cp932') char = JIS[char] ?? char;
    const bytes = String.fromCharCode(lead, trail);
    found.from.set(bytes, char);
    if (!found.to.has(char)) found.to.set(char, bytes);
  }
  TABLES.set(kind, found);
  return found;
}
const ascii = (c: string) => c < '\u0080';
const code = (data: string, at: number) => data.charCodeAt(at);
const shift = (kind: 'sjis' | 'cp932'): Charset => ({
  decode(data, at) {
    const n = code(data, at);
    if (kind === 'sjis' && (n === 0x5c || n === 0x7e)) return { char: n === 0x5c ? '\u00a5' : '\u203e', length: 1 };
    if (n < 0x80) return { char: data[at], length: 1 };
    if (n >= 0xa1 && n <= 0xdf) return { char: String.fromCharCode(n - 0xa1 + 0xff61), length: 1 };
    const char = table(kind).from.get(data.slice(at, at + 2));
    return char ? { char, length: 2 } : null;
  },
  encode(char) {
    if (ascii(char)) return char;
    if (char >= '\uff61' && char <= '\uff9f') return String.fromCharCode(char.charCodeAt(0) - 0xff61 + 0xa1);
    if (kind === 'sjis' && char === '\u00a5') return '\\';
    return table(kind).to.get(char) ?? (kind === 'cp932' ? table(kind).to.get(WINDOWS[char] ?? '') : undefined) ?? null;
  },
});
const euc: Charset = {
  decode(data, at) {
    if (ascii(data[at])) return { char: data[at], length: 1 };
    if (code(data, at) === 0x8e && code(data, at + 1) >= 0xa1 && code(data, at + 1) <= 0xdf) return { char: String.fromCharCode(code(data, at + 1) - 0xa1 + 0xff61), length: 2 };
    const char = table('euc').from.get(data.slice(at, at + 2));
    return char ? { char, length: 2 } : null;
  },
  encode(char) {
    if (ascii(char)) return char;
    if (char >= '\uff61' && char <= '\uff9f') return `\u008e${String.fromCharCode(char.charCodeAt(0) - 0xff61 + 0xa1)}`;
    return table('euc').to.get(char) ?? null;
  },
};
// ISO-2022-JP switches between ASCII and JIS X 0208 with escape codes.
function jis(): Charset {
  let reading = false, writing = false;
  return {
    decode(data, at) {
      const escape = /^\x1b(?:\$[@B]|\([BJ])/.exec(data.slice(at, at + 3));
      if (escape) { reading = escape[0][1] === '$'; return { char: '', length: 3 }; }
      if (!reading || data[at] === '\n') return code(data, at) < 0x80 ? { char: data[at], length: 1 } : null;
      const char = table('euc').from.get(String.fromCharCode(code(data, at) | 0x80, code(data, at + 1) | 0x80));
      return char ? { char, length: 2 } : null;
    },
    encode(char) {
      if (ascii(char)) { const out = (writing ? '\x1b(B' : '') + char; writing = false; return out; }
      const bytes = table('euc').to.get(char);
      if (!bytes) return null;
      const out = (writing ? '' : '\x1b$B') + String.fromCharCode(code(bytes, 0) & 0x7f, code(bytes, 1) & 0x7f);
      writing = true;
      return out;
    },
    end() { const out = writing ? '\x1b(B' : ''; writing = false; return out; },
  };
}
function wide(size: 2 | 4, order: 'le' | 'be' | ''): Charset {
  let big = order === 'be';
  const put = (n: number) => { const bytes = Array.from({ length: size }, (_, i) => String.fromCharCode((n >>> (8 * i)) & 255)); return (big ? bytes.reverse() : bytes).join(''); };
  const get = (data: string, at: number) => { let n = 0; for (let i = 0; i < size; i++) n = n * 256 + code(data, big ? at + i : at + size - 1 - i); return n; };
  return {
    start: order ? '' : put(0xfeff),
    decode(data, at) {
      if (at + size > data.length) return null;
      if (at === 0 && !order) { const n = get(data, 0); if (n === 0xfeff) return { char: '', length: size }; if (n === (size === 2 ? 0xfffe : 0xfffe0000)) { big = true; return { char: '', length: size }; } }
      const n = get(data, at);
      if (size === 2 && n >= 0xd800 && n < 0xdc00) return at + 4 > data.length ? null : { char: String.fromCharCode(n, get(data, at + 2)), length: 4 };
      return n > 0x10ffff || (n >= 0xd800 && n < 0xe000) ? null : { char: String.fromCodePoint(n), length: size };
    },
    encode: char => size === 4 ? put(char.codePointAt(0)!) : Array.from({ length: char.length }, (_, i) => put(char.charCodeAt(i))).join(''),
  };
}
const utf8: Charset = {
  decode(data, at) {
    const n = code(data, at), length = n < 0x80 ? 1 : n >= 0xc2 && n < 0xe0 ? 2 : n >= 0xe0 && n < 0xf0 ? 3 : n >= 0xf0 && n < 0xf5 ? 4 : 0;
    if (length < 2) return length ? { char: data[at], length } : null;
    try { return { char: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(data.slice(at, at + length), c => c.charCodeAt(0))), length }; } catch { return null; }
  },
  encode: char => String.fromCharCode(...new TextEncoder().encode(char)),
};
const single = (top: number): Charset => ({ decode: (data, at) => code(data, at) < top ? { char: data[at], length: 1 } : null, encode: char => char.codePointAt(0)! < top ? char : null });

const NAMES: [string[], () => Charset][] = [
  [['UTF-8', 'UTF8'], () => utf8], [['ASCII', 'US-ASCII', 'ANSI_X3.4-1968', 'US'], () => single(0x80)], [['ISO-8859-1', 'ISO8859-1', 'ISO88591', 'LATIN1', 'L1'], () => single(0x100)],
  [['SHIFT_JIS', 'SHIFT-JIS', 'SJIS', 'MS_KANJI', 'CSSHIFTJIS'], () => shift('sjis')], [['CP932', 'MS932', 'WINDOWS-31J', 'SJIS-WIN', 'SJIS-OPEN', 'IBM943'], () => shift('cp932')],
  [['EUC-JP', 'EUCJP', 'UJIS'], () => euc], [['ISO-2022-JP', 'ISO2022JP', 'CSISO2022JP'], jis],
  [['UTF-16', 'UTF16'], () => wide(2, '')], [['UTF-16LE', 'UTF16LE', 'UCS-2LE', 'UCS2'], () => wide(2, 'le')], [['UTF-16BE', 'UTF16BE', 'UCS-2BE'], () => wide(2, 'be')],
  [['UTF-32', 'UTF32'], () => wide(4, '')], [['UTF-32LE', 'UTF32LE', 'UCS-4LE'], () => wide(4, 'le')], [['UTF-32BE', 'UTF32BE', 'UCS-4BE'], () => wide(4, 'be')],
];
export const charsetNames = NAMES.map(([names]) => names);
export const charset = (name: string): Charset | null => NAMES.find(([names]) => names.includes(name.toUpperCase()))?.[1]() ?? null;

// //TRANSLIT: a letter the code does not have, in ones it has: é as e, ① as (1), ㈱ as (株). ? when there is no way.
const LIKE: Record<string, string> = {
  '©': '(C)', '®': '(R)', '™': '(TM)', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '¢': 'c', '—': '--', '–': '-', '―': '-', '‐': '-', '‑': '-', '−': '-', '“': '"', '”': '"', '„': ',,', '‟': '"', '‘': "'", '’': "'", '‚': ',', '‛': "'",
  '«': '<<', '»': '>>', '‹': '<', '›': '>', '×': 'x', '÷': '/', '±': '+-', '→': '->', '←': '<-', '⇒': '=>', '⇔': '<=>', '•': 'o', '·': '.', '≠': '!=', '≤': '<=', '≥': '>=', 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE',
  'ø': 'o', 'Ø': 'O', 'đ': 'd', 'Ð': 'D', 'þ': 'th', 'Þ': 'TH', 'ł': 'l', 'Ł': 'L', 'ı': 'i', '†': '+', '¦': '|', '¬': '!', '─': '-', '│': '|', '┌': '+', '┐': '+', '└': '+', '┘': '+', '㎡': 'm^2', '\u200b': '',
};
export function transliterate(char: string, encode: (char: string) => string | null, depth = 0): string | null {
  const whole = encode(char);
  if (whole !== null) return whole;
  const flat = char.normalize('NFKD').replace(/\p{Mn}/gu, '');
  const like = LIKE[char] ?? (/[\u2460-\u2473\u3251-\u325f\u3280-\u32bf]/.test(char) ? `(${flat})` : /[¼½¾\u2150-\u215e]/.test(char) ? ` ${flat.replace('\u2044', '/')} ` : flat);
  if (like === char || depth > 3) return null;
  let out = '';
  for (const c of like) { const bytes = transliterate(c, encode, depth + 1); if (bytes === null) return null; out += bytes; }
  return out;
}
