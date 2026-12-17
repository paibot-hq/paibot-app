// The judgement behind practice/projects' poc-gate demo (./projects.tsx): a PoC result goes on to development only when both
// its miss rate and its false-alarm rate are at or under the limits set before it started. Apart so that the tests can check
// it (../../projects-demo.test.mjs).

export const CURRENT_MISS = 1.0; // the inspectors' miss rate today (%)
export const MISS_RANGE = { min: 0.5, max: 3.0, step: 0.1, start: 1.0 };
export const FP_RANGE = { min: 1.0, max: 10.0, step: 0.5, start: 5.0 };

export interface PocResult { id: 'A' | 'B' | 'C'; miss: number; fp: number }
export const RESULTS: PocResult[] = [
  { id: 'A', miss: 0.8, fp: 4.0 },
  { id: 'B', miss: 1.5, fp: 2.0 },
  { id: 'C', miss: 0.5, fp: 9.0 },
];

// Percentages compared in whole tenths, so that 1.0 and 0.1 × 10 are the same.
export const tenths = (x: number) => Math.round(x * 10);

export interface Criteria { miss: number; fp: number }
export type Verdict = { kind: 'go' } | { kind: 'stop'; over: ('見逃し率' | '過検出率')[] } | { kind: 'none' };

export function judge(r: PocResult, criteria: Criteria | null): Verdict {
  if (!criteria) return { kind: 'none' };
  const over: ('見逃し率' | '過検出率')[] = [];
  if (tenths(r.miss) > tenths(criteria.miss)) over.push('見逃し率');
  if (tenths(r.fp) > tenths(criteria.fp)) over.push('過検出率');
  return over.length ? { kind: 'stop', over } : { kind: 'go' };
}

export const verdictText = (v: Verdict) => v.kind === 'none' ? '基準がないので判断できません'
  : v.kind === 'go' ? '開発に進む' : `進まない（${v.over.join('と')}が上限を超えた）`;
