// The SELECT statement behind dataeng/sql-basics' query-builder demo (./sql-basics.tsx): the tables items and staff, WHERE
// with up to three conditions in SQL's three-valued logic (TRUE / FALSE / UNKNOWN), ORDER BY and LIMIT. Apart so that the
// tests can check it against SQLite (../../sql-basics-demo.test.mjs).
// The tables are written in Japanese (ITEMS, STAFF); in English and Chinese their words are the translated lesson's
// (tablesFor, presets), and the query runs on those, so that its SQL, values and sort order are the page's own.

import type { Lang } from '../lang';

export type Value = number | string | null;
export type TV = 'T' | 'F' | 'U';
export type Op = '=' | '<>' | '<' | '<=' | '>' | '>=' | 'IS NULL' | 'IS NOT NULL';
export type TableName = 'items' | 'staff';
export type Row = Record<string, Value>;

export interface Table { name: TableName; columns: string[]; rows: Row[]; values: Record<string, Value[]> }

export const ITEMS: Table = {
  name: 'items',
  columns: ['id', 'name', 'category', 'price'],
  rows: [
    { id: 1, name: 'りんご', category: '果物', price: 150 },
    { id: 2, name: 'にんじん', category: '野菜', price: 80 },
    { id: 3, name: 'バナナ', category: '果物', price: 90 },
    { id: 4, name: 'メロン', category: '果物', price: 980 },
    { id: 5, name: 'たまねぎ', category: '野菜', price: 60 },
    { id: 6, name: 'かぼちゃ', category: '野菜', price: 300 },
    { id: 7, name: 'お茶', category: '飲料', price: 90 },
  ],
  // The values a condition offers for each column (NULL is offered for every column).
  values: {
    id: [1, 2, 3, 4, 5, 6, 7, null],
    name: ['りんご', 'にんじん', 'バナナ', 'メロン', 'たまねぎ', 'かぼちゃ', 'お茶', null],
    category: ['野菜', '果物', '飲料', null],
    price: [0, 60, 80, 90, 100, 150, 300, 500, 980, 1000, null],
  },
};

export const STAFF: Table = {
  name: 'staff',
  columns: ['id', 'name', 'branch'],
  rows: [
    { id: 1, name: '原', branch: '札幌' },
    { id: 2, name: '森', branch: null },
    { id: 3, name: '林', branch: '福岡' },
    { id: 4, name: '堀', branch: '札幌' },
    { id: 5, name: '辻', branch: '仙台' },
  ],
  values: {
    id: [1, 2, 3, 4, 5, null],
    name: ['原', '森', '林', '堀', '辻', null],
    branch: ['札幌', '福岡', '仙台', null],
  },
};

export const TABLES: Record<TableName, Table> = { items: ITEMS, staff: STAFF };

// The tables' words as the translated lesson writes them.
const WORDS: Record<string, Record<Lang, string>> = {
  りんご: { ja: 'りんご', en: 'apple', zh: '苹果' },
  にんじん: { ja: 'にんじん', en: 'carrot', zh: '胡萝卜' },
  バナナ: { ja: 'バナナ', en: 'banana', zh: '香蕉' },
  メロン: { ja: 'メロン', en: 'melon', zh: '哈密瓜' },
  たまねぎ: { ja: 'たまねぎ', en: 'onion', zh: '洋葱' },
  かぼちゃ: { ja: 'かぼちゃ', en: 'pumpkin', zh: '南瓜' },
  お茶: { ja: 'お茶', en: 'tea', zh: '茶' },
  果物: { ja: '果物', en: 'fruit', zh: '水果' },
  野菜: { ja: '野菜', en: 'vegetable', zh: '蔬菜' },
  飲料: { ja: '飲料', en: 'drink', zh: '饮料' },
  原: { ja: '原', en: 'Hara', zh: '原' },
  森: { ja: '森', en: 'Mori', zh: '森' },
  林: { ja: '林', en: 'Hayashi', zh: '林' },
  堀: { ja: '堀', en: 'Hori', zh: '堀' },
  辻: { ja: '辻', en: 'Tsuji', zh: '辻' },
  札幌: { ja: '札幌', en: 'Sapporo', zh: '札幌' },
  福岡: { ja: '福岡', en: 'Fukuoka', zh: '福冈' },
  仙台: { ja: '仙台', en: 'Sendai', zh: '仙台' },
};
// A value of the Japanese tables in the page's language (numbers, NULL and unknown text as they are).
export const word = (v: Value, lang: Lang = 'ja'): Value => (typeof v === 'string' ? WORDS[v]?.[lang] ?? v : v);

const translateTable = (t: Table, lang: Lang): Table => ({
  ...t,
  rows: t.rows.map(row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, word(v, lang)]))),
  values: Object.fromEntries(Object.entries(t.values).map(([k, vs]) => [k, vs.map(v => word(v, lang))])),
});
const TABLES_BY_LANG: Record<Lang, Record<TableName, Table>> = {
  ja: TABLES,
  en: { items: translateTable(ITEMS, 'en'), staff: translateTable(STAFF, 'en') },
  zh: { items: translateTable(ITEMS, 'zh'), staff: translateTable(STAFF, 'zh') },
};
export const tablesFor = (lang: Lang = 'ja') => TABLES_BY_LANG[lang];
export const OPS: Op[] = ['=', '<>', '<', '<=', '>', '>=', 'IS NULL', 'IS NOT NULL'];

export interface Cond { col: string; op: Op; value: Value }
export interface Query {
  table: TableName;
  columns: string[] | '*';
  conds: Cond[]; // 0 to 3
  join: 'AND' | 'OR'; // between condition 1 and 2; condition 3 is always joined with AND
  paren: boolean; // (condition 1 OR condition 2): only when join is OR
  orderBy: { col: string; dir: 'ASC' | 'DESC' } | null;
  limit: number | null;
}

export const and3 = (a: TV, b: TV): TV => (a === 'F' || b === 'F' ? 'F' : a === 'U' || b === 'U' ? 'U' : 'T');
export const or3 = (a: TV, b: TV): TV => (a === 'T' || b === 'T' ? 'T' : a === 'U' || b === 'U' ? 'U' : 'F');

// SQLite's order of values: NULL first, then numbers, then text (by code point).
export function compareValues(a: Value, b: Value): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

// One condition on one row: a comparison with NULL on either side is UNKNOWN.
export function evalCond(row: Row, cond: Cond): TV {
  const x = row[cond.col] ?? null;
  if (cond.op === 'IS NULL') return x === null ? 'T' : 'F';
  if (cond.op === 'IS NOT NULL') return x === null ? 'F' : 'T';
  if (x === null || cond.value === null) return 'U';
  const d = compareValues(x, cond.value);
  const ok = cond.op === '=' ? d === 0 : cond.op === '<>' ? d !== 0 : cond.op === '<' ? d < 0 : cond.op === '<=' ? d <= 0 : cond.op === '>' ? d > 0 : d >= 0;
  return ok ? 'T' : 'F';
}

// How the conditions bind: AND before OR, unless condition 1 OR condition 2 is in parentheses.
export type Node = { kind: 'atom'; i: number } | { kind: 'and' | 'or'; kids: Node[] };
export function conditionTree(n: number, join: 'AND' | 'OR', paren: boolean): Node | null {
  const atom = (i: number): Node => ({ kind: 'atom', i });
  if (n <= 0) return null;
  if (n === 1) return atom(0);
  if (n === 2) return { kind: join === 'AND' ? 'and' : 'or', kids: [atom(0), atom(1)] };
  if (join === 'AND') return { kind: 'and', kids: [atom(0), atom(1), atom(2)] };
  if (paren) return { kind: 'and', kids: [{ kind: 'or', kids: [atom(0), atom(1)] }, atom(2)] };
  return { kind: 'or', kids: [atom(0), { kind: 'and', kids: [atom(1), atom(2)] }] };
}

export function evalNode(node: Node, vals: TV[]): TV {
  if (node.kind === 'atom') return vals[node.i];
  const kids = node.kids.map(kid => evalNode(kid, vals));
  return kids.reduce(node.kind === 'and' ? and3 : or3);
}

// The conditions that keep a row out (the node is not TRUE): in an AND, the FALSE parts (or, when none, the UNKNOWN ones);
// in an OR, every part.
export function explain(node: Node, vals: TV[]): number[] {
  if (evalNode(node, vals) === 'T') return [];
  if (node.kind === 'atom') return [node.i];
  let kids = node.kids;
  if (node.kind === 'and') {
    const falseKids = kids.filter(kid => evalNode(kid, vals) === 'F');
    kids = falseKids.length ? falseKids : kids.filter(kid => evalNode(kid, vals) === 'U');
  }
  return [...new Set(kids.flatMap(kid => explain(kid, vals)))].sort((a, b) => a - b);
}

export const literal = (v: Value) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v}'`);
export const condText = (c: Cond) => (c.op === 'IS NULL' || c.op === 'IS NOT NULL' ? `${c.col} ${c.op}` : `${c.col} ${c.op} ${literal(c.value)}`);
export const parenActive = (q: Pick<Query, 'conds' | 'join' | 'paren'>) => q.paren && q.join === 'OR' && q.conds.length >= 2;

export function whereText(q: Query): string {
  const t = q.conds.map(condText);
  if (t.length === 0) return '';
  if (t.length === 1) return t[0];
  const first = parenActive(q) ? `(${t[0]} OR ${t[1]})` : `${t[0]} ${q.join} ${t[1]}`;
  return t.length === 2 ? first : `${first} AND ${t[2]}`;
}

export const selectedColumns = (q: Pick<Query, 'table' | 'columns'>) => (q.columns === '*' ? TABLES[q.table].columns : q.columns);

export function sqlText(q: Query): string {
  const where = whereText(q);
  return `SELECT ${q.columns === '*' ? '*' : q.columns.join(', ')} FROM ${q.table}`
    + (where ? ` WHERE ${where}` : '')
    + (q.orderBy ? ` ORDER BY ${q.orderBy.col}${q.orderBy.dir === 'DESC' ? ' DESC' : ''}` : '')
    + (q.limit !== null ? ` LIMIT ${q.limit}` : '') + ';';
}

export interface RowResult {
  row: Row;
  index: number; // its place in the table
  status: 'in' | 'out' | 'limit'; // in the result, kept out by WHERE, or cut by LIMIT
  value: TV | null; // WHERE's value (null: no WHERE)
  vals: TV[]; // each condition's value
  reasons: { i: number; tv: TV }[]; // the conditions that keep it out
}
export interface QueryResult {
  shown: RowResult[]; // the result in its order, then the rows left out (in the table's order)
  result: RowResult[];
  ties: boolean; // ORDER BY: rows of the result with the same value (their order is not guaranteed)
}

// The query on the tables in this language (its values are that language's too).
export function runQuery(q: Query, lang: Lang = 'ja'): QueryResult {
  const table = tablesFor(lang)[q.table];
  const tree = conditionTree(q.conds.length, q.join, parenActive(q));
  const all: RowResult[] = table.rows.map((row, index) => {
    const vals = q.conds.map(c => evalCond(row, c));
    const value = tree ? evalNode(tree, vals) : null;
    const reasons = tree && value !== 'T' ? explain(tree, vals).map(i => ({ i, tv: vals[i] })) : [];
    return { row, index, status: value === null || value === 'T' ? 'in' : 'out', value, vals, reasons };
  });
  let kept = all.filter(r => r.status === 'in');
  let ties = false;
  if (q.orderBy) {
    const { col, dir } = q.orderBy, sign = dir === 'DESC' ? -1 : 1;
    kept = [...kept].sort((a, b) => sign * compareValues(a.row[col] ?? null, b.row[col] ?? null) || a.index - b.index);
    ties = kept.some((r, i) => i > 0 && compareValues(r.row[col] ?? null, kept[i - 1].row[col] ?? null) === 0);
  }
  const limit = q.limit === null ? kept.length : Math.max(0, Math.floor(q.limit));
  const result = kept.slice(0, limit);
  const cut = kept.slice(limit).map(r => ({ ...r, status: 'limit' as const }));
  const out = all.filter(r => r.status === 'out');
  // Without ORDER BY the table's order is kept, with the rows left out in their places.
  const shown = q.orderBy ? [...result, ...cut, ...out] : [...result, ...cut, ...out].sort((a, b) => a.index - b.index);
  return { shown, result, ties };
}

export interface Preset { key: string; label: string; query: Query }
const base = { conds: [], join: 'AND', paren: false, orderBy: null, limit: null } satisfies Partial<Query>;
const PRESETS_JA: Preset[] = [
  { key: 'start', label: '条件なし', query: { ...base, table: 'items', columns: ['name', 'price'] } },
  {
    key: 'fruit', label: '100円以上の果物を高い順に', query: {
      ...base, table: 'items', columns: ['name', 'price'], conds: [{ col: 'category', op: '=', value: '果物' }, { col: 'price', op: '>=', value: 100 }],
      orderBy: { col: 'price', dir: 'DESC' },
    },
  },
  {
    key: 'andor', label: 'AND と OR の順番', query: {
      ...base, table: 'items', columns: ['name', 'category', 'price'], join: 'OR',
      conds: [{ col: 'category', op: '=', value: '野菜' }, { col: 'category', op: '=', value: '果物' }, { col: 'price', op: '>=', value: 500 }],
    },
  },
  { key: 'eqnull', label: 'branch = NULL（0行）', query: { ...base, table: 'staff', columns: ['name', 'branch'], conds: [{ col: 'branch', op: '=', value: null }] } },
  { key: 'isnull', label: 'branch IS NULL（森の1行）', query: { ...base, table: 'staff', columns: ['name', 'branch'], conds: [{ col: 'branch', op: 'IS NULL', value: null }] } },
  { key: 'ne', label: "branch <> '札幌'（2行）", query: { ...base, table: 'staff', columns: ['name', 'branch'], conds: [{ col: 'branch', op: '<>', value: '札幌' }] } },
];
type PresetKey = 'start' | 'fruit' | 'andor' | 'eqnull' | 'isnull' | 'ne';
const PRESET_LABELS: Record<'en' | 'zh', Record<PresetKey, string>> = {
  en: {
    start: 'No conditions', fruit: 'Fruit costing 100 yen or more, most expensive first', andor: 'The order of AND and OR',
    eqnull: 'branch = NULL (0 rows)', isnull: "branch IS NULL (Mori's 1 row)", ne: "branch <> 'Sapporo' (2 rows)",
  },
  zh: {
    start: '无条件', fruit: '100 日元以上的水果，按价格从高到低', andor: 'AND 与 OR 的顺序',
    eqnull: 'branch = NULL（0 行）', isnull: 'branch IS NULL（森这 1 行）', ne: "branch <> '札幌'（2 行）",
  },
};
// A query with its values in this language.
export const localizeQuery = (q: Query, lang: Lang): Query => ({ ...q, conds: q.conds.map(c => ({ ...c, value: word(c.value, lang) })) });
const PRESETS_BY_LANG: Record<Lang, Preset[]> = {
  ja: PRESETS_JA,
  en: PRESETS_JA.map(p => ({ key: p.key, label: PRESET_LABELS.en[p.key as PresetKey], query: localizeQuery(p.query, 'en') })),
  zh: PRESETS_JA.map(p => ({ key: p.key, label: PRESET_LABELS.zh[p.key as PresetKey], query: localizeQuery(p.query, 'zh') })),
};
// The presets in the page's language (labels and the queries' values).
export const presets = (lang: Lang = 'ja') => PRESETS_BY_LANG[lang];
export const PRESETS = PRESETS_JA;
