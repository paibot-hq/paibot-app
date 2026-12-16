// The numbers behind eval/roc-auc's roc-builder demo (./roc-auc.tsx), apart so that the tests can check them
// (../../roc-auc-demo.test.mjs). Scores are kept in hundredths (integers 0-100) so that equal scores are exactly equal.

export interface Scored { pos: boolean; s: number } // s: the score × 100

// The example (例題3): positives 0.95, 0.60, 0.45 and negatives 0.70, 0.40, 0.30, 0.10; AUC = 10/12.
export const EXAMPLE: Scored[] = [
  { pos: true, s: 95 }, { pos: true, s: 60 }, { pos: true, s: 45 },
  { pos: false, s: 70 }, { pos: false, s: 40 }, { pos: false, s: 30 }, { pos: false, s: 10 },
];

export const counts = (items: readonly Scored[]) => {
  const p = items.filter(x => x.pos).length;
  return { p, n: items.length - p };
};

// The ROC curve: from (0, 0), the scores from high to low; a positive goes up 1/P, a negative right 1/N, and a score shared
// by positives and negatives is one diagonal step. Each point is (FPR, TPR).
export function rocPoints(items: readonly Scored[]) {
  const { p, n } = counts(items);
  const levels = [...new Set(items.map(x => x.s))].sort((a, b) => b - a);
  const points = [{ fpr: 0, tpr: 0 }];
  let tp = 0, fp = 0;
  for (const level of levels) {
    for (const x of items) if (x.s === level) { if (x.pos) tp++; else fp++; }
    points.push({ fpr: n ? fp / n : 0, tpr: p ? tp / p : 0 });
  }
  return points;
}

// The point for a threshold t (hundredths): at or above t is judged positive.
export function rocAt(items: readonly Scored[], t: number) {
  const { p, n } = counts(items);
  let tp = 0, fp = 0;
  for (const x of items) if (x.s >= t) { if (x.pos) tp++; else fp++; }
  return { tp, fp, fn: p - tp, tn: n - fp, tpr: p ? tp / p : 0, fpr: n ? fp / n : 0 };
}

// AUC as counted pairs: (pairs with the positive above + tied pairs × 0.5) / all pairs.
export function aucPairs(items: readonly Scored[]) {
  let above = 0, ties = 0;
  const pos = items.filter(x => x.pos), neg = items.filter(x => !x.pos);
  for (const a of pos) for (const b of neg) { if (a.s > b.s) above++; else if (a.s === b.s) ties++; }
  const total = pos.length * neg.length;
  return { above, ties, total, auc: total ? (above + ties / 2) / total : 0.5 };
}

// The area under the polyline (trapezoids): the same number as aucPairs, a check of the drawing.
export function areaUnder(points: readonly { fpr: number; tpr: number }[]) {
  let a = 0;
  for (let i = 1; i < points.length; i++) a += (points[i].fpr - points[i - 1].fpr) * (points[i].tpr + points[i - 1].tpr) / 2;
  return a;
}

// The presets, made from the example's counts (3 positives, 4 negatives).
export const PRESET_ITEMS: Record<'separate' | 'tied' | 'reverse' | 'example', Scored[]> = {
  separate: [{ pos: true, s: 95 }, { pos: true, s: 85 }, { pos: true, s: 75 },
    { pos: false, s: 40 }, { pos: false, s: 30 }, { pos: false, s: 20 }, { pos: false, s: 10 }],
  tied: EXAMPLE.map(x => ({ pos: x.pos, s: 50 })),
  reverse: [{ pos: true, s: 30 }, { pos: true, s: 20 }, { pos: true, s: 10 },
    { pos: false, s: 95 }, { pos: false, s: 85 }, { pos: false, s: 75 }, { pos: false, s: 60 }],
  example: EXAMPLE,
};
