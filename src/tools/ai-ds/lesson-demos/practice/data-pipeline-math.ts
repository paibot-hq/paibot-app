// The rules behind practice/data-pipeline's demos (./data-pipeline.tsx): pipeline-order judges an order of five steps for
// leakage; feature-timeline says which features exist by the time of the prediction. Apart so that the tests can check them
// (../../data-pipeline-demo.test.mjs).
import type { Lang } from '../lang';

// ---- pipeline-order ----
export type Step = 'split' | 'stats' | 'oversample' | 'train' | 'eval';
const STEP_LABEL_JA: Record<Step, string> = {
  split: '訓練とテストに分ける',
  stats: '標準化の平均と標準偏差を求める',
  oversample: 'オーバーサンプリング（少数クラスを増やす）',
  train: '学習',
  eval: 'テストで評価',
};
export const STEP_LABEL: Record<Lang, Record<Step, string>> = {
  ja: STEP_LABEL_JA,
  en: {
    split: 'Split into training and test',
    stats: 'Compute the mean and standard deviation for standardization',
    oversample: 'Oversample (increase the minority class)',
    train: 'Train',
    eval: 'Evaluate on the test data',
  },
  zh: {
    split: '划分为训练和测试',
    stats: '求标准化用的平均数和标准差',
    oversample: '过采样（增加少数类）',
    train: '训练',
    eval: '用测试数据评估',
  },
};
export const START_ORDER: Step[] = ['stats', 'oversample', 'split', 'train', 'eval'];

export const RULES = [
  'テストデータの情報が平均と標準偏差に入っています。',
  'テストデータに訓練データの複製や合成データが入り、評価が楽観的になります。',
  '学習の前に分け、学習の後に評価します。',
  '前処理は学習の前に行います。学習の後で求めた統計量や増やしたデータは、モデルに使われません。',
] as const;
const RULE_TEXT: Record<Lang, readonly [string, string, string, string]> = {
  ja: RULES,
  en: [
    'Information from the test data is in the mean and standard deviation.',
    'Copies of training data or synthetic data get into the test data, so the evaluation is too optimistic.',
    'Split before training, and evaluate after training.',
    'Preprocessing comes before training. Statistics computed or data added after training are not used by the model.',
  ],
  zh: [
    '平均数和标准差中混入了测试数据的信息。',
    '测试数据中混入了训练数据的复制样本或合成数据，评估会过于乐观。',
    '要在训练之前划分，在训练之后评估。',
    '预处理要在训练之前进行。训练之后求出的统计量或增加的数据，模型用不上。',
  ],
};

// Every rule the order breaks (none: no leakage).
export function checkOrder(order: Step[], lang: Lang = 'ja'): string[] {
  const at = (s: Step) => order.indexOf(s);
  const rules = RULE_TEXT[lang];
  const out: string[] = [];
  if (at('stats') < at('split')) out.push(rules[0]);
  if (at('oversample') < at('split')) out.push(rules[1]);
  if (at('train') < at('split') || at('eval') < at('train')) out.push(rules[2]);
  if (at('stats') > at('train') || at('oversample') > at('train')) out.push(rules[3]);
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
// Each tick is one to three parts stacked over the axis (in its language); its name is the parts joined.
type Text = Record<Lang, string>;
export interface Feature { label: Text; at: number }
export interface Scene { key: string; title: Text; ticks: Record<Lang, string[]>[]; features: Feature[]; predictAt: number }
export const SCENES: Scene[] = [
  {
    key: 'visits',
    title: { ja: '翌日の来店客数を前日15時に予測', en: 'Predict next-day customers at 15:00 the day before', zh: '在前一天 15 点预测第二天的到店客数' },
    ticks: [
      { ja: ['前々日'], en: ['2 days before'], zh: ['前两天'] },
      { ja: ['前日朝'], en: ['Day before,', 'morning'], zh: ['前一天', '早上'] },
      { ja: ['前日', '15時'], en: ['Day before,', '15:00'], zh: ['前一天', '15 点'] },
      { ja: ['翌日', '12時'], en: ['Next day,', '12:00'], zh: ['第二天', '12 点'] },
      { ja: ['翌日の', '閉店後'], en: ['Next day,', 'after closing'], zh: ['第二天', '打烊后'] },
    ],
    features: [
      { label: { ja: '過去4週の同じ曜日の来店数', en: 'Customers on the same weekday, past 4 weeks', zh: '过去 4 周同一星期几的到店数' }, at: 0 },
      { label: { ja: '翌日の天気予報', en: "Next day's weather forecast", zh: '第二天的天气预报' }, at: 1 },
      { label: { ja: '翌日の予約数（前日15時時点の件数）', en: "Next day's reservations (as of 15:00 the day before)", zh: '第二天的预订数（截至前一天 15 点的件数）' }, at: 2 },
      { label: { ja: '翌日正午までの来店客数', en: 'Customers up to noon the next day', zh: '第二天中午 12 点前的到店客数' }, at: 3 },
    ],
    predictAt: 2,
  },
  {
    key: 'churn',
    title: { ja: '会員の今月の退会を月初に予測', en: "Predict at the start of the month who cancels this month", zh: '在月初预测会员本月是否退会' },
    ticks: [
      { ja: ['先月末'], en: ['End of', 'last month'], zh: ['上月末'] },
      { ja: ['月初'], en: ['Start of', 'the month'], zh: ['月初'] },
      { ja: ['退会の', '手続きの時'], en: ['When they', 'cancel'], zh: ['办理退会', '手续时'] },
      { ja: ['月末'], en: ['End of', 'the month'], zh: ['月末'] },
    ],
    features: [
      { label: { ja: '先月のログイン回数', en: 'Logins last month', zh: '上月的登录次数' }, at: 0 },
      { label: { ja: '先月の問い合わせ件数', en: 'Inquiries last month', zh: '上月的咨询次数' }, at: 0 },
      { label: { ja: '契約からの経過月数', en: 'Months since signing up', zh: '签约以来的月数' }, at: 1 },
      { label: { ja: '退会アンケートの回答', en: 'Answers to the exit survey', zh: '退会问卷的回答' }, at: 2 },
      { label: { ja: '退会手続きの日付', en: 'Cancellation date', zh: '退会手续的日期' }, at: 2 },
    ],
    predictAt: 1,
  },
];

// A tick's name: its parts joined (with a space in English, and in Chinese before a number).
export const tickName = (scene: Scene, k: number, lang: Lang = 'ja') => scene.ticks[k][lang].reduce((name, part) =>
  name + (name && (lang === 'en' || (lang === 'zh' && /^\d/.test(part))) ? ' ' : '') + part, '');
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
