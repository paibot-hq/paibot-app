// The joins behind dataeng/sql-joins' join-rows demo (./sql-joins.tsx): customers and orders joined on cid (INNER, LEFT,
// RIGHT, FULL OUTER), the cross product, and the condition o.amount >= 1000 written nowhere, in ON or in WHERE. Apart so
// that the tests can check it against SQLite (../../sql-joins-demo.test.mjs). The names are kept in Japanese (the data);
// customerName shows one in the page's language.

import type { Lang } from '../lang';

export interface Customer { cid: number; name: string }
export interface Order { oid: number; cid: number; amount: number }
export const CUSTOMERS: Customer[] = [{ cid: 1, name: '森田' }, { cid: 2, name: '金子' }, { cid: 3, name: '西村' }];
// The customers' names as the translated lesson writes them.
const NAMES: Record<string, Record<Lang, string>> = {
  森田: { ja: '森田', en: 'Morita', zh: '森田' },
  金子: { ja: '金子', en: 'Kaneko', zh: '金子' },
  西村: { ja: '西村', en: 'Nishimura', zh: '西村' },
};
export const customerName = (name: string, lang: Lang = 'ja') => NAMES[name]?.[lang] ?? name;
export const ORDERS: Order[] = [
  { oid: 201, cid: 1, amount: 1200 },
  { oid: 202, cid: 3, amount: 400 },
  { oid: 203, cid: 1, amount: 700 },
  { oid: 204, cid: 5, amount: 300 },
];
export const MIN_AMOUNT = 1000;

export type JoinKind = 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
export type CondPlace = 'none' | 'on' | 'where';
export const JOIN_SQL: Record<JoinKind, string> = { INNER: 'INNER JOIN', LEFT: 'LEFT JOIN', RIGHT: 'RIGHT JOIN', FULL: 'FULL OUTER JOIN' };

export interface JoinRow {
  c: Customer | null; // null: the customer side filled with NULL
  o: Order | null;
  kept: boolean; // false: removed by WHERE
  where: 'T' | 'F' | 'U' | null; // WHERE o.amount >= 1000 on this row (null: no WHERE)
}
export interface JoinResult {
  links: [number, number][]; // pairs (customer index, order index) that the ON condition joins
  rows: JoinRow[]; // the joined rows, customers' order first, then orders without a customer; WHERE's rejects included
  result: JoinRow[];
}

export function join(kind: JoinKind, place: CondPlace = 'none'): JoinResult {
  const on = (c: Customer, o: Order) => c.cid === o.cid && (place !== 'on' || o.amount >= MIN_AMOUNT);
  const links: [number, number][] = [];
  CUSTOMERS.forEach((c, i) => ORDERS.forEach((o, j) => { if (on(c, o)) links.push([i, j]); }));
  const rows: JoinRow[] = [];
  const keepLeft = kind === 'LEFT' || kind === 'FULL', keepRight = kind === 'RIGHT' || kind === 'FULL';
  CUSTOMERS.forEach((c, i) => {
    const mine = links.filter(l => l[0] === i);
    for (const [, j] of mine) rows.push({ c, o: ORDERS[j], kept: true, where: null });
    if (!mine.length && keepLeft) rows.push({ c, o: null, kept: true, where: null });
  });
  if (keepRight) ORDERS.forEach((o, j) => { if (!links.some(l => l[1] === j)) rows.push({ c: null, o, kept: true, where: null }); });
  if (place === 'where') for (const row of rows) {
    row.where = row.o === null ? 'U' : row.o.amount >= MIN_AMOUNT ? 'T' : 'F';
    row.kept = row.where === 'T';
  }
  return { links, rows, result: rows.filter(r => r.kept) };
}

// Every customer with every order (3 × 4 = 12), and whether c.cid = o.cid.
export function crossProduct() {
  return CUSTOMERS.flatMap((c, i) => ORDERS.map((o, j) => ({ i, j, c, o, match: c.cid === o.cid })));
}

export function sqlText(kind: JoinKind, place: CondPlace = 'none') {
  return `SELECT c.cid, c.name, o.oid, o.amount FROM customers c ${JOIN_SQL[kind]} orders o ON c.cid = o.cid`
    + (place === 'on' ? ` AND o.amount >= ${MIN_AMOUNT}` : '') + (place === 'where' ? ` WHERE o.amount >= ${MIN_AMOUNT}` : '') + ';';
}
