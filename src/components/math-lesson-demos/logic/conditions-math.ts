// logic/conditions's intervals demo: two intervals P and Q on the number line (each end at a value in −5..5, included,
// excluded, or none: the interval runs on to infinity), whether one lies inside the other, a counterexample if not, and
// what that makes p for q.

export type EndKind = 'in' | 'out' | 'inf';
export interface End { at: number; kind: EndKind }
export interface Interval { lo: End; hi: End }
export const END_MIN = -5, END_MAX = 5, GAP = 1;

const lowOf = (i: Interval) => (i.lo.kind === 'inf' ? -Infinity : i.lo.at);
const highOf = (i: Interval) => (i.hi.kind === 'inf' ? Infinity : i.hi.at);

// A part of the line: from lo to hi, each end in or not.
interface Part { lo: number; loIn: boolean; hi: number; hiIn: boolean }
const empty = (p: Part) => p.lo > p.hi || (p.lo === p.hi && !(p.loIn && p.hiIn));

// The parts of A outside B: left of B's low end, right of B's high end.
function outside(A: Interval, B: Interval): Part[] {
  const parts: Part[] = [];
  const aLo = lowOf(A), aHi = highOf(A), aLoIn = A.lo.kind === 'in', aHiIn = A.hi.kind === 'in';
  if (B.lo.kind !== 'inf') {
    const q = B.lo.at, qIn = B.lo.kind === 'out'; // q itself is outside B when B leaves it out
    const hi = Math.min(q, aHi), hiIn = q < aHi ? qIn : q > aHi ? aHiIn : qIn && aHiIn;
    const part = { lo: aLo, loIn: aLoIn, hi, hiIn };
    if (!empty(part)) parts.push(part);
  }
  if (B.hi.kind !== 'inf') {
    const q = B.hi.at, qIn = B.hi.kind === 'out';
    const lo = Math.max(q, aLo), loIn = q > aLo ? qIn : q < aLo ? aLoIn : qIn && aLoIn;
    const part = { lo, loIn, hi: aHi, hiIn: aHiIn };
    if (!empty(part)) parts.push(part);
  }
  return parts;
}

// A point of the leftmost part: the point itself, the midpoint, or 1 inside its end (0.5 when that would leave −6..6).
function pick(p: Part) {
  if (p.lo === p.hi) return p.lo;
  if (p.lo === -Infinity) return p.hi - 1 < -5.5 ? -5.5 : p.hi - 1;
  if (p.hi === Infinity) return p.lo + 1 > 5.5 ? 5.5 : p.lo + 1;
  return (p.lo + p.hi) / 2;
}

// Whether A ⊂ B, and if not, a counterexample (in A, not in B).
export function inside(A: Interval, B: Interval): { holds: true } | { holds: false; x: number } {
  const parts = outside(A, B);
  return parts.length ? { holds: false, x: pick(parts[0]) } : { holds: true };
}

export type Verdict = 'both' | 'sufficient' | 'necessary' | 'neither';
export function verdict(P: Interval, Q: Interval): Verdict {
  const pq = inside(P, Q).holds, qp = inside(Q, P).holds;
  return pq && qp ? 'both' : pq ? 'sufficient' : qp ? 'necessary' : 'neither';
}

export const contains = (I: Interval, x: number) =>
  (I.lo.kind === 'inf' || x > I.lo.at || (x === I.lo.at && I.lo.kind === 'in')) &&
  (I.hi.kind === 'inf' || x < I.hi.at || (x === I.hi.at && I.hi.kind === 'in'));

const iv = (lo: number, loK: EndKind, hi: number, hiK: EndKind): Interval => ({ lo: { at: lo, kind: loK }, hi: { at: hi, kind: hiK } });
export const PRESETS = {
  sufficient: { P: iv(-1, 'out', 2, 'out'), Q: iv(-3, 'inf', 3, 'out') },
  necessary: { P: iv(-3, 'inf', 3, 'out'), Q: iv(-1, 'out', 2, 'out') },
  both: { P: iv(0, 'in', 4, 'in'), Q: iv(0, 'in', 4, 'in') },
  neither: { P: iv(-3, 'out', 1, 'out'), Q: iv(0, 'out', 4, 'out') },
} as const;

// "−1 < x < 2", "x < 3", "0 ≤ x ≤ 4", "all real numbers" (null).
export function intervalText(I: Interval) {
  const n = (v: number) => String(v).replace('-', '−');
  const lo = I.lo.kind === 'inf' ? '' : `${n(I.lo.at)} ${I.lo.kind === 'in' ? '≤' : '<'} `;
  const hi = I.hi.kind === 'inf' ? '' : ` ${I.hi.kind === 'in' ? '≤' : '<'} ${n(I.hi.at)}`;
  if (!lo && !hi) return null;
  if (!lo) return `x${hi}`;
  if (!hi) return `x ${I.lo.kind === 'in' ? '≥' : '>'} ${n(I.lo.at)}`;
  return `${lo}x${hi}`;
}
export const num = (v: number) => String(v).replace('-', '−');
