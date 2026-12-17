// The numbers behind ml/trees-ensembles's split-picker demo (./trees-ensembles.tsx), apart so that the tests can check them
// (../../trees-ensembles-demo.test.mjs). Counts are integers and the Gini impurities are fractions: G = 1 − (a/n)² − (b/n)²
// = 2ab/n², so that equal splits give equal numbers and 0.0625 rounds to 0.063.

export const LABELS = ['A', 'A', 'A', 'A', 'B', 'A', 'B', 'B', 'B', 'B', 'A', 'B'] as const; // at x = 1, 2, …, 12
export const T_FIRST = 1.5, T_LAST = 11.5, T_START = 6.5;

// A fraction num/den with den > 0.
export interface Fraction { num: number; den: number }
const value = (q: Fraction) => q.num / q.den;

// Rounded to `digits` decimals from the fraction itself (half up), never below 0: −0.000 is shown as 0.000.
export function roundFraction(q: Fraction, digits = 3) {
  if (q.den <= 0 || q.num <= 0) return (0).toFixed(digits);
  const scale = 10 ** digits;
  const n = Math.floor((2 * q.num * scale + q.den) / (2 * q.den));
  return (n / scale).toFixed(digits);
}

export interface Node { a: number; b: number; n: number; gini: Fraction }
function node(labels: readonly string[]): Node {
  const a = labels.filter(l => l === 'A').length, b = labels.length - a, n = labels.length;
  return { a, b, n, gini: n === 0 ? { num: 0, den: 1 } : { num: 2 * a * b, den: n * n } };
}

export interface Split {
  threshold: number; left: Node; right: Node; parent: Node;
  weighted: Fraction; // N_L/N G_L + N_R/N G_R
  gain: Fraction; // ΔG = G_parent − weighted, cut at 0 below
}

// The split at a threshold between two points (x < threshold goes left).
export function split(threshold: number, labels: readonly string[] = LABELS): Split {
  const k = Math.max(0, Math.min(labels.length, Math.ceil(threshold - 1))); // points 1..k are left of the threshold
  const left = node(labels.slice(0, k)), right = node(labels.slice(k)), parent = node(labels);
  const N = labels.length;
  // weighted = (2·aL·bL/nL + 2·aR·bR/nR) / N; empty sides contribute 0.
  const lPart = left.n ? { num: 2 * left.a * left.b, den: left.n } : { num: 0, den: 1 };
  const rPart = right.n ? { num: 2 * right.a * right.b, den: right.n } : { num: 0, den: 1 };
  const weighted = N ? { num: lPart.num * rPart.den + rPart.num * lPart.den, den: lPart.den * rPart.den * N } : { num: 0, den: 1 };
  const gainNum = parent.gini.num * weighted.den - weighted.num * parent.gini.den;
  const gain = N ? { num: Math.max(0, gainNum), den: parent.gini.den * weighted.den } : { num: 0, den: 1 };
  return { threshold, left, right, parent, weighted, gain };
}

export const thresholds = (labels: readonly string[] = LABELS) => labels.slice(1).map((_, i) => i + 1.5);
export const allSplits = (labels: readonly string[] = LABELS) => thresholds(labels).map(t => split(t, labels));

// The threshold(s) with the largest ΔG (compared as fractions).
export function bestThresholds(labels: readonly string[] = LABELS) {
  const splits = allSplits(labels);
  let best: Split[] = [];
  for (const s of splits) {
    const cmp = best.length ? s.gain.num * best[0].gain.den - best[0].gain.num * s.gain.den : 1;
    if (cmp > 0) best = [s]; else if (cmp === 0) best.push(s);
  }
  return best.map(s => s.threshold);
}

export const fractionValue = value;

// A fraction as shown: exact with 4 decimals when it ends there (0.4375, 0.0625), else rounded to 3 (half up). With 3 alone
// 0.500 − 0.438 = 0.063 would not add up as shown.
export function fractionText(q: Fraction) {
  if (q.den > 0 && q.num > 0 && (q.num * 10000) % q.den === 0 && (q.num * 1000) % q.den !== 0) return roundFraction(q, 4);
  return roundFraction(q, 3);
}
