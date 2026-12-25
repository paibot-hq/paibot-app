// Quantities ("500m", "1.5Gi", 0.5) as numbers, and in the one form in which the API server gives them back.
import type { Value } from './yaml.ts';

const SHAPE = /^([+-]?)(\d*)\.?(\d*)(|[KMGTPE]i|[numkMGTPE]|[eE][+-]?\d+)$/;
const DECIMAL: Record<string, number> = { n: -9, u: -6, m: -3, '': 0, k: 3, M: 6, G: 9, T: 12, P: 15, E: 18 }, BINARY = ['', 'Ki', 'Mi', 'Gi', 'Ti', 'Pi', 'Ei'];
const factor = (suffix: string) => suffix.endsWith('i') ? 1024 ** BINARY.indexOf(suffix) : 10 ** (DECIMAL[suffix] ?? Number(suffix.slice(1)));
// As a number (bytes, cores); NaN when it is none.
export function amountOf(value: Value | undefined): number {
  const m = SHAPE.exec(String(value ?? 0));
  return m && (m[2] || m[3]) ? Number(`${m[1]}${m[2] || 0}.${m[3] || 0}`) * factor(m[4]) : NaN;
}
const BILLION = 1_000_000_000n, suffixOf = (e: number) => Object.keys(DECIMAL).find(key => DECIMAL[key] === e)!;
// What the server makes of it: no fraction, and the largest suffix that leaves none; Ki, Mi stay of their kind, but below 1Ki or with a part of a byte.
// null when it is no quantity.
export function canonical(value: Value | undefined): string | null {
  const m = SHAPE.exec(String(value ?? '').trim());
  if (!m || !(m[2] || m[3])) return null;
  const [, sign, whole, part, suffix] = m, two = suffix.endsWith('i'), power = suffix && /^[eE]./.test(suffix), ten = two ? 0 : DECIMAL[suffix] ?? Number(suffix.slice(1));
  if (Math.abs(ten) > 30) return null;
  // In billionths, the least the server knows; what is less is made up to one.
  const top = BigInt(whole + part) * (two ? 1024n ** BigInt(BINARY.indexOf(suffix)) : 1n), shift = 9 + ten - part.length, by = 10n ** BigInt(Math.abs(shift));
  let n = shift >= 0 ? top * by : (top + by - 1n) / by;
  if (!n) return '0';
  const minus = sign === '-' ? '-' : '';
  if (two && n % BILLION === 0n && n / BILLION >= 1024n) { let i = 0; for (n /= BILLION; n % 1024n === 0n && i < 6; n /= 1024n) i++; return `${minus}${n}${BINARY[i]}`; }
  let e = -9;
  for (; n % 1000n === 0n && e < 18; n /= 1000n) e += 3;
  return `${minus}${n}${power ? e ? `e${e}` : '' : suffixOf(e)}`;
}
