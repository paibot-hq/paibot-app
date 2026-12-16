// The rules behind practice/data-pipeline's demos (./data-pipeline.tsx): pipeline-order judges an order of five steps for
// leakage; feature-timeline says which features exist by the time of the prediction. Apart so that the tests can check them
// (../../data-pipeline-demo.test.mjs).

// ---- pipeline-order ----
export type Step = 'split' | 'stats' | 'oversample' | 'train' | 'eval';
export const STEP_LABEL: Record<Step, string> = {
  split: '訓練とテストに分ける',
  stats: '標準化の平均と標準偏差を求める',
  oversample: 'オーバーサンプリング（少数クラスを増やす）',
  train: '学習',
  eval: 'テストで評価',
};
export const START_ORDER: Step[] = ['stats', 'oversample', 'split', 'train', 'eval'];

export const RULES = [
  'テストデータの情報が平均と標準偏差に入っています。',
  'テストデータに訓練データの複製や合成データが入り、評価が楽観的になります。',
  '学習の前に分け、学習の後に評価します。',
  '前処理は学習の前に行います。学習の後で求めた統計量や増やしたデータは、モデルに使われません。',
] as const;

// Every rule the order breaks (none: no leakage).
export function checkOrder(order: Step[]): string[] {
  const at = (s: Step) => order.indexOf(s);
  const out: string[] = [];
  if (at('stats') < at('split')) out.push(RULES[0]);
  if (at('oversample') < at('split')) out.push(RULES[1]);
  if (at('train') < at('split') || at('eval') < at('train')) out.push(RULES[2]);
  if (at('stats') > at('train') || at('oversample') > at('train')) out.push(RULES[3]);
  return out;
}

// The order with step i moved one place (−1 up, +1 down); unchanged at either end.
export function move(order: Step[], i: number, by: -1 | 1): Step[] {
  const j = i + by;
  if (i < 0 || i >= order.length || j < 0 || j >= order.length) return order;
  const next = [...order];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export const STANDARDIZE = { x: 65, mean: 50, sd: 10 };
export const zScore = (x: number, mean: number, sd: number) => (sd === 0 ? 0 : (x - mean) / sd);

// ---- feature-timeline ----
export interface Feature { label: string; at: number }
export interface Scene { key: string; title: string; ticks: string[][]; features: Feature[]; predictAt: number }
export const SCENES: Scene[] = [
  {
    key: 'visits', title: '翌日の来店客数を前日15時に予測',
    ticks: [['前々日'], ['前日朝'], ['前日', '15時'], ['翌日', '12時'], ['翌日の', '閉店後']],
    features: [
      { label: '過去4週の同じ曜日の来店数', at: 0 },
      { label: '翌日の天気予報', at: 1 },
      { label: '翌日の予約数（前日15時時点の件数）', at: 2 },
      { label: '翌日正午までの来店客数', at: 3 },
    ],
    predictAt: 2,
  },
  {
    key: 'churn', title: '会員の今月の退会を月初に予測',
    ticks: [['先月末'], ['月初'], ['退会の', '手続きの時'], ['月末']],
    features: [
      { label: '先月のログイン回数', at: 0 },
      { label: '先月の問い合わせ件数', at: 0 },
      { label: '契約からの経過月数', at: 1 },
      { label: '退会アンケートの回答', at: 2 },
      { label: '退会手続きの日付', at: 2 },
    ],
    predictAt: 1,
  },
];

export const tickName = (scene: Scene, k: number) => scene.ticks[k].join('');
export const clampTick = (scene: Scene, k: number) => Math.min(scene.ticks.length - 1, Math.max(0, Math.round(k)));

// With the line at tick `line`: a feature known at or before it is usable; after it, leakage.
export function classify(scene: Scene, line: number) {
  const l = clampTick(scene, line);
  const features = scene.features.map(x => ({ ...x, usable: x.at <= l }));
  return {
    features,
    leaks: features.filter(x => !x.usable).length,
    usable: features.filter(x => x.usable).length,
    late: l > scene.predictAt, // the prediction would come too late to be of use
  };
}
