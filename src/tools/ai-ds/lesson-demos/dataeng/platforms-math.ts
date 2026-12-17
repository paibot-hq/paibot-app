// The rules behind dataeng/platforms' demos (./platforms.tsx): where-to-store's cards and boxes, and mapreduce's word count
// (Map, shuffle, Reduce, with or without a combiner). Apart so that the tests can check them (../../platforms-demo.test.mjs).

// ---- where-to-store ----
export type Store = 'oltp' | 'dwh' | 'mart' | 'lake';
export const STORES: { key: Store; name: string; def: string }[] = [
  { key: 'oltp', name: '業務 DB（OLTP）', def: '日々の取引を1件ずつ、すばやく正確に記録・更新するデータベース' },
  { key: 'dwh', name: 'DWH', def: '複数の業務システムのデータを統合・整形し、時系列でためておく場所' },
  { key: 'mart', name: 'データマート', def: 'DWH から、特定の部門や用途に必要な部分を切り出したもの' },
  { key: 'lake', name: 'データレイク', def: 'ログ・画像・JSON などを加工せず、元の形式のままためておく場所（使い道が決まる前でもよい）' },
];
export const storeOf = (key: Store) => STORES.find(s => s.key === key)!;

export interface StoreCard { id: string; text: string; answer: Store }
// Shown in this order, so that no two cards of a box come together.
export const CARDS: StoreCard[] = [
  { id: 'register', text: 'レジで1件ずつ発生する販売記録', answer: 'oltp' },
  { id: 'five-years', text: '全店の5年分の売上を1か所に統合してためておく', answer: 'dwh' },
  { id: 'clicks', text: '使い道未定の Web のクリックログ（JSON）', answer: 'lake' },
  { id: 'sales-dept', text: 'DWH から営業部が使う商品別の月次売上だけを切り出した表', answer: 'mart' },
  { id: 'web-orders', text: 'ネットショップの注文の受付と在庫の引き当て', answer: 'oltp' },
  { id: 'images', text: '検品カメラの商品画像をそのまま保存', answer: 'lake' },
  { id: 'integrate', text: '複数の業務システムの顧客・売上を統合して時系列でためる', answer: 'dwh' },
  { id: 'kpi', text: 'DWH から経営会議用の KPI だけを切り出した表', answer: 'mart' },
];

export interface Placement { card: StoreCard; box: Store; correct: boolean }
export function place(card: StoreCard, box: Store): Placement { return { card, box, correct: card.answer === box }; }
// What a placement says: right, or the box's definition and the right box's.
export function feedback(p: Placement): string[] {
  if (p.correct) return [`正解：「${p.card.text}」は${storeOf(p.box).name}です。`];
  return [`不正解：「${p.card.text}」を${storeOf(p.box).name}に置きました。${storeOf(p.box).name}は「${storeOf(p.box).def}」です。`, `正しい箱は${storeOf(p.card.answer).name}：「${storeOf(p.card.answer).def}」です。`];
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
