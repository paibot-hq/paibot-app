// The numbers behind practice/operations' drift-monitor demo (./operations.tsx). The input x is N(mu, 1) now (N(0, 1) when
// the model was trained); the answer is 1 when c < x < 3 (c = 0 at training); the model says 1 when x > 0. Apart so that the
// tests can check them (../../operations-demo.test.mjs).
import type { Lang } from '../lang';

export const MU_RANGE = { min: -2, max: 2, step: 0.1, start: 0 };
export const C_RANGE = { min: -1.5, max: 1.5, step: 0.1, start: 0 };
export const UPPER = 3; // the answer is 0 again from x = 3
export const ACC_ALARM = 95; // %

// erf(z): its Taylor series up to |z| = 3, beyond that 1 − erfc(z) from erfc's continued fraction (both to about 1e-12,
// enough for the shown accuracy to round as an exact computation does).
export function erf(z: number): number {
  if (Number.isNaN(z)) return NaN;
  const a = Math.abs(z);
  if (a <= 3) {
    let term = a, sum = a;
    for (let n = 1; n < 200 && Math.abs(term) > 1e-17 * Math.abs(sum); n++) {
      term *= -a * a / n;
      sum += term / (2 * n + 1);
    }
    return Math.sign(z) * Math.min(1, 2 / Math.sqrt(Math.PI) * sum);
  }
  let frac = a;
  for (let k = 80; k >= 1; k--) frac = a + (k / 2) / frac;
  const erfc = Math.exp(-a * a) / (Math.sqrt(Math.PI) * frac);
  return Math.sign(z) * (1 - erfc);
}
// The standard normal CDF.
export const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
export const density = (x: number, mu: number) => Math.exp(-((x - mu) ** 2) / 2) / Math.sqrt(2 * Math.PI);

// The model's accuracy now: wrong between 0 and c (on either side) and from 3 up.
export const accuracy = (mu: number, c: number) => 1 - Math.abs(Phi(c - mu) - Phi(-mu)) - (1 - Phi(UPPER - mu));
// As shown: % with one decimal (99.9, 84.1, 71.1, 82.7, 100.0).
export const accuracyPct = (mu: number, c: number) => Math.round(accuracy(mu, c) * 1000) / 10;
export const accuracyAlarm = (mu: number, c: number) => accuracyPct(mu, c) < ACC_ALARM;
// The input alarm at |mu| >= 0.5, compared in whole tenths.
export const inputAlarm = (mu: number) => Math.abs(Math.round(mu * 10)) >= 5;
export const shiftedDown = (mu: number) => Math.round(mu * 10) <= -5;
// The input's shift as told: none (mu = 0), small (0 < |mu| < 0.5, no alarm yet) or the alarm.
export const inputShift = (mu: number): 'none' | 'small' | 'alarm' =>
  inputAlarm(mu) ? 'alarm' : Math.round(mu * 10) === 0 ? 'none' : 'small';
// "The accuracy need not fall": only for an input shifted down whose accuracy is still at least the training one (99.9%), so
// never beside a large fall such as mu = −1, c = −1 (65.9%).
export const noDropNote = (mu: number, c: number) => shiftedDown(mu) && accuracyPct(mu, c) >= accuracyPct(0, 0);

export const PRESETS: { label: Record<Lang, string>; mu: number; c: number }[] = [
  { label: { ja: '学習時のまま', en: 'As at training', zh: '与训练时相同' }, mu: 0, c: 0 },
  { label: { ja: 'データドリフト', en: 'Data drift', zh: '数据漂移' }, mu: 2, c: 0 },
  { label: { ja: 'コンセプトドリフト', en: 'Concept drift', zh: '概念漂移' }, mu: 0, c: 0.8 },
  { label: { ja: '両方', en: 'Both', zh: '两者' }, mu: 1, c: 0.5 },
];
