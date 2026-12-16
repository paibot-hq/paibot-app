// The numbers behind business/problem-definition's demos (./problem-definition.tsx), apart so that the tests can check
// them (../../problem-definition-demo.test.mjs).

// mece-check: twelve made-up members and four ways to split them.
export interface Member { age: number; job: string; pref: string }
export const MEMBERS: readonly Member[] = [
  { age: 22, job: '学生', pref: '東京' },
  { age: 27, job: '会社員', pref: '大阪' },
  { age: 35, job: '自営業', pref: '福岡' },
  { age: 45, job: '会社員', pref: '神奈川' },
  { age: 52, job: '主婦・主夫', pref: '東京' },
  { age: 68, job: '無職', pref: '北海道' },
  { age: 19, job: '学生', pref: '京都' },
  { age: 31, job: '会社員', pref: '東京' },
  { age: 44, job: '自営業', pref: '兵庫' },
  { age: 29, job: '会社員', pref: '千葉' },
  { age: 50, job: '会社員', pref: '大阪' },
  { age: 38, job: '主婦・主夫', pref: '熊本' },
];
const REGION: Record<string, string> = {
  東京: '関東', 神奈川: '関東', 千葉: '関東', 大阪: '関西', 京都: '関西', 兵庫: '関西', 福岡: '九州', 熊本: '九州', 北海道: '北海道',
};
export const regionOf = (pref: string) => REGION[pref] ?? '';

export interface Segmentation { id: string; label: string; boxes: { label: string; test: (m: Member) => boolean }[]; mece: boolean }
export const SEGMENTATIONS: readonly Segmentation[] = [
  {
    id: 'age3', label: '29歳以下／30〜49歳／50歳以上', mece: true, boxes: [
      { label: '29歳以下', test: m => m.age <= 29 },
      { label: '30〜49歳', test: m => m.age >= 30 && m.age <= 49 },
      { label: '50歳以上', test: m => m.age >= 50 },
    ],
  },
  {
    id: 'job', label: '学生／会社員／20代', mece: false, boxes: [
      { label: '学生', test: m => m.job === '学生' },
      { label: '会社員', test: m => m.job === '会社員' },
      { label: '20代', test: m => m.age >= 20 && m.age <= 29 },
    ],
  },
  {
    id: 'decade', label: '20代／30代／40代', mece: false, boxes: [
      { label: '20代', test: m => m.age >= 20 && m.age <= 29 },
      { label: '30代', test: m => m.age >= 30 && m.age <= 39 },
      { label: '40代', test: m => m.age >= 40 && m.age <= 49 },
    ],
  },
  {
    id: 'area', label: '大阪府在住／関西地方在住／九州地方在住', mece: false, boxes: [
      { label: '大阪府在住', test: m => m.pref === '大阪' },
      { label: '関西地方在住', test: m => regionOf(m.pref) === '関西' },
      { label: '九州地方在住', test: m => regionOf(m.pref) === '九州' },
    ],
  },
];

// Which boxes each member falls in, and how many fall in two or more (overlap) or none (leak).
export function classify(seg: Segmentation) {
  const boxesOf = MEMBERS.map(m => seg.boxes.flatMap((box, i) => (box.test(m) ? [i] : [])));
  const overlap = boxesOf.filter(b => b.length > 1).length, leak = boxesOf.filter(b => b.length === 0).length;
  return { boxesOf, overlap, leak, mece: overlap === 0 && leak === 0 };
}

// kpi-tree: sales = visitors × purchase rate × average order value.
export const KPI_INITIAL = { visitors: 50000, rate: 2.0, price: 6000 } as const; // people, %, yen
export const KPI_RANGE = { visitors: [10000, 100000], rate: [0.5, 5.0], price: [2000, 15000] } as const;
export type KpiKey = keyof typeof KPI_RANGE;
export interface Kpi { visitors: number; rate: number; price: number }

export const sales = (k: Kpi) => k.visitors * (k.rate / 100) * k.price; // yen
// Sales in 万円 to 0.1 (as shown on the root).
export const salesMan = (k: Kpi) => Math.round(sales(k) / 1000) / 10;

// The value each element needs, the other two as they are, for sales to reach `targetMan` 万円; inRange says whether the
// element's slider can reach it. null when the current sales or the target is not positive.
export function needed(k: Kpi, targetMan: number) {
  const now = sales(k), target = targetMan * 10000;
  if (!(now > 0) || !(target > 0)) return null;
  const times = target / now;
  const value = { visitors: k.visitors * times, rate: k.rate * times, price: k.price * times };
  const inRange = (key: KpiKey) => value[key] >= KPI_RANGE[key][0] - 1e-9 && value[key] <= KPI_RANGE[key][1] + 1e-9;
  return { times, value, inRange: { visitors: inRange('visitors'), rate: inRange('rate'), price: inRange('price') } };
}

// x to at most `digits` decimals, without trailing zeros ("1.25", "2.5", "1").
export function trim(x: number, digits: number) {
  const s = x.toFixed(digits);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}
