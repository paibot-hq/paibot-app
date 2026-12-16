// The numbers behind info/cross-entropy's forecast-bars demos (./cross-entropy.tsx), from the approved sample page's script,
// apart so that the tests can check them (../../cross-entropy-demo.test.mjs). Natural logarithms (nats); 0 log 0 = 0.

export type Dist = readonly number[];

// H(p) = −Σ p ln p.
export function ent(p: Dist) {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * Math.log(x);
  return s;
}

// H(p, q) = −Σ p ln q; Infinity when an outcome with p > 0 has q = 0.
export function ce(p: Dist, q: Dist) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 0) {
      if (!(q[i] > 0)) return Infinity;
      s -= p[i] * Math.log(q[i]);
    }
  }
  return s;
}

// KL(p‖q) = Σ p ln(p/q) ≥ 0; Infinity as for ce.
export function kl(p: Dist, q: Dist) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 0) {
      if (!(q[i] > 0)) return Infinity;
      s += p[i] * Math.log(p[i] / q[i]);
    }
  }
  return Math.max(0, s);
}

// The Jensen–Shannon divergence, ≤ ln 2 and always finite.
export function js(p: Dist, q: Dist) {
  const m = p.map((x, i) => (x + q[i]) / 2);
  return (kl(p, m) + kl(q, m)) / 2;
}

// q with its k-th entry set to v (clamped to [0, 1]); the others shrink in their old proportions so that the sum stays 1
// (shared equally when they were all 0).
export function setOne(q: Dist, k: number, v: number): number[] {
  const n = q.length;
  const x = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  const rest = 1 - x;
  let others = 0;
  for (let j = 0; j < n; j++) if (j !== k) others += q[j];
  return q.map((qj, j) => (j === k ? x : others > 1e-12 ? qj * rest / others : rest / (n - 1)));
}

// A probability as shown: 3 decimals for 0 < q < 0.01 and 0.99 < q < 1 (so that it is not read as 0 or 1), one significant
// figure under 0.001, "0.000001 未満" under that; never an exponent.
export function qText(v: number) {
  if (v > 0 && v < 0.000001) return '0.000001 未満';
  if (v > 0 && v < 0.001) return v.toPrecision(1);
  if ((v > 0 && v < 0.01) || (v > 0.99 && v < 1)) return v.toFixed(3);
  return v.toFixed(2);
}

// "= 0.5×(−ln 0.40) + …", the terms with p > 0; "（p = 0 の項は 0）" when p has a 0.
export function termsText(p: Dist, q: Dist) {
  const terms: string[] = [];
  for (let i = 0; i < p.length; i++) if (p[i] > 0) terms.push(`${(Math.round(p[i] * 10) / 10).toFixed(1)}×(−ln ${qText(q[i])})`);
  return `= ${terms.join(' + ')}${p.some(x => x === 0) ? '　（p = 0 の項は 0）' : ''}`;
}

// A number in nats, ∞ for Infinity; never "−0.00".
export function natText(x: number, digits = 2) {
  if (x === Infinity) return '∞';
  return (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits).replace('-', '−');
}

export type SceneKey = 'weather' | 'word';
export interface Scene { name: string; labels: readonly [string, string, string]; p: Dist; note: string; A: Dist; B: Dist }
export const SCENES: Record<SceneKey, Scene> = {
  weather: { name: '天気予報（3択）', labels: ['晴れ', 'くもり', '雨'], p: [0.5, 0.3, 0.2], note: '', A: [0.9, 0.08, 0.02], B: [0.4, 0.3, 0.3] },
  word: { name: '次の単語（LLM）', labels: ['暑い', '寒い', '眠い'], p: [0, 1, 0], note: '「今日はとても ___」の正解は「寒い」（p = 1 の one-hot）', A: [0.9, 0.02, 0.08], B: [0.4, 0.3, 0.3] },
};

// The halving ladder: q = 1, 1/2, …, 1/16 and the penalty −ln q.
export const LADDER = [['q = 1', 1], ['q = 1/2', 0.5], ['q = 1/4', 0.25], ['q = 1/8', 0.125], ['q = 1/16', 0.0625]] as const;

// The training curves (a sketch): KL = 1.4 e^(−3t) above which the loss runs H(p) ≈ 1.03 higher.
export const TRAIN_HP = 1.03;
export const trainKl = (t: number) => 1.4 * Math.exp(-3 * t);
