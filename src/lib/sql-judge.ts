// Judges an SQL exercise (src/tools/programming): the learner's SQL and the reference answer each run on fresh databases, and the
// tables they give are compared by what is in them, so any way of writing it that gives the right rows is right. Column names, the
// order of the columns and (unless the exercise asks for one) the order of the rows do not matter. Each `setups` entry is a
// database: the first is the one on the page, the others hold different rows, so an answer that fits only the rows shown is found.
import type { CheckReport, CheckValue } from "./code-runner";

export type SqlCheck = {
  solution: string;
  setups: string[];
  // The exercise asks for an order: the columns of the reference answer (by position) that are sorted on. Rows equal in them may come either way.
  order?: number[];
  // For SQL that changes the database (INSERT, UPDATE, CREATE ...): a query run after it, whose rows are compared instead.
  probe?: string;
};

type Statement = { step(): boolean; get(): unknown[]; getColumnNames(): string[]; free(): boolean };
export type SqlDatabase = { exec(sql: string): unknown; iterateStatements(sql: string): Iterable<Statement>; close(): void };
export type Table = { columns: string[]; rows: unknown[][] };

const SHOWN = 20;
const key = (cell: unknown) => (cell === null || cell === undefined ? "null"
  : typeof cell === "number" ? `n:${Number(cell.toPrecision(9)) || 0}` : `s:${String(cell).normalize("NFC")}`);
const rowKey = (row: unknown[]) => JSON.stringify(row.map(key));

// The last table the SQL gives, or null when no statement gives one.
export function lastTable(db: SqlDatabase, sql: string): Table | null {
  let last: Table | null = null;
  for (const statement of db.iterateStatements(sql)) {
    const columns = statement.getColumnNames();
    const rows: unknown[][] = [];
    while (statement.step()) rows.push(statement.get());
    if (columns.length > 0) last = { columns, rows };
    statement.free();
  }
  return last;
}

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap(rest => Array.from({ length: n }, (_, at) => [...rest.slice(0, at), n - 1, ...rest.slice(at)]));
}

export function compareTables(want: Table, got: Table | null, order?: number[], columnsFixed = false): { ok: boolean; note?: string } {
  if (!got) return { ok: false, note: "結果の表が出ていません。SELECT で終わっているか確かめてください。" };
  if (got.columns.length !== want.columns.length) return { ok: false, note: `列の数が違います。正解は${want.columns.length}列、あなたの結果は${got.columns.length}列です。` };
  if (got.rows.length !== want.rows.length) return { ok: false, note: `行の数が違います。正解は${want.rows.length}行、あなたの結果は${got.rows.length}行です。` };
  const n = want.columns.length;
  const sorted = (rows: unknown[][]) => rows.map(rowKey).sort().join("\n");
  const wanted = sorted(want.rows);
  // The learner's columns may be in another order; beyond five columns, and for the rows of a `probe`, only the order asked for is tried.
  const orders = n <= 5 && !columnsFixed ? permutations(n) : [Array.from({ length: n }, (_, i) => i)];
  let sameRows = false;
  for (const columns of orders) {
    const rows = got.rows.map(row => columns.map(at => row[at]));
    if (sorted(rows) !== wanted) continue;
    sameRows = true;
    if (!order || rows.every((row, r) => order.every(at => key(row[at]) === key(want.rows[r][at])))) return { ok: true };
  }
  return { ok: false, note: sameRows ? "行の中身は合っています。並び順を見直してください。" : undefined };
}

const shown = (table: Table | null): CheckValue => (table ? { columns: table.columns, rows: table.rows.slice(0, SHOWN), total: table.rows.length } : { text: "（表が出ていません）" });

export function judgeSql(open: () => SqlDatabase, code: string, check: SqlCheck): CheckReport {
  const run = (setup: string, sql: string): Table | null => {
    const db = open();
    try {
      db.exec(setup);
      const table = lastTable(db, sql);
      return check.probe ? lastTable(db, check.probe) : table;
    } finally { db.close(); }
  };
  const items: CheckReport["items"] = [];
  let note: string | undefined;
  check.setups.forEach((setup, at) => {
    const label = at === 0 ? (check.probe ? "実行したあとの表" : "結果の表") : "中身を変えた表でも合うか";
    const want = run(setup, check.solution);
    try {
      const got = run(setup, code);
      const { ok, note: why } = compareTables(want!, got, check.order, check.probe !== undefined);
      if (!ok && !note) note = why ?? (at > 0 ? "ページの表では合っていますが、中身を変えた表では違う結果になりました。条件の書き方を見直してください。" : undefined);
      items.push({ label, ok, want: shown(want), got: shown(got) });
    } catch (error) {
      items.push({ label, ok: false, want: shown(want), got: { text: error instanceof Error ? error.message : String(error) } });
    }
  });
  // The tables with other rows are worth showing only when the one on the page is right.
  const list = items[0].ok ? items : items.slice(0, 1);
  return { ok: items.every(item => item.ok), items: list, note };
}
