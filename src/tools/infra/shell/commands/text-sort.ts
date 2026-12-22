// sort: GNU sort's keys and ways of comparing.
import type { Ctx } from '../shell.ts';
import { collation } from './text-collate.ts';
import { FsError } from '../vfs.ts';
import { bad, isStdin, linesOf, options, plain, readFile, shownName, textPrograms, write } from './text-lib.ts';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const UNITS = 'KMGTPEZYRQ';
const by = <T>(a: T, b: T) => a < b ? -1 : a > b ? 1 : 0;
const number = (text: string) => { const m = /^[ \t\n]*(-?)(\d*\.?\d*)/.exec(text)!; const v = Number(m[2] === '.' || m[2] === '' ? 0 : m[2]); return m[1] && v ? -v : v; };
const general = (text: string) => { const m = /^\s*([-+]?(?:inf(?:inity)?|nan|0x[0-9a-f]+|(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?))/i.exec(text); if (!m) return -Infinity * 2; const t = m[1].toLowerCase(); return t.includes('nan') ? -Number.MAX_VALUE : t.includes('inf') ? t.startsWith('-') ? -Infinity : Infinity : Number(t); };
// 2K before 1M: the unit counts first, then the number.
const human = (text: string): [number, number] => { const m = /^[ \t]*(-?)(\d*\.?\d*)([KkMGTPEZYRQ]?)/.exec(text)!, v = number(m[1] + m[2]), sign = v < 0 ? -1 : 1; return [v === 0 ? 0 : sign * (m[3] ? UNITS.indexOf(m[3].toUpperCase()) + 1 : 0), v]; };
const month = (text: string) => MONTHS.indexOf(text.replace(/^[ \t]+/, '').slice(0, 3).toUpperCase());
// GNU's order of versions: digits as numbers, ~ before everything, letters before other signs, the file ending left for last.
export function versionOrder(a: string, b: string): number {
  if (a === b) return 0;
  for (const special of ['', '.', '..']) { if (a === special) return -1; if (b === special) return 1; }
  if (a.startsWith('.') !== b.startsWith('.')) return a.startsWith('.') ? -1 : 1;
  const cut = (text: string) => text.replace(/(?:\.[A-Za-z~][A-Za-z0-9~]*)*$/, '');
  return parts(cut(a), cut(b)) || parts(a, b);
}
function parts(a: string, b: string): number {
  const weight = (c: string | undefined) => c === undefined ? 0 : /\d/.test(c) ? 0 : c === '~' ? -1 : /[A-Za-z]/.test(c) ? c.charCodeAt(0) : c.charCodeAt(0) + 256;
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    while ((i < a.length && !/\d/.test(a[i])) || (j < b.length && !/\d/.test(b[j]))) { const d = weight(a[i]) - weight(b[j]); if (d) return Math.sign(d); i++; j++; }
    const x = /^\d*/.exec(a.slice(i))![0], y = /^\d*/.exec(b.slice(j))![0];
    i += x.length; j += y.length;
    const p = x.replace(/^0+/, ''), q = y.replace(/^0+/, ''), d = p.length - q.length || by(p, q);
    if (d) return Math.sign(d);
  }
  return 0;
}

type Way = '' | 'n' | 'g' | 'h' | 'M' | 'V' | 'R';
interface Key { from: number; fromChar: number; to: number; toChar: number; way: Way; reverse: boolean; fold: boolean; dictionary: boolean; printable: boolean; blankFrom: boolean; blankTo: boolean; own: boolean }
const setWay = (key: Key, c: string) => {
  switch (c) { case 'n': case 'g': case 'h': case 'M': case 'V': case 'R': key.way = c; break; case 'r': key.reverse = true; break; case 'f': key.fold = true; break; case 'd': key.dictionary = true; break; case 'i': key.printable = true; break; case 'b': key.blankFrom = key.blankTo = true; }
};
const blank = (): Key => ({ from: 0, fromChar: 0, to: Infinity, toChar: 0, way: '', reverse: false, fold: false, dictionary: false, printable: false, blankFrom: false, blankTo: false, own: false });
function readKey(ctx: Ctx, spec: string): Key {
  const key = blank();
  let i = 0;
  const digits = (what: string) => { const m = /^\d+/.exec(spec.slice(i)); if (!m) throw plain(ctx, `${what}: invalid count at start of ‘${spec.slice(i)}’`, 2); i += m[0].length; return Number(m[0]); };
  const invalid = (what: string) => plain(ctx, `${what}: invalid field specification ‘${spec}’`, 2);
  const letters = (end: boolean) => { while (/[bdfgiMhnRrV]/.test(spec[i] ?? '')) { const c = spec[i++]; key.own = true; if (c === 'b') { if (end) key.blankTo = true; else key.blankFrom = true; } else setWay(key, c); } };
  key.from = digits('invalid number at field start') - 1;
  if (key.from < 0) throw invalid('field number is zero');
  if (spec[i] === '.') { i++; key.fromChar = digits("invalid number after '.'") - 1; if (key.fromChar < 0) throw invalid('character offset is zero'); }
  letters(false);
  if (spec[i] === ',') {
    i++;
    key.to = digits("invalid number after ','") - 1;
    if (key.to < 0) throw invalid('field number is zero');
    if (spec[i] === '.') { i++; key.toChar = digits("invalid number after '.'"); }
    letters(true);
  }
  if (i < spec.length) throw invalid('stray character in field spec');
  return key;
}
// The part of a line a key names. Without -t, a field begins with the blanks before it.
function part(line: string, key: Key, tab: string | null): string {
  if (key.from === 0 && key.fromChar === 0 && key.to === Infinity && !key.blankFrom) return line;
  const skip = (n: number, at = 0) => {
    for (let k = 0; k < n && at < line.length; k++) {
      if (tab !== null) { while (at < line.length && line[at] !== tab) at++; if (at < line.length) at++; continue; }
      while (line[at] === ' ' || line[at] === '\t') at++;
      while (at < line.length && line[at] !== ' ' && line[at] !== '\t') at++;
    }
    return at;
  };
  let from = skip(key.from);
  if (key.blankFrom) while (line[from] === ' ' || line[from] === '\t') from++;
  from = Math.min(line.length, from + key.fromChar);
  if (key.to === Infinity) return line.slice(from);
  let to: number;
  if (key.toChar === 0) { to = skip(key.to + 1); if (tab !== null && to > 0 && line[to - 1] === tab && (to < line.length || line.split(tab).length > key.to + 1)) to--; } else {
    to = skip(key.to);
    if (key.blankTo) while (line[to] === ' ' || line[to] === '\t') to++;
    to = Math.min(line.length, to + key.toChar);
  }
  return line.slice(from, Math.max(from, to));
}
function compareKey(a: string, b: string, key: Key, salt: number, order: (a: string, b: string) => number): number {
  switch (key.way) {
    case 'n': return by(number(a), number(b));
    case 'g': return by(general(a), general(b));
    case 'h': { const [p, x] = human(a), [q, y] = human(b); return by(p, q) || by(x, y); }
    case 'M': return by(month(a), month(b));
    case 'V': return versionOrder(a, b);
    case 'R': return by(scatter(a, salt), scatter(b, salt)) || by(a, b);
  }
  const clean = (text: string) => { let t = text; if (key.dictionary) t = t.replace(/[^\p{L}\p{N} \t]/gu, ''); else if (key.printable) t = t.replace(/[^ -~]/g, ''); return key.fold ? t.toUpperCase() : t; };
  return key.dictionary || key.printable || key.fold ? order(clean(a), clean(b)) : order(a, b);
}
const scatter = (text: string, salt: number) => { let h = salt; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0; return h; };

// -m: takes the smaller of the files' next lines, without looking whether each file is in order.
function merge<T>(rows: T[], starts: number[], compare: (a: T, b: T) => number) {
  const files = starts.map((from, i) => rows.slice(from, starts[i + 1])), out: T[] = [];
  for (;;) {
    const best = files.reduce<T[] | null>((min, file) => file.length && (!min || compare(file[0], min[0]) < 0) ? file : min, null);
    if (!best) break;
    out.push(best.shift()!);
  }
  rows.splice(0, rows.length, ...out);
}

async function sort(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['b|ignore-leading-blanks', 'd|dictionary-order', 'f|ignore-case', 'g|general-numeric-sort', 'i|ignore-nonprinting', 'M|month-sort', 'h|human-numeric-sort', 'n|numeric-sort', 'R|random-sort', 'r|reverse', 'V|version-sort', 'sort=', 'c', 'C', 'check=?', 'k|key=', 'm|merge', 'o|output=', 's|stable', 't|field-separator=', 'u|unique', 'z|zero-terminated', 'T|temporary-directory=', 'S|buffer-size=', 'parallel=', '!debug', '!files0-from=', '!random-source=', '!batch-size=', '!compress-program='],
    { usage: '[OPTION]... [FILE]...', does: '行を並べかえます。', status: 2 });
  const tabOption = o.get('t');
  if (tabOption === '') throw plain(ctx, 'empty tab', 2);
  if (tabOption !== undefined && tabOption.length > 1 && tabOption !== '\\0') throw plain(ctx, `multi-character tab ‘${tabOption.replace(/\\/g, '\\\\')}’`, 2);
  const tab = tabOption === undefined ? null : tabOption === '\\0' ? '\u0000' : tabOption;
  const main = blank(), ways: string[] = [];
  for (const [key, v] of o.list) {
    let c = key;
    if (key === 'sort') { c = ({ 'general-numeric': 'g', 'human-numeric': 'h', month: 'M', numeric: 'n', random: 'R', version: 'V' } as Record<string, string>)[v]; if (!c) throw bad(ctx, `invalid argument ‘${v}’ for ‘--sort’`, 2); }
    if ('bdfgiMhnRrV'.includes(c)) { setWay(main, c); if ('dgiMhnRV'.includes(c) && !ways.includes(c)) ways.push(c); }
  }
  // Letters that cannot stand together, in the order GNU sort lists them.
  const clash = ways.filter(c => 'ghnMRV'.includes(c));
  if (clash.length > 1 && !(clash.length === 2 && clash.includes('R') && clash.includes('V'))) throw plain(ctx, `options '-${[...'dfghinMRV'].filter(c => ways.includes(c)).sort((a, b) => 'dghiMnRV'.indexOf(a) - 'dghiMnRV'.indexOf(b)).join('')}' are incompatible`, 2);
  const keys = o.list.filter(([key]) => key === 'k').map(([, v]) => readKey(ctx, v)).map(key => key.own ? key : { ...main, from: key.from, fromChar: key.fromChar, to: key.to, toChar: key.toChar });
  if (!keys.length) keys.push(main);
  const plainKeys = !o.has('k') && !main.way && !main.fold && !main.dictionary && !main.printable && !main.blankFrom;
  const end = o.has('z') ? '\u0000' : '\n', unique = o.has('u'), salt = Math.floor(ctx.m.world.random() * 2 ** 31);
  const check = o.has('c') || o.has('C') || o.has('check'), quiet = o.has('C') || ['quiet', 'silent'].includes(o.get('check') ?? '');
  if (check && o.has('o')) throw plain(ctx, "options '-co' are incompatible", 2);
  if (check && o.rest.length > 1) throw plain(ctx, `extra operand '${o.rest[1]}' not allowed with -c`, 2);

  const order = collation(ctx.m, ctx.sh);
  interface Row { line: string; keys: string[] }
  const rows: Row[] = [], starts: number[] = [];
  for (const name of o.rest.length ? o.rest : ['-']) {
    let text: string;
    try { text = isStdin(name) ? await ctx.in.all() : readFile(ctx, name); } catch (error) {
      if (!(error instanceof FsError)) throw error;
      return ctx.fail(error.code === 'EISDIR' ? `read failed: ${shownName(name)}: ${error.message}` : `cannot read: ${shownName(name)}: ${error.message}`, 2);
    }
    starts.push(rows.length);
    for (const line of linesOf(text, end)) rows.push({ line, keys: plainKeys ? [line] : keys.map(key => part(line, key, tab)) });
  }
  const compare = (a: Row, b: Row): number => {
    for (let k = 0; k < keys.length; k++) { const d = compareKey(a.keys[k], b.keys[k], keys[k], salt, order); if (d) return keys[k].reverse ? -d : d; }
    // The whole line settles a tie, unless -s or -u.
    if (unique || o.has('s')) return 0;
    const d = order(a.line, b.line);
    return main.reverse ? -d : d;
  };
  if (check) {
    const at = rows.findIndex((row, i) => i > 0 && (unique ? compare(rows[i - 1], row) >= 0 : compare(rows[i - 1], row) > 0));
    if (at < 0) return 0;
    if (!quiet) ctx.fail(`${o.rest[0] ?? '-'}:${at + 1}: disorder: ${rows[at].line}`);
    return 1;
  }
  if (o.has('m')) merge(rows, starts, compare); else rows.sort(compare);
  const kept = unique ? rows.filter((row, i) => i === 0 || compare(rows[i - 1], row) !== 0) : rows;
  const out = kept.map(row => row.line + end).join('');
  const file = o.get('o');
  if (file === undefined) { ctx.out(out); return 0; }
  try { write(ctx, file, out); } catch (error) { if (!(error instanceof FsError)) throw error; return ctx.fail(`open failed: ${shownName(file)}: ${error.message}`, 2); }
  return 0;
}
textPrograms({ sort });
