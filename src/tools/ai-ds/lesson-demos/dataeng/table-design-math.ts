// The tables behind dataeng/table-design's demos (./table-design.tsx): normalize splits the order slip into the 2nd and 3rd
// normal forms (projections without duplicates, joined back by their common columns); insert-tester runs INSERT statements
// against members' constraints. Apart so that the tests can check them against SQLite (../../table-design-demo.test.mjs).
// The data is kept in Japanese; tableName and cellText show it, and the texts come, in the page's language (Japanese by default).

import type { Lang } from '../lang';

export type Cell = number | string | null;
export type Row = Record<string, Cell>;

// ---- normalize ----
export const SLIP_COLUMNS = ['oid', 'odate', 'cid', 'cname', 'code', 'pname', 'qty'];
export const SLIP: Row[] = [
  { oid: 1, odate: '2026-04-01', cid: 'C1', cname: '青木', code: 'P1', pname: 'ペン', qty: 3 },
  { oid: 1, odate: '2026-04-01', cid: 'C1', cname: '青木', code: 'P2', pname: 'ノート', qty: 1 },
  { oid: 2, odate: '2026-04-03', cid: 'C2', cname: '石井', code: 'P1', pname: 'ペン', qty: 5 },
  { oid: 3, odate: '2026-04-05', cid: 'C1', cname: '青木', code: 'P2', pname: 'ノート', qty: 2 },
];

export interface Relation { name: string; columns: string[]; key: string[]; fks: { col: string; to: string }[]; rows: Row[] }

// The rows of SLIP on these columns, each once.
export function project(rows: Row[], columns: string[]): Row[] {
  const seen = new Set<string>(), out: Row[] = [];
  for (const row of rows) {
    const r: Row = Object.fromEntries(columns.map(c => [c, row[c] ?? null]));
    const k = JSON.stringify(columns.map(c => r[c]));
    if (!seen.has(k)) { seen.add(k); out.push(r); }
  }
  return out;
}

const rel = (name: string, columns: string[], key: string[], fks: { col: string; to: string }[] = []): Relation =>
  ({ name, columns, key, fks, rows: project(SLIP, columns) });

// Stage 0: the slip as one table; 1: 2nd normal form; 2: 3rd normal form.
export function schema(stage: number): Relation[] {
  if (stage <= 0) return [rel('伝票', SLIP_COLUMNS, ['oid', 'code'])];
  const goods = rel('商品', ['code', 'pname'], ['code']);
  const lines = rel('明細', ['oid', 'code', 'qty'], ['oid', 'code'], [{ col: 'oid', to: '注文' }, { col: 'code', to: '商品' }]);
  if (stage === 1) return [rel('注文', ['oid', 'odate', 'cid', 'cname'], ['oid']), goods, lines];
  return [rel('注文', ['oid', 'odate', 'cid'], ['oid'], [{ col: 'cid', to: '顧客' }]), rel('顧客', ['cid', 'cname'], ['cid']), goods, lines];
}

// How many rows hold the name to fix: rows of the tables with nameCol whose keyCol is keyVal.
export function rowsToFix(rels: Relation[], nameCol: string, keyCol: string, keyVal: Cell) {
  return rels.filter(r => r.columns.includes(nameCol)).reduce((n, r) => n + r.rows.filter(row => row[keyCol] === keyVal).length, 0);
}

// The tables' names and the slip's words as the translated lesson writes them (anything else is shown as it is).
const TABLE_NAMES: Record<string, Record<Lang, string>> = {
  伝票: { ja: '伝票', en: 'order slip', zh: '单据' },
  注文: { ja: '注文', en: 'orders', zh: '订单' },
  顧客: { ja: '顧客', en: 'customers', zh: '顾客' },
  商品: { ja: '商品', en: 'products', zh: '商品' },
  明細: { ja: '明細', en: 'line items', zh: '明细' },
};
export const tableName = (name: string, lang: Lang = 'ja') => TABLE_NAMES[name]?.[lang] ?? name;
const WORDS: Record<string, Record<Lang, string>> = {
  青木: { ja: '青木', en: 'Aoki', zh: '青木' },
  石井: { ja: '石井', en: 'Ishii', zh: '石井' },
  ペン: { ja: 'ペン', en: 'pen', zh: '笔' },
  ノート: { ja: 'ノート', en: 'notebook', zh: '笔记本' },
};
export const cellText = (v: Cell, lang: Lang = 'ja'): Cell => (typeof v === 'string' ? WORDS[v]?.[lang] ?? v : v);

// The tables joined back on their common columns, in the slip's columns, sorted by (oid, code).
export function joinBack(rels: Relation[]): Row[] {
  let rows: Row[] = [{}];
  let cols: string[] = [];
  for (const r of rels) {
    const common = r.columns.filter(c => cols.includes(c));
    rows = rows.flatMap(a => r.rows.filter(b => common.every(c => a[c] === b[c])).map(b => ({ ...a, ...b })));
    cols = [...new Set([...cols, ...r.columns])];
  }
  return project(rows, SLIP_COLUMNS).sort((a, b) => Number(a.oid) - Number(b.oid) || String(a.code).localeCompare(String(b.code)));
}

// The four arrows of the slip. cid → cname is itself a plain (direct) functional dependency; what is transitive is
// oid → cid → cname, the key reaching cname through cid, which is not a key: `via` names the key it comes from.
export interface Dependency { from: string[]; to: string[]; kind: 'partial' | 'transitive' | 'full'; splitAt: number; via?: string[] }
export const DEPENDENCIES: Dependency[] = [
  { from: ['oid'], to: ['odate', 'cid'], kind: 'partial', splitAt: 1 },
  { from: ['cid'], to: ['cname'], kind: 'transitive', splitAt: 2, via: ['oid'] },
  { from: ['code'], to: ['pname'], kind: 'partial', splitAt: 1 },
  { from: ['oid', 'code'], to: ['qty'], kind: 'full', splitAt: 0 },
];

const cols = (c: string[]) => (c.length > 1 ? `(${c.join(', ')})` : c[0]);
const DEP_TEXT = {
  ja: {
    partial: (from: string) => `部分関数従属（主キー (oid, code) の一部 ${from} だけで決まる）`,
    full: '主キー全体で決まる',
    transitive: (from: string, chain: string) => `主キーでない ${from} で決まる（${chain} が推移的関数従属）`,
  },
  en: {
    partial: (from: string) => `partial functional dependency (determined by just ${from}, part of the primary key (oid, code))`,
    full: 'determined by the whole primary key',
    transitive: (from: string, chain: string) => `determined by ${from}, which is not the primary key (${chain} is a transitive functional dependency)`,
  },
  zh: {
    partial: (from: string) => `部分函数依赖（只由主键 (oid, code) 的一部分 ${from} 决定）`,
    full: '由整个主键决定',
    transitive: (from: string, chain: string) => `由非主键的 ${from} 决定（${chain} 是传递函数依赖）`,
  },
} satisfies Record<Lang, { partial: (from: string) => string; full: string; transitive: (from: string, chain: string) => string }>;

// One arrow as listed: the arrow, and what it is.
export function dependencyText(d: Dependency, lang: Lang = 'ja') {
  const t = DEP_TEXT[lang];
  const arrow = `${cols(d.from)} → ${d.to.join(', ')}`;
  if (d.kind === 'partial') return { arrow, what: t.partial(cols(d.from)) };
  if (d.kind === 'full') return { arrow, what: t.full };
  const chain = `${cols(d.via ?? [])} → ${cols(d.from)} → ${d.to.join(', ')}`;
  return { arrow, what: t.transitive(cols(d.from), chain) };
}

// The slip's column names in the lesson's words.
export const COLUMN_NAMES: Record<string, string> = {
  oid: '注文番号', odate: '注文日', cid: '顧客番号', cname: '顧客名', code: '商品コード', pname: '商品名', qty: '数量',
};
const COLUMN_NAMES_EN: Record<string, string> = {
  oid: 'order number', odate: 'order date', cid: 'customer number', cname: 'customer name', code: 'product code', pname: 'product name', qty: 'quantity',
};
const COLUMN_NAMES_ZH: Record<string, string> = {
  oid: '订单编号', odate: '订单日期', cid: '顾客编号', cname: '顾客名', code: '商品代码', pname: '商品名', qty: '数量',
};
export const columnName = (col: string, lang: Lang = 'ja') => ({ ja: COLUMN_NAMES, en: COLUMN_NAMES_EN, zh: COLUMN_NAMES_ZH }[lang][col] ?? col);

// ---- insert-tester ----
export interface Member { id: number; email: string | null; age: number | null; plan: string | null }
export const MEMBERS_DDL = "CREATE TABLE members (id INTEGER PRIMARY KEY, email VARCHAR(100) NOT NULL UNIQUE, age INTEGER CHECK (age >= 0), plan VARCHAR(20) DEFAULT 'free');";
export const MEMBERS: Member[] = [{ id: 1, email: 'aoki@example.com', age: 30, plan: 'pro' }];

export interface Insert { label: Record<Lang, string>; values: { id: number; email: string | null; age: number | null; plan?: string } }
export const INSERTS: Insert[] = [
  { label: { ja: '新しい id と email', en: 'A new id and email', zh: '新的 id 和 email' }, values: { id: 2, email: 'ito@example.com', age: 25, plan: 'free' } },
  { label: { ja: 'id 1 をもう一度', en: 'id 1 again', zh: '再次使用 id 1' }, values: { id: 1, email: 'ueda@example.com', age: 41, plan: 'free' } },
  { label: { ja: 'email が NULL', en: 'email is NULL', zh: 'email 为 NULL' }, values: { id: 3, email: null, age: 22, plan: 'pro' } },
  { label: { ja: 'email が重複', en: 'Duplicate email', zh: 'email 重复' }, values: { id: 4, email: 'aoki@example.com', age: 35, plan: 'free' } },
  { label: { ja: 'age が −3', en: 'age is −3', zh: 'age 为 −3' }, values: { id: 5, email: 'kato@example.com', age: -3, plan: 'free' } },
  { label: { ja: 'age が NULL', en: 'age is NULL', zh: 'age 为 NULL' }, values: { id: 6, email: 'sato@example.com', age: null, plan: 'pro' } },
  { label: { ja: 'plan を省く', en: 'Leave out plan', zh: '省略 plan' }, values: { id: 7, email: 'endo@example.com', age: 28 } },
];

const lit = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v}'`);
export function insertSql(ins: Insert) {
  const cols = Object.keys(ins.values) as (keyof Insert['values'])[];
  return `INSERT INTO members (${cols.join(', ')}) VALUES (${cols.map(c => lit(ins.values[c] ?? null)).join(', ')});`;
}

export type Outcome =
  | { ok: true; row: Member; note: string | null }
  | { ok: false; constraint: 'PRIMARY KEY' | 'NOT NULL' | 'UNIQUE' | 'CHECK'; message: string };

const INSERT_TEXT = {
  ja: {
    notNull: 'NOT NULL 制約に違反：email に NULL は入れられません',
    check: (age: string) => `CHECK 制約に違反：age >= 0 が偽です（age = ${age}）`,
    primaryKey: (id: number) => `PRIMARY KEY 制約に違反：id ${id} はすでにあります（主キーは重複できません）`,
    unique: (email: string) => `UNIQUE 制約に違反：email '${email}' はすでにあります`,
    ageNull: 'age は NULL：age >= 0 は UNKNOWN で、偽ではないので CHECK は拒みません。',
    planDefault: "plan を省いたので、DEFAULT の 'free' が入りました。",
  },
  en: {
    notNull: 'NOT NULL constraint violated: email cannot be NULL',
    check: (age: string) => `CHECK constraint violated: age >= 0 is false (age = ${age})`,
    primaryKey: (id: number) => `PRIMARY KEY constraint violated: id ${id} already exists (the primary key can't repeat)`,
    unique: (email: string) => `UNIQUE constraint violated: email '${email}' already exists`,
    ageNull: "age is NULL: age >= 0 is UNKNOWN, not false, so CHECK doesn't reject it.",
    planDefault: "plan was left out, so the DEFAULT 'free' went in.",
  },
  zh: {
    notNull: '违反 NOT NULL 约束：email 不能放入 NULL',
    check: (age: string) => `违反 CHECK 约束：age >= 0 为假（age = ${age}）`,
    primaryKey: (id: number) => `违反 PRIMARY KEY 约束：id ${id} 已经存在（主键不能重复）`,
    unique: (email: string) => `违反 UNIQUE 约束：email '${email}' 已经存在`,
    ageNull: 'age 为 NULL：age >= 0 是 UNKNOWN，不是假，所以 CHECK 不会拒绝。',
    planDefault: "省略了 plan，所以放入了 DEFAULT 的 'free'。",
  },
} satisfies Record<Lang, {
  notNull: string; check: (age: string) => string; primaryKey: (id: number) => string; unique: (email: string) => string; ageNull: string; planDefault: string;
}>;

// One INSERT against the table as it starts (MEMBERS).
export function tryInsert(ins: Insert, table: Member[] = MEMBERS, lang: Lang = 'ja'): Outcome {
  const t = INSERT_TEXT[lang];
  const row: Member = { id: ins.values.id, email: ins.values.email, age: ins.values.age, plan: 'plan' in ins.values ? ins.values.plan ?? null : 'free' };
  if (row.email === null) return { ok: false, constraint: 'NOT NULL', message: t.notNull };
  if (row.age !== null && !(row.age >= 0)) return { ok: false, constraint: 'CHECK', message: t.check(String(row.age).replace('-', '−')) };
  if (table.some(m => m.id === row.id)) return { ok: false, constraint: 'PRIMARY KEY', message: t.primaryKey(row.id) };
  if (table.some(m => m.email === row.email)) return { ok: false, constraint: 'UNIQUE', message: t.unique(row.email) };
  const note = row.age === null ? t.ageNull : !('plan' in ins.values) ? t.planDefault : null;
  return { ok: true, row, note };
}
