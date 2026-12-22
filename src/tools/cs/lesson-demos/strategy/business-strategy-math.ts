// strategy/business-strategy's demos (./business-strategy.tsx): a bakery's four businesses over five years, by the ones the money
// goes to, and three proposals scored by weights.

export interface Business { id: string; name: string; short: string; growth: number; share: number; sales: number }
// growth: the market's yearly growth in %. share: relative market share (own share over the largest competitor's). sales: 万円.
export const BUSINESSES: readonly Business[] = [
  { id: 'bread', name: '食パン', short: '食パン', growth: 2, share: 2, sales: 1000 },
  { id: 'cafe', name: 'カフェ', short: 'カフェ', growth: 16, share: 1.4, sales: 500 },
  { id: 'online', name: '冷凍パンの通販', short: '通販', growth: 20, share: 0.4, sales: 200 },
  { id: 'cake', name: '贈答用ケーキ', short: 'ケーキ', growth: 1, share: 0.3, sales: 300 },
];
export const YEARS = 5, FAST = 10, INVEST = 60, MOST = 2;

export type Quadrant = '花形' | '金のなる木' | '問題児' | '負け犬';
export const quadrant = (b: Business): Quadrant => b.growth >= FAST ? (b.share >= 1 ? '花形' : '問題児') : b.share >= 1 ? '金のなる木' : '負け犬';

// The story's rules. A larger share earns more of each sale; a growing market takes money to keep up with.
export const cashOf = (b: Business, invested: boolean) =>
  Math.round(b.sales * (0.05 + 0.15 * Math.min(b.share, 2)) - b.sales * b.growth / 100 * 1.2 - (invested ? INVEST : 0));
// Money buys share quickly while the market grows, hardly once it does not; a growing market left alone goes to the competitors.
// Every fast market slows down year by year.
export function nextYear(b: Business, invested: boolean): Business {
  const fast = b.growth >= FAST, factor = invested ? (fast ? 1.6 : 1.05) : fast ? 0.88 : 1;
  const share = Math.min(4, b.share * factor);
  return { ...b, share, sales: b.sales * (1 + b.growth / 100) * (share / b.share) ** 0.7, growth: b.growth > 4 ? b.growth - 3 : b.growth };
}
export interface Year { businesses: readonly Business[]; cash: readonly number[]; total: number }
export function run(targets: readonly string[]): Year[] {
  const years: Year[] = [];
  let now: readonly Business[] = BUSINESSES;
  for (let y = 0; y <= YEARS; y++) {
    const cash = now.map(b => cashOf(b, targets.includes(b.id) && y < YEARS));
    years.push({ businesses: now, cash, total: cash.reduce((a, c) => a + c, 0) });
    now = now.map(b => nextYear(b, targets.includes(b.id)));
  }
  return years;
}

export const CRITERIA = ['価格', '機能', '実績', '支援'] as const;
export interface Proposal { name: string; scores: readonly number[]; must: boolean }
export const PROPOSALS: readonly Proposal[] = [
  { name: 'A社', scores: [5, 3, 2, 2], must: false },
  { name: 'B社', scores: [2, 5, 4, 3], must: true },
  { name: 'C社', scores: [3, 3, 4, 5], must: true },
];
export const WEIGHTS: readonly { label: string; weights: readonly number[] }[] = [
  { label: 'どれも同じ', weights: [1, 1, 1, 1] }, { label: '安さ重視', weights: [3, 1, 1, 1] }, { label: '機能重視', weights: [1, 3, 1, 1] },
];
export const MAX_WEIGHT = 5;
export const weighted = (scores: readonly number[], weights: readonly number[]) => scores.reduce((sum, s, i) => sum + s * weights[i], 0);
// The best of those still in; several when they tie.
export function winners(weights: readonly number[], screen: boolean): string[] {
  const left = PROPOSALS.filter(p => !screen || p.must), best = Math.max(...left.map(p => weighted(p.scores, weights)));
  return left.filter(p => weighted(p.scores, weights) === best).map(p => p.name);
}
