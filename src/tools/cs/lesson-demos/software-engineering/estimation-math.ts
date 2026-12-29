// The logic of the estimation demos (./estimation.tsx).

// people: 24 person-months of work. Each person loses a twentieth of their time for each colleague (telling each other what they do).
export const WORK = 24;
export const LOSS = 0.05;
export const MOST = 16;
export const pairs = (n: number) => n * (n - 1) / 2;
export const plain = (n: number) => WORK / n;
export const real = (n: number) => WORK / (n * (1 - LOSS * (n - 1)));

// points: the functions of a household account app, counted by the five kinds of the function point method, each at its middle weight.
export const KINDS = [
  { name: '外部入力', short: '入力', weight: 4 }, { name: '外部出力', short: '出力', weight: 5 }, { name: '外部照会', short: '照会', weight: 4 },
  { name: '内部論理ファイル', short: '自分のデータ', weight: 10 }, { name: '外部インタフェースファイル', short: 'よそのデータ', weight: 7 },
] as const;
export interface Feature { name: string; counts: readonly [number, number, number, number, number] }
export const FEATURES: readonly Feature[] = [
  { name: '支出を記録する', counts: [1, 0, 0, 1, 0] }, { name: '月の合計を出す', counts: [0, 1, 0, 0, 0] }, { name: '支出を検索する', counts: [0, 0, 1, 0, 0] },
  { name: '分類を編集する', counts: [1, 0, 0, 1, 0] }, { name: '銀行の明細を取り込む', counts: [1, 0, 0, 0, 1] },
];
export const PER_MONTH = 10;
export const count = (chosen: readonly number[]) => KINDS.map((_, kind) => chosen.reduce((sum, k) => sum + FEATURES[k].counts[kind], 0));
export const total = (counts: readonly number[]) => counts.reduce((sum, n, kind) => sum + n * KINDS[kind].weight, 0);
export const factor = (influence: number) => 0.65 + 0.01 * influence;
