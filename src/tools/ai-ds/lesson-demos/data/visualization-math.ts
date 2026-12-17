// The numbers behind data/visualization's demos (./visualization.tsx), apart so that the tests can check them
// (../../visualization-demo.test.mjs).

// axis-start: two bars drawn from a baseline. Ratios are always the larger over the smaller.
export interface AxisRatios { visible: number; actual: number; exaggeration: number; equal: boolean }
export function axisRatios(a: number, b: number, start: number): AxisRatios {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === lo || lo <= 0) return { visible: 1, actual: 1, exaggeration: 1, equal: hi === lo };
  const base = Math.min(Math.max(0, start), lo - 1);
  const visible = (hi - base) / (lo - base), actual = hi / lo;
  return { visible, actual, exaggeration: visible / actual, equal: false };
}
// The highest baseline allowed: one below the smaller value.
export const maxStart = (a: number, b: number) => Math.max(0, Math.min(a, b) - 1);
export const AXIS_PRESETS: readonly [number, number][] = [[52, 48], [80, 76], [100, 95]];

// chart-picker: six scenes of a retail chain, each with its own made-up data, and six charts.
export type ChartKind = 'bar' | 'line' | 'pie' | 'hist' | 'scatter' | 'box';
export const CHART_KINDS: readonly ChartKind[] = ['bar', 'line', 'pie', 'hist', 'scatter', 'box'];
export const CHART_LABEL: Record<ChartKind, string> = {
  bar: '棒グラフ', line: '折れ線グラフ', pie: '円グラフ・帯グラフ', hist: 'ヒストグラム', scatter: '散布図', box: '箱ひげ図',
};

// What a small chart draws.
export type ChartData =
  | { type: 'bar'; labels: string[]; values: number[]; unit: string; second?: { values: number[]; name: string; first: string } }
  | { type: 'line'; xs: number[]; values: number[]; unit: string; xName: string }
  | { type: 'pie'; labels: string[]; values: number[] }
  | { type: 'hist'; values: number[]; start: number; width: number; bins: number; unit: string }
  | { type: 'scatter'; xs: number[]; ys: number[]; xName: string; yName: string }
  | { type: 'box'; groups: { label: string; values: number[] }[]; unit: string };

const STORES = 'ABCDEFGHIJ'.split('').map(c => `店舗${c}`);
export const SALES = [820, 640, 1150, 930, 560, 1010, 720, 880, 690, 1240]; // 万円, this month
// Fixed numbers (not drawn at load), so that the server and every browser draw the same charts.
export const VISITORS = [8610, 8490, 8790, 9470, 10360, 11250, 11930, 12230, 12110, 11610, 10900, 10190, 9690, 9570, 9870, 10550, 11440,
  12330, 13010, 13310, 13190, 12690, 11980, 11270, 10770, 10650, 10950, 11630, 12520, 13410, 14090, 14390, 14270, 13770, 13060, 12350];
export const SHARE_LABELS = ['食品', '日用品', '衣料', '家電', 'その他'];
export const SHARES = [42, 23, 15, 12, 8]; // %
// How many members are 18, 19, ..., 79 (1000 in all, two peaks: the mid-20s and the mid-50s).
const AGE_COUNTS = [27, 19, 12, 25, 34, 38, 47, 50, 35, 51, 45, 47, 36, 22, 18, 24, 7, 6, 7, 2, 1, 0, 4, 3, 4, 7, 9, 4, 10, 9, 12, 12, 22, 28,
  17, 21, 18, 25, 35, 19, 20, 18, 14, 19, 20, 17, 13, 15, 14, 10, 12, 3, 2, 2, 5, 0, 1, 1, 1, 0, 0, 1];
export const AGES = AGE_COUNTS.flatMap((n, i) => new Array<number>(n).fill(18 + i));
export const AD = [50, 80, 120, 60, 150, 100, 90, 40, 130, 70]; // 万円
export const AD_SALES = [640, 760, 1010, 660, 1180, 900, 790, 560, 1100, 720]; // 万円
export const DEPTS = ['営業', '開発', '総務', '製造', '企画'];
// Hours of overtime this month, 20 employees in each of the five departments.
export const OVERTIME = [
  [39, 22, 16, 22, 21, 28, 18, 15, 13, 31, 29, 29, 19, 22, 34, 17, 27, 27, 26, 15],
  [42, 32, 19, 40, 27, 22, 42, 28, 19, 43, 37, 35, 37, 12, 36, 31, 39, 28, 36, 25],
  [7, 13, 12, 7, 7, 11, 22, 11, 14, 7, 13, 16, 11, 12, 18, 6, 4, 13, 10, 14],
  [18, 16, 11, 20, 9, 12, 18, 12, 27, 27, 26, 19, 10, 17, 13, 17, 15, 15, 17, 19],
  [26, 29, 18, 41, 13, 33, 42, 14, 9, 40, 39, 19, 21, 22, 32, 18, 33, 21, 15, 35],
];

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export interface Scene {
  text: string; answer: ChartKind; why: string;
  // For each chart: what it draws (null: it cannot) and why it is the wrong one (unused for the answer).
  charts: Record<ChartKind, { data: ChartData | null; why: string }>;
}

const salesBar: ChartData = { type: 'bar', labels: STORES, values: SALES, unit: '万円' };
const months = VISITORS.map((_, m) => m + 1);
export const SCENES: readonly Scene[] = [
  {
    text: '10店舗の今月の売上を比べる', answer: 'bar', why: 'カテゴリ（店舗）ごとの量を棒の長さで比べるので、棒グラフが合う。',
    charts: {
      bar: { data: salesBar, why: '' },
      line: { data: { type: 'line', xs: SALES.map((_, i) => i + 1), values: SALES, unit: '万円', xName: '店舗 A〜J' }, why: '店舗には順序がないのに、線でつなぐと連続した増減があるように見える。' },
      pie: { data: null, why: '見せたいのは店舗どうしの大小で、全体に対する内訳ではない。項目が10あると扇の大きさも比べにくい。' },
      hist: { data: { type: 'hist', values: SALES, start: 500, width: 200, bins: 4, unit: '万円' }, why: '店舗名が消え、どの店の売上が多いかが分からない。' },
      scatter: { data: null, why: '散布図は2つの量が要る。店舗名は量ではない。' },
      box: { data: { type: 'box', groups: [{ label: '10店舗', values: SALES }], unit: '万円' }, why: '10個の値が四分位数に要約され、店舗ごとの値が見えない。' },
    },
  },
  {
    text: '過去3年の月別来店者数の推移を見る', answer: 'line', why: '時間の順に並んだ値の増減は、点を線でつなぐ折れ線グラフで見る。',
    charts: {
      bar: { data: { type: 'bar', labels: months.map(String), values: VISITORS, unit: '人' }, why: '36本の棒が並び、季節の波や全体の傾向が追いにくい。' },
      line: { data: { type: 'line', xs: months, values: VISITORS, unit: '人', xName: '月（1〜36）' }, why: '' },
      pie: { data: { type: 'pie', labels: ['1年目', '2年目', '3年目'], values: [0, 1, 2].map(y => sum(VISITORS.slice(12 * y, 12 * y + 12))) }, why: '円グラフは内訳を表すもの。年ごとの合計の割合になり、月ごとの推移が消える。' },
      hist: { data: { type: 'hist', values: VISITORS, start: 8000, width: 1000, bins: 7, unit: '人' }, why: '月の順番が消え、来店者数の値の散らばりしか分からない。' },
      scatter: { data: { type: 'scatter', xs: months, ys: VISITORS, xName: '月', yName: '来店者数' }, why: '点だけでは前後のつながりが追いにくい。時間の推移は線でつなぐ。' },
      box: { data: { type: 'box', groups: [{ label: '36か月', values: VISITORS }], unit: '人' }, why: '月の順番が消え、増減の流れが読めない。' },
    },
  },
  {
    text: '今年の売上の、商品分類別の内訳を示す', answer: 'pie', why: '全体を 100% として各分類の割合を見るので、円グラフ・帯グラフが合う。',
    charts: {
      bar: { data: { type: 'bar', labels: SHARE_LABELS, values: SHARES, unit: '%' }, why: '分類どうしの大小は比べられるが、全体に占める割合が一目では分かりにくい。' },
      line: { data: { type: 'line', xs: SHARES.map((_, i) => i + 1), values: SHARES, unit: '%', xName: '商品分類' }, why: '分類には順序がないので、線でつなぐと意味のない傾きが見える。' },
      pie: { data: { type: 'pie', labels: SHARE_LABELS, values: SHARES }, why: '' },
      hist: { data: null, why: 'ヒストグラムは1つの量の多くの値の分布を描く。5つの構成比からは描けない。' },
      scatter: { data: null, why: '散布図は2つの量が要る。構成比の1つだけでは描けない。' },
      box: { data: null, why: '箱ひげ図は多くの値の分布を要約する。5つの構成比からは描けない。' },
    },
  },
  {
    text: '会員1000人の年齢の分布を見る', answer: 'hist', why: '1つの量の範囲を区間に分けて度数を数えるので、山の数や偏りが分かる。',
    charts: {
      bar: { data: null, why: '棒グラフはカテゴリごとの量を比べる。1000人を1本ずつの棒にしても分布は読めない。' },
      line: { data: null, why: '年齢の値には時間のような順序のある変化がなく、1000人の値を線ではつなげない。' },
      pie: { data: null, why: '1000人の年齢そのものは、全体に対する内訳ではない。' },
      hist: { data: { type: 'hist', values: AGES, start: 15, width: 5, bins: 13, unit: '歳' }, why: '' },
      scatter: { data: null, why: '散布図は2つの量が要る。年齢の1つだけでは描けない。' },
      box: { data: { type: 'box', groups: [{ label: '1000人', values: AGES }], unit: '歳' }, why: '四分位数に要約されるので、山が2つあることが隠れる。' },
    },
  },
  {
    text: '各店舗の広告費と売上の関係を見る', answer: 'scatter', why: '2つの量を横軸と縦軸にとった点で、関係の向きと強さが見える。',
    charts: {
      bar: { data: { type: 'bar', labels: STORES, values: AD, unit: '万円', second: { values: AD_SALES, name: '売上', first: '広告費' } }, why: '店舗ごとに2本の棒を並べても、広告費が多いほど売上が多いかは読み取りにくい。' },
      line: {
        data: (() => { const order = AD.map((_, i) => i).sort((i, j) => AD[i] - AD[j]); return { type: 'line', xs: order.map(i => AD[i]), values: order.map(i => AD_SALES[i]), unit: '万円', xName: '広告費（万円）' } as ChartData; })(),
        why: '広告費の順に線でつなぐと、間の値が続いているように見え、ばらつき（関係の強さ）が読みにくい。',
      },
      pie: { data: null, why: '円グラフは1つの量の内訳を表す。2つの量の関係は描けない。' },
      hist: { data: null, why: 'ヒストグラムは1つの量の分布を描く。2つの量の関係は描けない。' },
      scatter: { data: { type: 'scatter', xs: AD, ys: AD_SALES, xName: '広告費（万円）', yName: '売上（万円）' }, why: '' },
      box: { data: null, why: '箱ひげ図は1つの量の分布の要約。2つの量の関係は描けない。' },
    },
  },
  {
    text: '5部署の、社員ごとの残業時間の分布を比べる', answer: 'box', why: '部署ごとの分布を四分位数で要約し、並べて比べられる。',
    charts: {
      bar: { data: { type: 'bar', labels: DEPTS, values: OVERTIME.map(xs => Math.round(sum(xs) / xs.length)), unit: '時間（平均）' }, why: '部署の平均だけになり、ばらつきや外れた値が見えない。' },
      line: { data: null, why: '部署に順序はなく、100人の値を線ではつなげない。' },
      pie: { data: { type: 'pie', labels: DEPTS, values: OVERTIME.map(sum) }, why: '部署の合計の割合しか分からず、社員ごとのばらつきが見えない。' },
      hist: { data: { type: 'hist', values: OVERTIME.flat(), start: 0, width: 5, bins: 9, unit: '時間' }, why: '5部署が1つの分布にまとまり、部署ごとの違いが比べられない。' },
      scatter: { data: null, why: '散布図は2つの量が要る。残業時間の1つだけでは描けない。' },
      box: { data: { type: 'box', groups: DEPTS.map((label, i) => ({ label, values: OVERTIME[i] })), unit: '時間' }, why: '' },
    },
  },
];

// The order the scenes come in at first: fixed (the same on the server and in the browser) and not the buttons' order, so that
// pressing the buttons from the top left does not answer. "もう一度" shuffles.
export const SCENE_FIRST_ORDER = [4, 0, 3, 1, 5, 2];

// The counts of a histogram's bins [start + k·width, start + (k+1)·width); values outside fall in the end bins.
export function histogram(values: readonly number[], start: number, width: number, bins: number) {
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.max(0, Math.floor((v - start) / width)))] += 1;
  return counts;
}

// A box plot's numbers: quartiles (linear interpolation), whiskers to the farthest values within 1.5 IQR, and outliers.
export function boxStats(values: readonly number[]) {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return null;
  const q = (p: number) => { const pos = (s.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos); return s[lo] + (s[hi] - s[lo]) * (pos - lo); };
  const q1 = q(0.25), median = q(0.5), q3 = q(0.75), iqr = q3 - q1;
  const inside = s.filter(v => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
  return { q1, median, q3, low: inside[0], high: inside[inside.length - 1], outliers: s.filter(v => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr) };
}
