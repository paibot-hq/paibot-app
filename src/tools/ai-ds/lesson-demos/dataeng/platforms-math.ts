// The rules behind dataeng/platforms' demos (./platforms.tsx): where-to-store's cards and boxes, and mapreduce's word count
// (Map, shuffle, Reduce, with or without a combiner). Apart so that the tests can check them (../../platforms-demo.test.mjs).
// The words come in the three languages ({ ja, en, zh }); feedback takes the page's language (Japanese by default).

import type { Lang } from '../lang';

// ---- where-to-store ----
export type Store = 'oltp' | 'dwh' | 'mart' | 'lake';
export const STORES: { key: Store; name: Record<Lang, string>; def: Record<Lang, string> }[] = [
  {
    key: 'oltp', name: { ja: '業務 DB（OLTP）', en: 'Business DB (OLTP)', zh: '业务数据库（OLTP）' },
    def: {
      ja: '日々の取引を1件ずつ、すばやく正確に記録・更新するデータベース',
      en: 'a database that records and updates daily transactions one at a time, quickly and accurately',
      zh: '快速、准确地逐笔记录和更新日常交易的数据库',
    },
  },
  {
    key: 'dwh', name: { ja: 'DWH', en: 'DWH', zh: 'DWH' },
    def: {
      ja: '複数の業務システムのデータを統合・整形し、時系列でためておく場所',
      en: 'a place that integrates and cleans data from several business systems and stores it over time',
      zh: '把多个业务系统的数据整合、整理后，按时间序列积累起来的地方',
    },
  },
  {
    key: 'mart', name: { ja: 'データマート', en: 'Data mart', zh: '数据集市' },
    def: {
      ja: 'DWH から、特定の部門や用途に必要な部分を切り出したもの',
      en: 'the part of a DWH cut out for what a particular department or purpose needs',
      zh: '从 DWH 中切出的特定部门或用途所需的部分',
    },
  },
  {
    key: 'lake', name: { ja: 'データレイク', en: 'Data lake', zh: '数据湖' },
    def: {
      ja: 'ログ・画像・JSON などを加工せず、元の形式のままためておく場所（使い道が決まる前でもよい）',
      en: 'a place that stores logs, images, JSON and so on unprocessed, in their original format (even before their use is decided)',
      zh: '不加工、以原始格式存放日志、图片、JSON 等的地方（用途确定之前也可以）',
    },
  },
];
export const storeOf = (key: Store) => STORES.find(s => s.key === key)!;

export interface StoreCard { id: string; text: Record<Lang, string>; answer: Store }
// Shown in this order, so that no two cards of a box come together.
export const CARDS: StoreCard[] = [
  { id: 'register', text: { ja: 'レジで1件ずつ発生する販売記録', en: 'Sales records created one at a time at the register', zh: '收银台逐笔产生的销售记录' }, answer: 'oltp' },
  {
    id: 'five-years', text: { ja: '全店の5年分の売上を1か所に統合してためておく', en: 'Integrating 5 years of sales from every store in 1 place', zh: '把所有门店 5 年的销售额整合存放在 1 处' },
    answer: 'dwh',
  },
  { id: 'clicks', text: { ja: '使い道未定の Web のクリックログ（JSON）', en: 'Web click logs (JSON) with no use decided yet', zh: '用途未定的网页点击日志（JSON）' }, answer: 'lake' },
  {
    id: 'sales-dept', text: {
      ja: 'DWH から営業部が使う商品別の月次売上だけを切り出した表',
      en: 'A table cut out of the DWH with just the monthly sales by product that the sales department uses',
      zh: '从 DWH 中只切出销售部使用的各商品月度销售额的表',
    }, answer: 'mart',
  },
  { id: 'web-orders', text: { ja: 'ネットショップの注文の受付と在庫の引き当て', en: 'Taking online store orders and reserving the stock', zh: '网店的订单受理和库存分配' }, answer: 'oltp' },
  { id: 'images', text: { ja: '検品カメラの商品画像をそのまま保存', en: 'Saving product images from the inspection camera as they are', zh: '把检验摄像头拍的商品图片原样保存' }, answer: 'lake' },
  {
    id: 'integrate', text: {
      ja: '複数の業務システムの顧客・売上を統合して時系列でためる',
      en: 'Integrating customers and sales from several business systems and storing them over time',
      zh: '把多个业务系统的顾客和销售数据整合起来，按时间序列积累',
    }, answer: 'dwh',
  },
  {
    id: 'kpi', text: { ja: 'DWH から経営会議用の KPI だけを切り出した表', en: 'A table cut out of the DWH with just the KPIs for management meetings', zh: '从 DWH 中只切出经营会议用 KPI 的表' },
    answer: 'mart',
  },
];

export interface Placement { card: StoreCard; box: Store; correct: boolean }
export function place(card: StoreCard, box: Store): Placement { return { card, box, correct: card.answer === box }; }
// What a placement says: right, or the box's definition and the right box's.
export function feedback(p: Placement, lang: Lang = 'ja'): string[] {
  const text = p.card.text[lang], box = storeOf(p.box), right = storeOf(p.card.answer);
  const [name, def, rname, rdef] = [box.name[lang], box.def[lang], right.name[lang], right.def[lang]];
  if (lang === 'en') {
    if (p.correct) return [`Correct: "${text}" belongs in ${name}.`];
    return [`Wrong: you put "${text}" in ${name}. ${name} is ${def}.`, `The right box is ${rname}: ${rdef}.`];
  }
  if (lang === 'zh') {
    if (p.correct) return [`正确：“${text}”属于“${name}”。`];
    return [`错误：把“${text}”放进了“${name}”。“${name}”是${def}。`, `正确的箱子是“${rname}”：${rdef}。`];
  }
  if (p.correct) return [`正解：「${text}」は${name}です。`];
  return [`不正解：「${text}」を${name}に置きました。${name}は「${def}」です。`, `正しい箱は${rname}：「${rdef}」です。`];
}
export const score = (ps: Placement[]) => ({ placed: ps.length, correct: ps.filter(p => p.correct).length, done: ps.length === CARDS.length });

// ---- mapreduce ----
export const MAX_WORDS = 20;
export const MAX_BOXES = 8;

// The words of a document, split at spaces (half- or full-width), at most 20.
export function splitWords(text: string, max = MAX_WORDS) {
  const all = text.split(/[\s　]+/).filter(Boolean);
  return { words: all.slice(0, max), dropped: Math.max(0, all.length - max) };
}

export interface Pair { key: string; value: number; node: number }

// Map: (word, 1) per word; with a combiner each node first adds up its own pairs, (word, count) once per word.
export function mapPhase(docs: string[][], combiner: boolean): Pair[][] {
  return docs.map((words, node) => {
    if (!combiner) return words.map(key => ({ key, value: 1, node }));
    const out: Pair[] = [];
    for (const key of words) {
      const p = out.find(x => x.key === key);
      if (p) p.value += 1; else out.push({ key, value: 1, node });
    }
    return out;
  });
}

// Shuffle: every pair travels to the Reduce box of its key (boxes in the order their key first appears).
export function shuffle(mapped: Pair[][]): { key: string; pairs: Pair[] }[] {
  const boxes: { key: string; pairs: Pair[] }[] = [];
  for (const p of mapped.flat()) {
    let b = boxes.find(x => x.key === p.key);
    if (!b) boxes.push(b = { key: p.key, pairs: [] });
    b.pairs.push(p);
  }
  return boxes;
}

export const reduce = (boxes: { key: string; pairs: Pair[] }[]) => boxes.map(b => ({ key: b.key, total: b.pairs.reduce((s, p) => s + p.value, 0) }));
// The pairs that cross the network in the shuffle.
export const transported = (mapped: Pair[][]) => mapped.reduce((n, pairs) => n + pairs.length, 0);
