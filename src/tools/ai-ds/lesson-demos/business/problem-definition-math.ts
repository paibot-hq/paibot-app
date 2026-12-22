// The numbers behind business/problem-definition's demos (./problem-definition.tsx), apart so that the tests can check
// them (../../problem-definition-demo.test.mjs).
import type { Lang } from '../lang';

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

// The members' jobs and prefectures (kept in Japanese as data) as shown in each language.
const JOB_TEXT: Record<string, Record<Lang, string>> = {
  学生: { ja: '学生', en: 'student', zh: '学生' },
  会社員: { ja: '会社員', en: 'office worker', zh: '公司职员' },
  自営業: { ja: '自営業', en: 'self-employed', zh: '个体经营者' },
  '主婦・主夫': { ja: '主婦・主夫', en: 'homemaker', zh: '家庭主妇/主夫' },
  無職: { ja: '無職', en: 'not working', zh: '无业' },
};
const PREF_TEXT: Record<string, Record<Lang, string>> = {
  東京: { ja: '東京', en: 'Tokyo', zh: '东京' },
  大阪: { ja: '大阪', en: 'Osaka', zh: '大阪' },
  福岡: { ja: '福岡', en: 'Fukuoka', zh: '福冈' },
  神奈川: { ja: '神奈川', en: 'Kanagawa', zh: '神奈川' },
  北海道: { ja: '北海道', en: 'Hokkaido', zh: '北海道' },
  京都: { ja: '京都', en: 'Kyoto', zh: '京都' },
  兵庫: { ja: '兵庫', en: 'Hyogo', zh: '兵库' },
  千葉: { ja: '千葉', en: 'Chiba', zh: '千叶' },
  熊本: { ja: '熊本', en: 'Kumamoto', zh: '熊本' },
};
// A member's chip: "22歳 学生 東京", "22, student, Tokyo", "22岁 学生 东京".
export function memberText(m: Member, lang: Lang = 'ja') {
  const job = JOB_TEXT[m.job]?.[lang] ?? m.job, pref = PREF_TEXT[m.pref]?.[lang] ?? m.pref;
  return lang === 'en' ? `${m.age}, ${job}, ${pref}` : lang === 'zh' ? `${m.age}岁 ${job} ${pref}` : `${m.age}歳 ${job} ${pref}`;
}

export interface Segmentation { id: string; label: Record<Lang, string>; boxes: { label: Record<Lang, string>; test: (m: Member) => boolean }[]; mece: boolean }
export const SEGMENTATIONS: readonly Segmentation[] = [
  {
    id: 'age3', label: { ja: '29歳以下／30〜49歳／50歳以上', en: '29 or under / 30 to 49 / 50 or over', zh: '29 岁及以下／30〜49 岁／50 岁及以上' }, mece: true, boxes: [
      { label: { ja: '29歳以下', en: '29 or under', zh: '29 岁及以下' }, test: m => m.age <= 29 },
      { label: { ja: '30〜49歳', en: '30 to 49', zh: '30〜49 岁' }, test: m => m.age >= 30 && m.age <= 49 },
      { label: { ja: '50歳以上', en: '50 or over', zh: '50 岁及以上' }, test: m => m.age >= 50 },
    ],
  },
  {
    id: 'job', label: { ja: '学生／会社員／20代', en: 'Students / Office workers / In their 20s', zh: '学生／公司职员／20 多岁' }, mece: false, boxes: [
      { label: { ja: '学生', en: 'Students', zh: '学生' }, test: m => m.job === '学生' },
      { label: { ja: '会社員', en: 'Office workers', zh: '公司职员' }, test: m => m.job === '会社員' },
      { label: { ja: '20代', en: 'In their 20s', zh: '20 多岁' }, test: m => m.age >= 20 && m.age <= 29 },
    ],
  },
  {
    id: 'decade', label: { ja: '20代／30代／40代', en: 'In their 20s / 30s / 40s', zh: '20 多岁／30 多岁／40 多岁' }, mece: false, boxes: [
      { label: { ja: '20代', en: 'In their 20s', zh: '20 多岁' }, test: m => m.age >= 20 && m.age <= 29 },
      { label: { ja: '30代', en: 'In their 30s', zh: '30 多岁' }, test: m => m.age >= 30 && m.age <= 39 },
      { label: { ja: '40代', en: 'In their 40s', zh: '40 多岁' }, test: m => m.age >= 40 && m.age <= 49 },
    ],
  },
  {
    id: 'area', label: { ja: '大阪府在住／関西地方在住／九州地方在住', en: 'Live in Osaka Prefecture / the Kansai region / the Kyushu region', zh: '住在大阪府／关西地区／九州地区' }, mece: false, boxes: [
      { label: { ja: '大阪府在住', en: 'Live in Osaka Prefecture', zh: '住在大阪府' }, test: m => m.pref === '大阪' },
      { label: { ja: '関西地方在住', en: 'Live in the Kansai region', zh: '住在关西地区' }, test: m => regionOf(m.pref) === '関西' },
      { label: { ja: '九州地方在住', en: 'Live in the Kyushu region', zh: '住在九州地区' }, test: m => regionOf(m.pref) === '九州' },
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
