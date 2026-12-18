// The GROUP BY behind dataeng/sql-aggregation's group-steps demo (./sql-aggregation.tsx): the table sales, WHERE amount >= w,
// GROUP BY shop, HAVING COUNT(*) >= k and one aggregate per group. Apart so that the tests can check it against SQLite
// (../../sql-aggregation-demo.test.mjs). The shops are kept in Japanese (the data); shopName shows one in the page's language.

import type { Lang } from '../lang';

export interface Sale { id: number; shop: string; amount: number }
export const SALES: Sale[] = [
  { id: 1, shop: '新宿', amount: 1200 },
  { id: 2, shop: '渋谷', amount: 800 },
  { id: 3, shop: '新宿', amount: 500 },
  { id: 4, shop: '池袋', amount: 1500 },
  { id: 5, shop: '渋谷', amount: 300 },
  { id: 6, shop: '新宿', amount: 900 },
];

// The shops' names as the translated lesson writes them.
const SHOP_NAMES: Record<string, Record<Lang, string>> = {
  新宿: { ja: '新宿', en: 'Shinjuku', zh: '新宿' },
  渋谷: { ja: '渋谷', en: 'Shibuya', zh: '涩谷' },
  池袋: { ja: '池袋', en: 'Ikebukuro', zh: '池袋' },
};
export const shopName = (shop: string, lang: Lang = 'ja') => SHOP_NAMES[shop]?.[lang] ?? shop;

export type Agg = 'COUNT' | 'SUM' | 'AVG' | 'MAX' | 'MIN';
export const AGGS: Agg[] = ['COUNT', 'SUM', 'AVG', 'MAX', 'MIN'];
export const aggText = (agg: Agg) => (agg === 'COUNT' ? 'COUNT(*)' : `${agg}(amount)`);

// One aggregate over a group's amounts (NULL, as in SQL, for SUM/AVG/MAX/MIN of no rows).
export function aggregate(agg: Agg, amounts: number[]): number | null {
  if (agg === 'COUNT') return amounts.length;
  if (amounts.length === 0) return null;
  if (agg === 'SUM') return amounts.reduce((a, b) => a + b, 0);
  if (agg === 'AVG') return amounts.reduce((a, b) => a + b, 0) / amounts.length;
  return agg === 'MAX' ? Math.max(...amounts) : Math.min(...amounts);
}
// AVG with one decimal (新宿: 866.7), the others as integers.
export function aggShow(agg: Agg, v: number | null) {
  if (v === null) return 'NULL';
  return agg === 'AVG' ? (Math.round(v * 10) / 10).toFixed(1) : String(v);
}

export interface Group { shop: string; rows: Sale[]; count: number; value: number | null; kept: boolean }
export interface Grouped {
  rows: { sale: Sale; kept: boolean }[]; // kept: passes WHERE
  groups: Group[]; // in the order their shop first appears; kept: passes HAVING
  result: Group[];
}

export function groupSales(agg: Agg, minAmount = 0, minCount = 1): Grouped {
  const rows = SALES.map(sale => ({ sale, kept: sale.amount >= minAmount }));
  const groups: Group[] = [];
  for (const { sale, kept } of rows) {
    if (!kept) continue;
    let g = groups.find(x => x.shop === sale.shop);
    if (!g) groups.push(g = { shop: sale.shop, rows: [], count: 0, value: null, kept: true });
    g.rows.push(sale);
  }
  for (const g of groups) {
    g.count = g.rows.length;
    g.value = aggregate(agg, g.rows.map(r => r.amount));
    g.kept = g.count >= minCount;
  }
  return { rows, groups, result: groups.filter(g => g.kept) };
}

export function sqlText(agg: Agg, having: { minAmount: number; minCount: number } | null) {
  if (!having) return `SELECT shop, ${aggText(agg)} FROM sales GROUP BY shop;`;
  return `SELECT shop, ${aggText(agg)} FROM sales WHERE amount >= ${having.minAmount} GROUP BY shop HAVING COUNT(*) >= ${having.minCount};`;
}
