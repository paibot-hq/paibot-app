// The judgement behind practice/projects' poc-gate demo (./projects.tsx): a PoC result goes on to development only when both
// its miss rate and its false-alarm rate are at or under the limits set before it started. Apart so that the tests can check
// it (../../projects-demo.test.mjs).
import type { Lang } from '../lang';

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
export type Metric = 'miss' | 'fp';
export type Verdict = { kind: 'go' } | { kind: 'stop'; over: Metric[] } | { kind: 'none' };

export function judge(r: PocResult, criteria: Criteria | null): Verdict {
  if (!criteria) return { kind: 'none' };
  const over: Metric[] = [];
  if (tenths(r.miss) > tenths(criteria.miss)) over.push('miss');
  if (tenths(r.fp) > tenths(criteria.fp)) over.push('fp');
  return over.length ? { kind: 'stop', over } : { kind: 'go' };
}

// The two rates' names, as the verdict names them.
export const METRIC_NAME: Record<Lang, Record<Metric, string>> = {
  ja: { miss: '見逃し率', fp: '過検出率' },
  en: { miss: 'miss rate', fp: 'false-alarm rate' },
  zh: { miss: '漏检率', fp: '误检率' },
};
const VERDICT = {
  ja: { none: '基準がないので判断できません', go: '開発に進む', stop: (names: string[]) => `進まない（${names.join('と')}が上限を超えた）` },
  en: { none: 'No criteria, so no decision can be made', go: 'Go ahead with development', stop: (names: string[]) => `Don't go ahead (the ${names.join(' and ')} went over the limit)` },
  zh: { none: '没有标准，无法判断', go: '进入开发', stop: (names: string[]) => `不进入开发（${names.join('和')}超过了上限）` },
} satisfies Record<Lang, { none: string; go: string; stop: (names: string[]) => string }>;

export const verdictText = (v: Verdict, lang: Lang = 'ja') => {
  const t = VERDICT[lang];
  return v.kind === 'none' ? t.none : v.kind === 'go' ? t.go : t.stop(v.over.map(m => METRIC_NAME[lang][m]));
};
