// The order of letters in the locale a command runs in. C and C.UTF-8 go by the code; en_US and the like put a beside A and look past
// the signs; ja_JP goes by the Japanese standard's table (signs, ASCII, kana, kanji), what is not in it coming last.
import type { Machine } from '../machine.ts';
import { localeName, locales } from '../zone.ts';
import { charset } from './text-iconv.ts';

type Order = (a: string, b: string) => number;
interface Env { env(name: string): string | undefined }
export const byCode: Order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// The signs count for nothing (file-old beside fileold) until all else is the same; then the one that has a sign first comes first.
const SIGNS = ' !"#%&\'()*+,-./:;<=>?@[\\]^_`{|}~', SIGN = /[ !"#%-/:-@[-`{-~]/g;
let english: Order | null = null, japanese: Order | null = null;
function makeEnglish(): Order {
  const { compare } = new Intl.Collator('en'), signs = (text: string) => text.replace(/[^]/g, c => { const at = SIGNS.indexOf(c); return at < 0 ? '~' : String.fromCharCode(33 + at); });
  return (a, b) => compare(a.replace(SIGN, ''), b.replace(SIGN, '')) || byCode(signs(a), signs(b)) || byCode(a, b);
}
function makeJapanese(): Order {
  const euc = charset('EUC-JP')!, weights = new Map<string, number>();
  const weight = (c: string) => {
    let n = weights.get(c);
    if (n === undefined) { const bytes = euc.encode(c); n = bytes === null ? 0x10000 + c.codePointAt(0)! : bytes.length === 1 ? bytes.charCodeAt(0) : bytes[0] === '\u008e' ? bytes.charCodeAt(1) : bytes.charCodeAt(0) * 256 + bytes.charCodeAt(1); weights.set(c, n); }
    return n;
  };
  return (a, b) => {
    const x = [...a], y = [...b];
    for (let i = 0; i < x.length && i < y.length; i++) { const d = weight(x[i]) - weight(y[i]); if (d) return d; }
    return x.length - y.length;
  };
}
export function collation(m: Machine, sh: Env): Order {
  const name = sh.env('LC_ALL') || sh.env('LC_COLLATE') || sh.env('LANG') || 'C';
  if (/^(C|POSIX)\b/.test(name) || !locales(m).includes(localeName(name))) return byCode;
  return name.startsWith('ja') ? japanese ??= makeJapanese() : english ??= makeEnglish();
}
