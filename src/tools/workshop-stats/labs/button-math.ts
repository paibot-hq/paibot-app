import { binomial, normalBelow, type Random } from './random.ts';

// 課題5「新しいボタンで本当に売れた？」's data and sums. The shop is made up: 1,000 visitors saw each button, 100 bought with the
// old one and 125 with the new one.

export interface Trial { na: number; a: number; nb: number; b: number }
export const SHOP: Trial = { na: 1000, a: 100, nb: 1000, b: 125 };
export const difference = ({ na, a, nb, b }: Trial) => b / nb - a / na;

// ln n!, kept as it grows.
const logs = [0];
function logFactorial(n: number) {
  for (let i = logs.length; i <= n; i++) logs.push(logs[i - 1] + Math.log(i));
  return logs[n];
}
const logChoose = (n: number, k: number) => logFactorial(n) - logFactorial(k) - logFactorial(n - k);

// The p-value of the shuffle, worked out instead of simulated: the buyers fall on the two buttons by chance alone (the
// hypergeometric distribution), and it is the share of all ways whose difference is at least as large as the one seen, in
// either direction.
export function pValue(trial: Trial) {
  const { na, a, nb, b } = trial, buyers = a + b, seen = Math.abs(difference(trial));
  let p = 0;
  const all = logChoose(na + nb, buyers);
  for (let k = Math.max(0, buyers - nb); k <= Math.min(na, buyers); k++) {
    if (Math.abs((buyers - k) / nb - k / na) >= seen - 1e-12) p += Math.exp(logChoose(na, k) + logChoose(nb, buyers - k) - all);
  }
  return Math.min(1, p);
}

// One shuffle: the same buyers dealt to two groups at random. Returns how many more fell on the second.
export function shuffle(random: Random, { na, a, nb, b }: Trial = SHOP) {
  let left = a + b, first = 0;
  for (let i = 0, people = na + nb; i < na; i++, people--) if (random() * people < left) { left--; first++; }
  return left - first;
}

// The difference and its 95% interval, two standard errors either side as in 課題4.
export function effect(trial: Trial) {
  const pa = trial.a / trial.na, pb = trial.b / trial.nb, d = pb - pa;
  const e = 2 * Math.sqrt(pa * (1 - pa) / trial.na + pb * (1 - pb) / trial.nb);
  return { d, from: d - e, to: d + e };
}

// Whether a difference passes the usual line (5%), by the normal approximation: what the experiments run by the hundred use.
export function significant({ na, a, nb, b }: Trial, line = 1.96) {
  const p = (a + b) / (na + nb), se = Math.sqrt(p * (1 - p) * (1 / na + 1 / nb));
  return se > 0 && Math.abs(b / nb - a / na) > line * se;
}
export const experiment = (random: Random, n: number, pa: number, pb: number): Trial => ({ na: n, a: binomial(random, n, pa), nb: n, b: binomial(random, n, pb) });

// The chance that an experiment with n people a side notices a true difference (its power), by the same approximation.
export function power(n: number, pa: number, pb: number) {
  const mid = (pa + pb) / 2, none = Math.sqrt(2 * mid * (1 - mid) / n), se = Math.sqrt((pa * (1 - pa) + pb * (1 - pb)) / n), d = Math.abs(pb - pa);
  return 1 - normalBelow((1.96 * none - d) / se) + normalBelow((-1.96 * none - d) / se);
}

// Two identical buttons watched every day for `days` days: the z of the difference so far, day by day (lesson 5).
export function watch(random: Random, days = 14, daily = 100, p = 0.1) {
  let a = 0, b = 0;
  return Array.from({ length: days }, (_, i) => {
    a += binomial(random, daily, p); b += binomial(random, daily, p);
    const n = daily * (i + 1), mid = (a + b) / (2 * n), se = Math.sqrt(2 * mid * (1 - mid) / n);
    return se > 0 ? (b - a) / n / se : 0;
  });
}
