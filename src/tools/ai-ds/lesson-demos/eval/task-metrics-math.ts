// The numbers behind eval/task-metrics's ap-ranking demo (./task-metrics.tsx), apart so that the tests can check them
// (../../task-metrics-demo.test.mjs). Detections in order of confidence, each TP or FP; nGt objects to find.

export const MAX_DETECTIONS = 10, N_GT_MIN = 1, N_GT_MAX = 10;

export interface RankRow { rank: number; tp: boolean; tpSoFar: number; precision: number; recall: number }

export function rankRows(flags: readonly boolean[], nGt: number): RankRow[] {
  let tp = 0;
  return flags.map((isTp, i) => {
    if (isTp) tp++;
    return { rank: i + 1, tp: isTp, tpSoFar: tp, precision: tp / (i + 1), recall: nGt > 0 ? tp / nGt : 0 };
  });
}

// Non-interpolated AP: the precisions at the TP ranks, summed, over the number of objects (0 with no TP).
export function averagePrecision(flags: readonly boolean[], nGt: number) {
  const rows = rankRows(flags, nGt);
  const sum = rows.filter(r => r.tp).reduce((s, r) => s + r.precision, 0);
  return { rows, sum, ap: nGt > 0 ? sum / nGt : 0 };
}

export const tpCount = (flags: readonly boolean[]) => flags.filter(Boolean).length;
