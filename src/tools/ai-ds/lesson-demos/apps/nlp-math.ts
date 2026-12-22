// The numbers behind apps/nlp's demos (./nlp.tsx), apart so that the tests can check them (../../nlp-demo.test.mjs).

import type { Lang } from '../lang';

export type Vec2 = readonly [number, number];

// word-vectors: four words as arrows from the origin (the word in each language).
export const WORDS: readonly { word: Record<Lang, string>; v: Vec2 }[] = [
  { word: { ja: '犬', en: 'dog', zh: '狗' }, v: [3, 1] },
  { word: { ja: '猫', en: 'cat', zh: '猫' }, v: [2.5, 1.5] },
  { word: { ja: '車', en: 'car', zh: '车' }, v: [-1, 3] },
  { word: { ja: '走る', en: 'run', zh: '跑' }, v: [1.5, 2.5] },
];
export const LEN_MIN = 0.5, LEN_MAX = 4;

// cos θ = a·b / (|a||b|); 0 when either is the zero vector (never, after clampLength).
export function cosine(a: Vec2, b: Vec2) {
  const na = Math.hypot(a[0], a[1]), nb = Math.hypot(b[0], b[1]);
  if (na < 1e-12 || nb < 1e-12) return 0;
  return Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (na * nb)));
}

// The angle between them in degrees (0..180).
export const angleDeg = (a: Vec2, b: Vec2) => Math.acos(cosine(a, b)) * 180 / Math.PI;

// A point moved onto the ring lo ≤ |v| ≤ hi (the origin, which has no direction, goes to (lo, 0)), each coordinate
// rounded to 0.1 first.
export function clampLength(v: Vec2, lo = LEN_MIN, hi = LEN_MAX): [number, number] {
  let x = Math.round(v[0] * 10) / 10, y = Math.round(v[1] * 10) / 10;
  const n = Math.hypot(x, y);
  if (n < 1e-12) return [lo, 0];
  const k = n < lo ? lo / n : n > hi ? hi / n : 1;
  x *= k; y *= k;
  return [x, y];
}

// The cosine similarities of every pair, as a matrix (one-hot: the identity).
export const cosineMatrix = (vs: readonly Vec2[]) => vs.map(a => vs.map(b => cosine(a, b)));
export const oneHot = (n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

// next-token-temperature: the candidates after 「今日はとても」 ("Today is very", 今天非常) and their logits, in the same order
// in every language.
export const PROMPT: Record<Lang, string> = { ja: '今日はとても', en: 'Today is very ', zh: '今天非常' };
export const TOKENS: Record<Lang, readonly string[]> = {
  ja: ['暑い', '寒い', '眠い', '楽しい', '静か'],
  en: ['hot', 'cold', 'sleepy', 'fun', 'quiet'],
  zh: ['热', '冷', '困', '开心', '安静'],
};
export const LOGITS = [2.0, 1.0, 0.5, 0.0, -1.0] as const;
export const T_MIN = 0.1, T_MAX = 3.0;

// p_i = exp(z_i/T) / Σ exp(z_j/T), with the largest z/T subtracted first so that a small T does not overflow.
export function softmaxT(z: readonly number[], t: number) {
  if (z.length === 0) return [];
  const temp = Math.max(t, 1e-6), s = z.map(x => x / temp), m = Math.max(...s);
  const e = s.map(x => Math.exp(x - m)), sum = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / sum);
}

// The index of the largest probability (greedy; the first on a tie).
export const argmax = (p: readonly number[]) => p.reduce((best, x, i) => (x > p[best] ? i : best), 0);

// The index drawn from p by a uniform u in [0, 1).
export function sampleIndex(p: readonly number[], u: number) {
  let acc = 0;
  for (let i = 0; i < p.length; i++) { acc += p[i]; if (u < acc) return i; }
  return p.length - 1;
}

// A probability as a percentage for a bar: "56.3%", or "< 0.1%" / "> 99.9%" near the ends (never a bare 0 or 100).
export function pct(p: number) {
  if (p > 0 && p < 0.0005) return '< 0.1%';
  if (p < 1 && p > 0.9995) return '> 99.9%';
  return `${(p * 100).toFixed(1)}%`;
}
