// The numbers behind data/visualization's demos (./visualization.tsx), apart so that the tests can check them
// (../../visualization-demo.test.mjs).
import type { Lang } from '../lang';

// A word or sentence in each language.
export type Text = Record<Lang, string>;
const same = (x: string): Text => ({ ja: x, en: x, zh: x });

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
export const CHART_LABEL: Record<ChartKind, Text> = {
  bar: { ja: '棒グラフ', en: 'Bar chart', zh: '条形图' },
  line: { ja: '折れ線グラフ', en: 'Line chart', zh: '折线图' },
  pie: { ja: '円グラフ・帯グラフ', en: 'Pie or band chart', zh: '饼图或带状图' },
  hist: { ja: 'ヒストグラム', en: 'Histogram', zh: '直方图' },
  scatter: { ja: '散布図', en: 'Scatter plot', zh: '散点图' },
  box: { ja: '箱ひげ図', en: 'Box plot', zh: '箱线图' },
};

// What a small chart draws. A bar's `short` labels (the store letters) are drawn when there are more than five bars.
export type ChartData =
  | { type: 'bar'; labels: Text[]; short?: string[]; values: number[]; unit: Text; second?: { values: number[]; name: Text; first: Text } }
  | { type: 'line'; xs: number[]; values: number[]; unit: Text; xName: Text }
  | { type: 'pie'; labels: Text[]; values: number[] }
  | { type: 'hist'; values: number[]; start: number; width: number; bins: number; unit: Text }
  | { type: 'scatter'; xs: number[]; ys: number[]; xName: Text; yName: Text }
  | { type: 'box'; groups: { label: Text; values: number[] }[]; unit: Text };

const LETTERS = 'ABCDEFGHIJ'.split('');
const STORES: Text[] = LETTERS.map(c => ({ ja: `店舗${c}`, en: `Store ${c}`, zh: `店铺${c}` }));
export const SALES = [820, 640, 1150, 930, 560, 1010, 720, 880, 690, 1240]; // 万円, this month
// Fixed numbers (not drawn at load), so that the server and every browser draw the same charts.
export const VISITORS = [8610, 8490, 8790, 9470, 10360, 11250, 11930, 12230, 12110, 11610, 10900, 10190, 9690, 9570, 9870, 10550, 11440,
  12330, 13010, 13310, 13190, 12690, 11980, 11270, 10770, 10650, 10950, 11630, 12520, 13410, 14090, 14390, 14270, 13770, 13060, 12350];
export const SHARE_LABELS: Text[] = [
  { ja: '食品', en: 'Food', zh: '食品' }, { ja: '日用品', en: 'Household', zh: '日用品' }, { ja: '衣料', en: 'Clothing', zh: '服装' },
  { ja: '家電', en: 'Appliances', zh: '家电' }, { ja: 'その他', en: 'Other', zh: '其他' },
];
export const SHARES = [42, 23, 15, 12, 8]; // %
// How many members are 18, 19, ..., 79 (1000 in all, two peaks: the mid-20s and the mid-50s).
const AGE_COUNTS = [27, 19, 12, 25, 34, 38, 47, 50, 35, 51, 45, 47, 36, 22, 18, 24, 7, 6, 7, 2, 1, 0, 4, 3, 4, 7, 9, 4, 10, 9, 12, 12, 22, 28,
  17, 21, 18, 25, 35, 19, 20, 18, 14, 19, 20, 17, 13, 15, 14, 10, 12, 3, 2, 2, 5, 0, 1, 1, 1, 0, 0, 1];
export const AGES = AGE_COUNTS.flatMap((n, i) => new Array<number>(n).fill(18 + i));
export const AD = [50, 80, 120, 60, 150, 100, 90, 40, 130, 70]; // 万円
export const AD_SALES = [640, 760, 1010, 660, 1180, 900, 790, 560, 1100, 720]; // 万円
export const DEPTS: Text[] = [
  { ja: '営業', en: 'Sales', zh: '销售' }, { ja: '開発', en: 'Dev', zh: '开发' }, { ja: '総務', en: 'Admin', zh: '总务' },
  { ja: '製造', en: 'Factory', zh: '制造' }, { ja: '企画', en: 'Planning', zh: '企划' },
];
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
  text: Text; answer: ChartKind; why: Text;
  // For each chart: what it draws (null: it cannot) and why it is the wrong one (unused for the answer).
  charts: Record<ChartKind, { data: ChartData | null; why: Text }>;
}

// The units and axis names the charts carry.
const MAN_YEN: Text = { ja: '万円', en: '10,000 yen', zh: '万日元' };
const PEOPLE: Text = { ja: '人', en: 'people', zh: '人' };
const AGE: Text = { ja: '歳', en: 'years old', zh: '岁' };
const HOURS: Text = { ja: '時間', en: 'hours', zh: '小时' };
const PERCENT = same('%');
const NONE = same('');
const AD_NAME: Text = { ja: '広告費（万円）', en: 'Ad spend (10,000 yen)', zh: '广告费（万日元）' };

const salesBar: ChartData = { type: 'bar', labels: STORES, short: LETTERS, values: SALES, unit: MAN_YEN };
const months = VISITORS.map((_, m) => m + 1);
export const SCENES: readonly Scene[] = [
  {
    text: { ja: '10店舗の今月の売上を比べる', en: 'Compare this month\'s sales at 10 stores', zh: '比较 10 家店铺本月的销售额' },
    answer: 'bar',
    why: {
      ja: 'カテゴリ（店舗）ごとの量を棒の長さで比べるので、棒グラフが合う。',
      en: 'You compare amounts by category (store) using the length of bars, so a bar chart fits.',
      zh: '要用条的长度比较各类别（店铺）的数量，所以适合用条形图。',
    },
    charts: {
      bar: { data: salesBar, why: NONE },
      line: {
        data: { type: 'line', xs: SALES.map((_, i) => i + 1), values: SALES, unit: MAN_YEN, xName: { ja: '店舗 A〜J', en: 'Stores A–J', zh: '店铺 A〜J' } },
        why: {
          ja: '店舗には順序がないのに、線でつなぐと連続した増減があるように見える。',
          en: 'Stores have no order, but connecting them with a line makes it look like a continuous rise and fall.',
          zh: '店铺之间没有顺序，用线连起来却看起来像有连续的增减。',
        },
      },
      pie: {
        data: null,
        why: {
          ja: '見せたいのは店舗どうしの大小で、全体に対する内訳ではない。項目が10あると扇の大きさも比べにくい。',
          en: 'What you want to show is how the stores compare, not a breakdown of a whole. With 10 items, the slices are hard to compare too.',
          zh: '想展示的是店铺之间的大小，而不是相对于整体的构成。有 10 个项目时，扇形的大小也很难比较。',
        },
      },
      hist: {
        data: { type: 'hist', values: SALES, start: 500, width: 200, bins: 4, unit: MAN_YEN },
        why: {
          ja: '店舗名が消え、どの店の売上が多いかが分からない。',
          en: 'The store names disappear, so you can\'t tell which store sells more.',
          zh: '店铺名消失了，看不出哪家店的销售额多。',
        },
      },
      scatter: {
        data: null,
        why: { ja: '散布図は2つの量が要る。店舗名は量ではない。', en: 'A scatter plot needs 2 quantities. Store names aren\'t quantities.', zh: '散点图需要 2 个量。店铺名不是量。' },
      },
      box: {
        data: { type: 'box', groups: [{ label: { ja: '10店舗', en: '10 stores', zh: '10 家店铺' }, values: SALES }], unit: MAN_YEN },
        why: {
          ja: '10個の値が四分位数に要約され、店舗ごとの値が見えない。',
          en: 'The 10 values are summarized as quartiles, so you can\'t see each store\'s value.',
          zh: '10 个值被概括成四分位数，看不到各店铺的值。',
        },
      },
    },
  },
  {
    text: { ja: '過去3年の月別来店者数の推移を見る', en: 'See how monthly visitor numbers changed over the past 3 years', zh: '查看过去 3 年每月来店人数的变化' },
    answer: 'line',
    why: {
      ja: '時間の順に並んだ値の増減は、点を線でつなぐ折れ線グラフで見る。',
      en: 'You see the rise and fall of values ordered in time with a line chart, which connects the points with a line.',
      zh: '按时间顺序排列的值的增减，用把点连成线的折线图来看。',
    },
    charts: {
      bar: {
        data: { type: 'bar', labels: months.map(m => same(String(m))), values: VISITORS, unit: PEOPLE },
        why: {
          ja: '36本の棒が並び、季節の波や全体の傾向が追いにくい。',
          en: '36 bars in a row make the seasonal waves and the overall trend hard to follow.',
          zh: '36 根条排在一起，季节的波动和整体的趋势很难看出来。',
        },
      },
      line: { data: { type: 'line', xs: months, values: VISITORS, unit: PEOPLE, xName: { ja: '月（1〜36）', en: 'Month (1–36)', zh: '月（1〜36）' } }, why: NONE },
      pie: {
        data: {
          type: 'pie', labels: [{ ja: '1年目', en: 'Year 1', zh: '第 1 年' }, { ja: '2年目', en: 'Year 2', zh: '第 2 年' }, { ja: '3年目', en: 'Year 3', zh: '第 3 年' }],
          values: [0, 1, 2].map(y => sum(VISITORS.slice(12 * y, 12 * y + 12))),
        },
        why: {
          ja: '円グラフは内訳を表すもの。年ごとの合計の割合になり、月ごとの推移が消える。',
          en: 'A pie chart shows a breakdown. It becomes each year\'s share of the total, and the month-to-month change disappears.',
          zh: '饼图表示的是构成。它变成了每年合计所占的比例，每月的变化消失了。',
        },
      },
      hist: {
        data: { type: 'hist', values: VISITORS, start: 8000, width: 1000, bins: 7, unit: PEOPLE },
        why: {
          ja: '月の順番が消え、来店者数の値の散らばりしか分からない。',
          en: 'The order of the months disappears; you only see how the visitor numbers are spread.',
          zh: '月份的顺序消失了，只能看出来店人数的值的分布。',
        },
      },
      scatter: {
        data: { type: 'scatter', xs: months, ys: VISITORS, xName: { ja: '月', en: 'Month', zh: '月' }, yName: { ja: '来店者数', en: 'Visitors', zh: '来店人数' } },
        why: {
          ja: '点だけでは前後のつながりが追いにくい。時間の推移は線でつなぐ。',
          en: 'With dots alone, it\'s hard to follow how one point leads to the next. Connect change over time with a line.',
          zh: '只有点的话，很难看出前后的联系。随时间的变化要用线连起来。',
        },
      },
      box: {
        data: { type: 'box', groups: [{ label: { ja: '36か月', en: '36 months', zh: '36 个月' }, values: VISITORS }], unit: PEOPLE },
        why: {
          ja: '月の順番が消え、増減の流れが読めない。',
          en: 'The order of the months disappears, so you can\'t read the flow of rises and falls.',
          zh: '月份的顺序消失了，看不出增减的走势。',
        },
      },
    },
  },
  {
    text: { ja: '今年の売上の、商品分類別の内訳を示す', en: 'Show this year\'s sales broken down by product category', zh: '展示今年销售额按商品分类的构成' },
    answer: 'pie',
    why: {
      ja: '全体を 100% として各分類の割合を見るので、円グラフ・帯グラフが合う。',
      en: 'You see each category\'s share with the whole as 100%, so a pie or band chart fits.',
      zh: '以整体为 100% 来看各分类的比例，所以适合用饼图或带状图。',
    },
    charts: {
      bar: {
        data: { type: 'bar', labels: SHARE_LABELS, values: SHARES, unit: PERCENT },
        why: {
          ja: '分類どうしの大小は比べられるが、全体に占める割合が一目では分かりにくい。',
          en: 'You can compare the categories with each other, but their shares of the whole are hard to see at a glance.',
          zh: '能比较分类之间的大小，但很难一眼看出各自占整体的比例。',
        },
      },
      line: {
        data: { type: 'line', xs: SHARES.map((_, i) => i + 1), values: SHARES, unit: PERCENT, xName: { ja: '商品分類', en: 'Product category', zh: '商品分类' } },
        why: {
          ja: '分類には順序がないので、線でつなぐと意味のない傾きが見える。',
          en: 'Categories have no order, so connecting them with a line shows meaningless slopes.',
          zh: '分类没有顺序，用线连起来会出现没有意义的斜率。',
        },
      },
      pie: { data: { type: 'pie', labels: SHARE_LABELS, values: SHARES }, why: NONE },
      hist: {
        data: null,
        why: {
          ja: 'ヒストグラムは1つの量の多くの値の分布を描く。5つの構成比からは描けない。',
          en: 'A histogram draws the distribution of many values of 1 quantity. It can\'t be drawn from 5 shares.',
          zh: '直方图描绘的是 1 个量的许多值的分布。用 5 个构成比画不出来。',
        },
      },
      scatter: {
        data: null,
        why: {
          ja: '散布図は2つの量が要る。構成比の1つだけでは描けない。',
          en: 'A scatter plot needs 2 quantities. It can\'t be drawn from the shares alone.',
          zh: '散点图需要 2 个量。只有构成比 1 个量画不出来。',
        },
      },
      box: {
        data: null,
        why: {
          ja: '箱ひげ図は多くの値の分布を要約する。5つの構成比からは描けない。',
          en: 'A box plot summarizes the distribution of many values. It can\'t be drawn from 5 shares.',
          zh: '箱线图概括的是许多值的分布。用 5 个构成比画不出来。',
        },
      },
    },
  },
  {
    text: { ja: '会員1000人の年齢の分布を見る', en: 'See the age distribution of 1000 members', zh: '查看 1000 名会员的年龄分布' },
    answer: 'hist',
    why: {
      ja: '1つの量の範囲を区間に分けて度数を数えるので、山の数や偏りが分かる。',
      en: 'It divides the range of 1 quantity into intervals and counts the frequency, so you can see how many peaks there are and any skew.',
      zh: '把 1 个量的范围分成区间来数频数，所以能看出有几个峰和偏向。',
    },
    charts: {
      bar: {
        data: null,
        why: {
          ja: '棒グラフはカテゴリごとの量を比べる。1000人を1本ずつの棒にしても分布は読めない。',
          en: 'A bar chart compares amounts by category. Even with one bar for each of the 1000 people, you can\'t read the distribution.',
          zh: '条形图比较的是各类别的数量。即使给 1000 人每人画 1 根条，也看不出分布。',
        },
      },
      line: {
        data: null,
        why: {
          ja: '年齢の値には時間のような順序のある変化がなく、1000人の値を線ではつなげない。',
          en: 'Ages have no ordered change like time, so you can\'t connect 1000 people\'s values with a line.',
          zh: '年龄的值没有像时间那样有顺序的变化，无法把 1000 人的值用线连起来。',
        },
      },
      pie: {
        data: null,
        why: { ja: '1000人の年齢そのものは、全体に対する内訳ではない。', en: 'The ages of 1000 people aren\'t a breakdown of a whole.', zh: '1000 人的年龄本身并不是相对于整体的构成。' },
      },
      hist: { data: { type: 'hist', values: AGES, start: 15, width: 5, bins: 13, unit: AGE }, why: NONE },
      scatter: {
        data: null,
        why: { ja: '散布図は2つの量が要る。年齢の1つだけでは描けない。', en: 'A scatter plot needs 2 quantities. It can\'t be drawn from age alone.', zh: '散点图需要 2 个量。只有年龄 1 个量画不出来。' },
      },
      box: {
        data: { type: 'box', groups: [{ label: { ja: '1000人', en: '1000 people', zh: '1000 人' }, values: AGES }], unit: AGE },
        why: {
          ja: '四分位数に要約されるので、山が2つあることが隠れる。',
          en: 'It\'s summarized as quartiles, which hides that there are 2 peaks.',
          zh: '被概括成四分位数，有 2 个峰这一点就被隐藏了。',
        },
      },
    },
  },
  {
    text: { ja: '各店舗の広告費と売上の関係を見る', en: 'See the relationship between each store\'s ad spend and sales', zh: '查看各店铺广告费和销售额的关系' },
    answer: 'scatter',
    why: {
      ja: '2つの量を横軸と縦軸にとった点で、関係の向きと強さが見える。',
      en: 'Dots with the 2 quantities on the horizontal and vertical axes show the direction and strength of the relationship.',
      zh: '把 2 个量分别放在横轴和纵轴上画点，就能看出关系的方向和强弱。',
    },
    charts: {
      bar: {
        data: {
          type: 'bar', labels: STORES, short: LETTERS, values: AD, unit: MAN_YEN,
          second: { values: AD_SALES, name: { ja: '売上', en: 'Sales', zh: '销售额' }, first: { ja: '広告費', en: 'Ad spend', zh: '广告费' } },
        },
        why: {
          ja: '店舗ごとに2本の棒を並べても、広告費が多いほど売上が多いかは読み取りにくい。',
          en: 'Even with 2 bars side by side for each store, it\'s hard to tell whether more ad spend goes with more sales.',
          zh: '即使每家店铺并排画 2 根条，也很难看出广告费越多销售额是否越多。',
        },
      },
      line: {
        data: (() => { const order = AD.map((_, i) => i).sort((i, j) => AD[i] - AD[j]); return { type: 'line', xs: order.map(i => AD[i]), values: order.map(i => AD_SALES[i]), unit: MAN_YEN, xName: AD_NAME } as ChartData; })(),
        why: {
          ja: '広告費の順に線でつなぐと、間の値が続いているように見え、ばらつき（関係の強さ）が読みにくい。',
          en: 'Connecting the points in order of ad spend makes it look as if the values in between continue, and the scatter (the strength of the relationship) is hard to read.',
          zh: '按广告费的顺序用线连起来，看起来像中间的值也是连续的，很难看出离散程度（关系的强弱）。',
        },
      },
      pie: {
        data: null,
        why: { ja: '円グラフは1つの量の内訳を表す。2つの量の関係は描けない。', en: 'A pie chart shows the breakdown of 1 quantity. It can\'t draw the relationship between 2 quantities.', zh: '饼图表示 1 个量的构成。画不出 2 个量之间的关系。' },
      },
      hist: {
        data: null,
        why: { ja: 'ヒストグラムは1つの量の分布を描く。2つの量の関係は描けない。', en: 'A histogram draws the distribution of 1 quantity. It can\'t draw the relationship between 2 quantities.', zh: '直方图描绘 1 个量的分布。画不出 2 个量之间的关系。' },
      },
      scatter: { data: { type: 'scatter', xs: AD, ys: AD_SALES, xName: AD_NAME, yName: { ja: '売上（万円）', en: 'Sales (10,000 yen)', zh: '销售额（万日元）' } }, why: NONE },
      box: {
        data: null,
        why: { ja: '箱ひげ図は1つの量の分布の要約。2つの量の関係は描けない。', en: 'A box plot summarizes the distribution of 1 quantity. It can\'t draw the relationship between 2 quantities.', zh: '箱线图是 1 个量的分布的概括。画不出 2 个量之间的关系。' },
      },
    },
  },
  {
    text: { ja: '5部署の、社員ごとの残業時間の分布を比べる', en: 'Compare the distributions of employees\' overtime hours in 5 departments', zh: '比较 5 个部门中每位员工加班时间的分布' },
    answer: 'box',
    why: {
      ja: '部署ごとの分布を四分位数で要約し、並べて比べられる。',
      en: 'It summarizes each department\'s distribution with quartiles, so you can line them up and compare.',
      zh: '用四分位数概括各部门的分布，可以并排比较。',
    },
    charts: {
      bar: {
        data: { type: 'bar', labels: DEPTS, values: OVERTIME.map(xs => Math.round(sum(xs) / xs.length)), unit: { ja: '時間（平均）', en: 'hours (mean)', zh: '小时（平均）' } },
        why: {
          ja: '部署の平均だけになり、ばらつきや外れた値が見えない。',
          en: 'It shows only each department\'s mean, so you can\'t see the spread or values far from the rest.',
          zh: '只剩下各部门的平均数，看不到离散程度和偏离的值。',
        },
      },
      line: {
        data: null,
        why: { ja: '部署に順序はなく、100人の値を線ではつなげない。', en: 'Departments have no order, and you can\'t connect 100 people\'s values with a line.', zh: '部门没有顺序，也无法把 100 人的值用线连起来。' },
      },
      pie: {
        data: { type: 'pie', labels: DEPTS, values: OVERTIME.map(sum) },
        why: {
          ja: '部署の合計の割合しか分からず、社員ごとのばらつきが見えない。',
          en: 'You only see each department\'s share of the total, not the spread across employees.',
          zh: '只能看出各部门合计所占的比例，看不到每位员工之间的离散程度。',
        },
      },
      hist: {
        data: { type: 'hist', values: OVERTIME.flat(), start: 0, width: 5, bins: 9, unit: HOURS },
        why: {
          ja: '5部署が1つの分布にまとまり、部署ごとの違いが比べられない。',
          en: 'The 5 departments are merged into one distribution, so you can\'t compare the departments.',
          zh: '5 个部门合成了 1 个分布，无法比较各部门之间的差别。',
        },
      },
      scatter: {
        data: null,
        why: { ja: '散布図は2つの量が要る。残業時間の1つだけでは描けない。', en: 'A scatter plot needs 2 quantities. It can\'t be drawn from overtime hours alone.', zh: '散点图需要 2 个量。只有加班时间 1 个量画不出来。' },
      },
      box: { data: { type: 'box', groups: DEPTS.map((label, i) => ({ label, values: OVERTIME[i] })), unit: HOURS }, why: NONE },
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
