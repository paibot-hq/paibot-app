// 統計検定 (Japan Statistical Society Certificate) levels 4 and 3, easiest first, as learning items. Unlike the Suken levels
// (math-kentei.ts), these are not school years: a level's range is a list of statistics topics (the official 出題範囲表,
// https://www.toukei-kentei.jp/grade/grade4/ and /grade3/), so each level lists its topics, by the table's 大項目, with the items that
// teach them, and the topics no item covers yet (`missing`). Level 4 is "what is learned up to junior high school"; level 3 is mostly
// 数学I's データの分析, with probability distributions and the first steps of estimation and testing (数学B), and includes level 4.
// Level 2 (university years 1-2) is not offered: most of its range (t, chi-squared and F distributions, two-sample tests, regression
// analysis, ANOVA) has no items yet. The 統計検定 chapter of docs/plans/math-kentei.md is generated from this (scripts/math-toukei-doc.mjs).
// A guide only; shown in Japanese only, since the exam is Japan's.
export interface ToukeiTopic { name: string; items: readonly string[] }
export interface ToukeiLevel { id: string; below: readonly string[]; syllabus: string; topics: readonly ToukeiTopic[]; missing: readonly string[]; items: readonly string[] }

const level = (entry: Omit<ToukeiLevel, 'items'>): ToukeiLevel => ({ ...entry, items: entry.topics.flatMap(topic => topic.items) });

export const TOUKEI_LEVELS: readonly ToukeiLevel[] = [
  level({ id: '4', below: [], syllabus: 'https://www.toukei-kentei.jp/hubfs/files/grade_range/grade4_hani_20181214.pdf', topics: [
    { name: 'データの収集: 標本調査', items: ['sampling/population-sample', 'sampling/estimate'] },
    { name: '統計グラフ: 基本的なグラフの見方・読み方', items: ['graphs/tables', 'graphs/bar-graph', 'graphs/line-graph', 'graphs/pie-band'] },
    { name: 'データの集計: 度数分布表、ヒストグラム', items: ['frequency/frequency', 'graphs/histogram'] },
    { name: 'データの要約: 代表値、散らばりの尺度、箱ひげ図', items: ['data/average', 'data/median-range', 'quartiles/quartiles', 'quartiles/boxplot'] },
    { name: 'クロス集計表（2次元の度数分布表）', items: ['graphs/two-way-table'] },
    { name: '確率の基礎: 確率、樹形図', items: ['probability/relative-frequency', 'probability/basic', 'counting/arrangements', 'counting/combinations'] },
  ], missing: ['統計的問題解決の方法（PPDACサイクル）', 'データの種類（量的データ・質的データ）', '時間的・空間的データ（増減率・指数・移動平均）'] }),
  level({ id: '3', below: ['4'], syllabus: 'https://www.toukei-kentei.jp/hubfs/files/grade_range/grade3_hani_20181214.pdf', topics: [
    { name: 'データの散らばり: 分散・標準偏差、偏差値、変動係数', items: ['statistics/variance', 'statistics/standard-score'] },
    { name: '相関と回帰: 共分散・相関係数、相関と因果、回帰直線', items: ['statistics/correlation', 'statistics/causation', 'statistics/regression'] },
    { name: '確率: 独立な試行、条件付き確率', items: ['combinatorics/probability', 'combinatorics/independent', 'combinatorics/conditional'] },
    { name: '確率分布: 確率変数、二項分布、正規分布、二項分布の正規近似', items: ['distributions/random-variables', 'distributions/binomial', 'distributions/normal', 'distributions/normal-approx'] },
    { name: '統計的な推測: 標本分布、区間推定、仮説検定', items: ['inference/sample-mean', 'inference/estimation', 'inference/testing', 'statistics/hypothesis'] },
  ], missing: ['データの種類（名義・順序・間隔・比例尺度）', '実験（実験研究と観察研究、処理群と対照群）', '時系列データ（指数・移動平均）', '2変数のグラフ（モザイク図など）'] }),
];

export const TOUKEI_LOCALES = ['ja'] as const;

export const TOUKEI_OFFICIAL_URL = 'https://www.toukei-kentei.jp/grade/guideline';

// Every item of a level, its own and those of the levels it includes.
export function toukeiItems(id: string): readonly string[] {
  const found = TOUKEI_LEVELS.find(entry => entry.id === id);
  return found ? [...found.items, ...found.below.flatMap(toukeiItems)] : [];
}
