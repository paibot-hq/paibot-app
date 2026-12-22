// The data behind data/data-types' demos (./data-types.tsx), apart so that the tests can check them
// (../../data-types-demo.test.mjs).
import type { Lang } from '../lang';

// sort-cards: eight cards of a mail-order company's data, sorted by their shape.
export type DataKind = 'structured' | 'semi' | 'unstructured';
export const KINDS: readonly DataKind[] = ['structured', 'semi', 'unstructured'];
export const KIND_LABEL: Record<DataKind, Record<Lang, string>> = {
  structured: { ja: '構造化', en: 'Structured', zh: '结构化' },
  semi: { ja: '半構造化', en: 'Semi-structured', zh: '半结构化' },
  unstructured: { ja: '非構造化', en: 'Unstructured', zh: '非结构化' },
};
// The counts under the boxes, in the boxes' order.
export const KIND_COUNT_LABEL: Record<DataKind, Record<Lang, string>> = {
  structured: { ja: 'そのまま集計できる（構造化）', en: 'Can be totaled as is (structured)', zh: '可以直接汇总（结构化）' },
  semi: { ja: '表の形に直せば集計できる（半構造化）', en: 'Can be totaled once reshaped into a table (semi-structured)', zh: '整理成表格形式就能汇总（半结构化）' },
  unstructured: { ja: '数値への変換が要る（非構造化）', en: 'Needs converting into numbers (unstructured)', zh: '需要转换成数值（非结构化）' },
};

// What each box means, under its name (the step has not yet taught the words).
export const KIND_HINT: Record<DataKind, Record<Lang, string>> = {
  structured: { ja: 'そのまま集計できる', en: 'can be totaled as is', zh: '可以直接汇总' },
  semi: { ja: '表の形に直せば集計できる', en: 'can be totaled once reshaped into a table', zh: '整理成表格形式就能汇总' },
  unstructured: { ja: '数値への変換が要る', en: 'needs converting into numbers', zh: '需要转换成数值' },
};

export interface SortCard { id: string; label: Record<Lang, string>; kind: DataKind; why: Record<Lang, string> }
export const SORT_CARDS: readonly SortCard[] = [
  {
    id: 'orders', kind: 'structured',
    label: { ja: '注文テーブル（注文ID・商品ID・数量・金額）', en: 'Orders table (order ID, product ID, quantity, amount)', zh: '订单表（订单ID、商品ID、数量、金额）' },
    why: {
      ja: '注文ID・数量・金額などの列と型が、すべての行で決まっている表',
      en: 'A table whose columns, such as order ID, quantity, and amount, and their types are fixed for every row',
      zh: '订单ID、数量、金额等列及其类型在所有行中都是确定的表',
    },
  },
  {
    id: 'staff', kind: 'structured',
    label: { ja: '人事テーブル（社員ID・部署・入社年・基本給）', en: 'HR table (employee ID, department, year joined, base salary)', zh: '人事表（员工ID、部门、入职年份、基本工资）' },
    why: {
      ja: '社員ID・部署・入社年・基本給の列が決まった表で、そのまま並べ替えや集計ができる',
      en: 'A table with fixed columns for employee ID, department, year joined, and base salary; you can sort and total it as is',
      zh: '员工ID、部门、入职年份、基本工资这些列是确定的表，可以直接排序和汇总',
    },
  },
  {
    id: 'stock', kind: 'structured',
    label: { ja: '関係データベースの在庫テーブル', en: 'Inventory table in a relational database', zh: '关系数据库中的库存表' },
    why: {
      ja: '関係データベースの表は、列と型を先に決めてから行を入れる',
      en: 'In a relational database, a table\'s columns and types are set first, and then rows are added',
      zh: '关系数据库的表要先确定列和类型，再放入行',
    },
  },
  {
    id: 'mail', kind: 'unstructured',
    label: { ja: '問い合わせメールの本文', en: 'Text of customer inquiry emails', zh: '咨询邮件的正文' },
    why: {
      ja: '自由な文章で、どこに何が書かれるかが決まっていない',
      en: 'Free-form writing; what goes where isn\'t fixed',
      zh: '是自由的文章，哪里写什么并不确定',
    },
  },
  {
    id: 'photo', kind: 'unstructured',
    label: { ja: '商品の写真', en: 'Product photos', zh: '商品的照片' },
    why: {
      ja: '画素値の並びでも、どの画素が何を表すかは画像ごとに違う',
      en: 'They\'re sequences of pixel values, but what each pixel represents differs from image to image',
      zh: '虽然是像素值的排列，但哪个像素表示什么，每张图像都不同',
    },
  },
  {
    id: 'voice', kind: 'unstructured',
    label: { ja: 'コールセンターの通話音声', en: 'Call center call audio', zh: '呼叫中心的通话语音' },
    why: {
      ja: '音の波形の数値の並びで、何が話されたかは変換しないと分からない',
      en: 'A sequence of numbers for the sound wave; you can\'t tell what was said without converting it',
      zh: '是声音波形的数值排列，不经转换就不知道说了什么',
    },
  },
  {
    id: 'json', kind: 'semi',
    label: { ja: '商品APIのJSON（商品ごとに項目が違い、入れ子あり）', en: 'Product API JSON (items differ by product, with nesting)', zh: '商品 API 的 JSON（每件商品的项目不同，有嵌套）' },
    why: {
      ja: 'キーで項目は示されるが、商品ごとに項目が違い入れ子もあるので、列は固定されていない',
      en: 'Keys show the items, but the items differ by product and there\'s nesting, so the columns aren\'t fixed',
      zh: '项目由键来表示，但每件商品的项目不同，还有嵌套，所以列并不固定',
    },
  },
  {
    id: 'xml', kind: 'semi',
    label: { ja: 'アプリのXMLログ', en: 'App XML logs', zh: '应用的 XML 日志' },
    why: {
      ja: 'タグで項目は区切られているが、表のような決まった列はない',
      en: 'Tags separate the items, but there are no fixed columns like a table\'s',
      zh: '项目由标签分隔，但没有像表格那样固定的列',
    },
  },
];

// The order the cards are shown in at first: fixed (the same on the server and in the browser) and mixed, so that the cards of
// one box do not sit together. "やり直す" shuffles.
export const SORT_FIRST_ORDER = [6, 0, 4, 7, 2, 3, 1, 5];

export type Placement = Partial<Record<string, DataKind>>;

// How many cards sit in their right box, by box; wrong ones are not counted.
export function countCorrect(placed: Placement) {
  const counts: Record<DataKind, number> = { structured: 0, semi: 0, unstructured: 0 };
  for (const card of SORT_CARDS) if (placed[card.id] === card.kind) counts[card.kind] += 1;
  return counts;
}
export const allCorrect = (placed: Placement) => SORT_CARDS.every(card => placed[card.id] === card.kind);

// open-data-check: the three conditions of the national basic guideline on open data.
export interface OpenDataState { reuse: 'any' | 'nonprofit'; format: 'csv' | 'pdf'; fee: 'free' | 'paid' }
export const OPEN_INITIAL: OpenDataState = { reuse: 'nonprofit', format: 'pdf', fee: 'free' };
export const OPEN_PRESETS: readonly { label: Record<Lang, string>; state: OpenDataState }[] = [
  { label: { ja: 'CSVで無償・商用可', en: 'Free CSV, commercial use OK', zh: '免费 CSV，可商用' }, state: { reuse: 'any', format: 'csv', fee: 'free' } },
  { label: { ja: '有料のCSV', en: 'Paid CSV', zh: '收费的 CSV' }, state: { reuse: 'any', format: 'csv', fee: 'paid' } },
  { label: { ja: '無償の画像PDF', en: 'Free image PDF', zh: '免费的图像 PDF' }, state: { reuse: 'any', format: 'pdf', fee: 'free' } },
  { label: { ja: '非営利のみのCSV', en: 'Non-commercial-only CSV', zh: '仅限非营利的 CSV' }, state: { reuse: 'nonprofit', format: 'csv', fee: 'free' } },
];

const MISSING = {
  reuse: { ja: '営利目的の二次利用ができない', en: 'No secondary use for commercial purposes', zh: '不能用于营利目的的二次利用' },
  format: { ja: '機械判読に適さない', en: 'Not suitable for machine reading', zh: '不适合机器读取' },
  fee: { ja: '無償ではない', en: 'Not free of charge', zh: '不是免费的' },
} satisfies Record<string, Record<Lang, string>>;

// The conditions not met, in the switches' order (empty: open data).
export function openDataMissing(s: OpenDataState, lang: Lang = 'ja') {
  const missing: string[] = [];
  if (s.reuse !== 'any') missing.push(MISSING.reuse[lang]);
  if (s.format !== 'csv') missing.push(MISSING.format[lang]);
  if (s.fee !== 'free') missing.push(MISSING.fee[lang]);
  return missing;
}
