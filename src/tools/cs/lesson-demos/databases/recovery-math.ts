// The runs of the recovery and index demos (./recovery.tsx).

// recover: five transactions on a clock from 0 to END; `commit` null never finishes. The power goes out just after the hour `crash`.
export interface Tx { name: string; start: number; commit: number | null }
export const END = 14;
export const CHECKPOINT = 5;
export const TXS: readonly Tx[] = [
  { name: 'T1', start: 1, commit: 3 }, { name: 'T2', start: 2, commit: 7 }, { name: 'T3', start: 4, commit: 10 },
  { name: 'T4', start: 6, commit: null }, { name: 'T5', start: 9, commit: 12 },
];
export type Fate = 'none' | 'saved' | 'redo' | 'undo';   // not started yet; already in the data on disk; rolled forward; rolled back
export function fate(tx: Tx, crash: number, checkpoint: number | null): Fate {
  if (tx.start > crash) return 'none';
  if (tx.commit === null || tx.commit > crash) return 'undo';
  return checkpoint !== null && checkpoint <= crash && tx.commit < checkpoint ? 'saved' : 'redo';
}

// bplus: an index of twelve numbers. An inner node's key is the smallest number under the branch to its right.
export interface Page { id: string; keys: readonly number[]; children?: readonly string[] }
export const PAGES: readonly Page[] = [
  { id: 'root', keys: [30], children: ['i1', 'i2'] },
  { id: 'i1', keys: [12, 20], children: ['l1', 'l2', 'l3'] },
  { id: 'i2', keys: [41, 52], children: ['l4', 'l5', 'l6'] },
  { id: 'l1', keys: [5, 8] }, { id: 'l2', keys: [12, 15] }, { id: 'l3', keys: [20, 25] },
  { id: 'l4', keys: [30, 36] }, { id: 'l5', keys: [41, 47] }, { id: 'l6', keys: [52, 58] },
];
export const LEAVES = PAGES.filter(page => !page.children);
export const page = (id: string) => PAGES.find(p => p.id === id)!;
export type Query = { kind: 'one'; key: number } | { kind: 'range'; from: number; to: number };
export interface Look { id: string; hits: number[]; text: string }

const childFor = (p: Page, key: number) => p.children![p.keys.filter(k => k <= key).length];
// The pages read in order: down from the root, then, for a range, along the leaves.
export function search(query: Query): Look[] {
  const key = query.kind === 'one' ? query.key : query.from, looks: Look[] = [];
  let at = page('root');
  while (at.children) {
    const next = childFor(at, key), place = at.children.indexOf(next), last = at.keys.length;
    const why = place === 0 ? `${key} は ${at.keys[0]} より小さい` : place === last ? `${key} は ${at.keys[last - 1]} 以上` : `${key} は ${at.keys[place - 1]} 以上で ${at.keys[place]} より小さい`;
    looks.push({ id: at.id, hits: [], text: `${why}ので、${place === 0 ? 'いちばん左' : place === last ? 'いちばん右' : '真ん中'}の枝へ下ります。` });
    at = page(next);
  }
  if (query.kind === 'one') {
    const found = at.keys.includes(key);
    return [...looks, { id: at.id, hits: found ? [key] : [], text: found ? `葉に着きました。${key} の行の場所が、ここに書いてあります。` : `葉に着きましたが、${key} はありません。ほかの葉を見なくても「無い」と言えます。` }];
  }
  for (let n = LEAVES.indexOf(at); n < LEAVES.length; n++) {
    const hits = LEAVES[n].keys.filter(k => k >= query.from && k <= query.to), over = LEAVES[n].keys.some(k => k > query.to);
    const text = hits.length ? `${hits.join('、')} が見つかりました。` : '範囲に入る数はありません。';
    looks.push({ id: LEAVES[n].id, hits, text: text + (over ? `${query.to} を超える数が出たので、ここで終わりです。` : n + 1 < LEAVES.length ? '木を上り直さず、隣の葉へ進みます。' : 'いちばん右の葉まで来たので、終わりです。') });
    if (over) break;
  }
  return looks;
}
// Without an index: every page of the table, whatever is asked (twelve rows, two a page, in no order).
export const SCAN = LEAVES.length;
