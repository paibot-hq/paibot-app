// The tables behind dataeng/table-design's demos (./table-design.tsx): normalize splits the order slip into the 2nd and 3rd
// normal forms (projections without duplicates, joined back by their common columns); insert-tester runs INSERT statements
// against members' constraints. Apart so that the tests can check them against SQLite (../../table-design-demo.test.mjs).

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
// One arrow as listed: the arrow, and what it is.
export function dependencyText(d: Dependency) {
  const arrow = `${cols(d.from)} → ${d.to.join(', ')}`;
  if (d.kind === 'partial') return { arrow, what: `部分関数従属（主キー (oid, code) の一部 ${cols(d.from)} だけで決まる）` };
  if (d.kind === 'full') return { arrow, what: '主キー全体で決まる' };
  const chain = `${cols(d.via ?? [])} → ${cols(d.from)} → ${d.to.join(', ')}`;
  return { arrow, what: `主キーでない ${cols(d.from)} で決まる（${chain} が推移的関数従属）` };
}

// The slip's column names in the lesson's words.
export const COLUMN_NAMES: Record<string, string> = {
  oid: '注文番号', odate: '注文日', cid: '顧客番号', cname: '顧客名', code: '商品コード', pname: '商品名', qty: '数量',
};

// ---- insert-tester ----
export interface Member { id: number; email: string | null; age: number | null; plan: string | null }
export const MEMBERS_DDL = "CREATE TABLE members (id INTEGER PRIMARY KEY, email VARCHAR(100) NOT NULL UNIQUE, age INTEGER CHECK (age >= 0), plan VARCHAR(20) DEFAULT 'free');";
export const MEMBERS: Member[] = [{ id: 1, email: 'aoki@example.com', age: 30, plan: 'pro' }];

export interface Insert { label: string; values: { id: number; email: string | null; age: number | null; plan?: string } }
export const INSERTS: Insert[] = [
  { label: '新しい id と email', values: { id: 2, email: 'ito@example.com', age: 25, plan: 'free' } },
  { label: 'id 1 をもう一度', values: { id: 1, email: 'ueda@example.com', age: 41, plan: 'free' } },
  { label: 'email が NULL', values: { id: 3, email: null, age: 22, plan: 'pro' } },
  { label: 'email が重複', values: { id: 4, email: 'aoki@example.com', age: 35, plan: 'free' } },
  { label: 'age が −3', values: { id: 5, email: 'kato@example.com', age: -3, plan: 'free' } },
  { label: 'age が NULL', values: { id: 6, email: 'sato@example.com', age: null, plan: 'pro' } },
  { label: 'plan を省く', values: { id: 7, email: 'endo@example.com', age: 28 } },
];

const lit = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v}'`);
export function insertSql(ins: Insert) {
  const cols = Object.keys(ins.values) as (keyof Insert['values'])[];
  return `INSERT INTO members (${cols.join(', ')}) VALUES (${cols.map(c => lit(ins.values[c] ?? null)).join(', ')});`;
}

export type Outcome =
  | { ok: true; row: Member; note: string | null }
  | { ok: false; constraint: 'PRIMARY KEY' | 'NOT NULL' | 'UNIQUE' | 'CHECK'; message: string };

// One INSERT against the table as it starts (MEMBERS).
export function tryInsert(ins: Insert, table: Member[] = MEMBERS): Outcome {
  const row: Member = { id: ins.values.id, email: ins.values.email, age: ins.values.age, plan: 'plan' in ins.values ? ins.values.plan ?? null : 'free' };
  if (row.email === null) return { ok: false, constraint: 'NOT NULL', message: 'NOT NULL 制約に違反：email に NULL は入れられません' };
  if (row.age !== null && !(row.age >= 0)) return { ok: false, constraint: 'CHECK', message: `CHECK 制約に違反：age >= 0 が偽です（age = ${String(row.age).replace('-', '−')}）` };
  if (table.some(m => m.id === row.id)) return { ok: false, constraint: 'PRIMARY KEY', message: `PRIMARY KEY 制約に違反：id ${row.id} はすでにあります（主キーは重複できません）` };
  if (table.some(m => m.email === row.email)) return { ok: false, constraint: 'UNIQUE', message: `UNIQUE 制約に違反：email '${row.email}' はすでにあります` };
  const note = row.age === null ? 'age は NULL：age >= 0 は UNKNOWN で、偽ではないので CHECK は拒みません。'
    : !('plan' in ins.values) ? "plan を省いたので、DEFAULT の 'free' が入りました。" : null;
  return { ok: true, row, note };
}
