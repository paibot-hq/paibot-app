import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  OPS, condText, parenActive, presets, runQuery, selectedColumns, sqlText, tablesFor, word,
  type Cond, type Op, type Query, type TableName, type TV, type Value,
} from './sql-basics-math';

// dataeng/sql-basics' demos. query-builder (step 0): choose the table, the columns, up to three WHERE conditions, ORDER BY
// and LIMIT; the SQL and its result change together, and the rows WHERE leaves out stay in grey with the reason. The controls
// come before the SQL and the result, so that the result growing or shrinking never moves the control in hand.
// query-builder-andor (step 2): the same, opened on "AND と OR の順番", the parentheses switch at hand.

const preset = (key: string, lang: Lang) => presets(lang).find(p => p.key === key)!.query;

const ja = {
  cut: (n: number | null) => `LIMIT ${n} で切られた`,
  reason: (cond: string, tv: TV) => `${cond} が${tv === 'F' ? '偽' : ' UNKNOWN（NULL との比較）'}`,
  sep: '、',
  none: '該当する行がありません（0行）',
  result: (n: number) => `結果は ${n} 行`,
  titleAndOr: '括弧のスイッチで、AND と OR の結びつき方を変える',
  title: '列・条件・並べ替えを選んで、SQL と結果を見る',
  table: '表：', rows: (name: string, n: number) => `${name}（${n}行）`,
  presets: 'プリセット',
  selectCols: ['', ' する列'], all: '*（すべて）',
  whereCount: ['', ' の条件の数'], noneButton: 'なし',
  joinHow: '条件1と条件2のつなぎ方',
  condCol: (n: number) => `条件${n}の列`, condOp: (n: number) => `条件${n}の演算子`, condValue: (n: number) => `条件${n}の値`,
  sortCol: '並べ替える列', sortDir: '並べ替えの向き', noLimit: 'LIMIT なし',
  paren: '条件1 OR 条件2 を括弧でまとめる',
  sql: '組み立てた SQL',
  parenOn: (veg: string, fruit: string) => `(category = '${veg}' OR category = '${fruit}') AND price >= 500：「${veg}か${fruit}」のうち 500円以上だけが残ります。`,
  parenOff: (veg: string, fruit: string) => `AND が先に結びつくので、category = '${veg}' OR (category = '${fruit}' AND price >= 500) と読まれます。${veg}は価格に関係なく残ります。`,
  why: '外れた理由：',
  ties: (col: string) => `${col} が同じ値の行どうしの順番は保証されません。`,
  noOrder: '順番は保証されません（ここでは表の順に表示）。',
  nullPlace: 'NULL が先頭と末尾のどちらに来るかは製品によって異なります（ここでは先頭）。',
};
const T: Record<Lang, typeof ja> = {
  ja,
  en: {
    cut: n => `cut by LIMIT ${n}`,
    reason: (cond, tv) => `${cond} is ${tv === 'F' ? 'false' : 'UNKNOWN (a comparison with NULL)'}`,
    sep: ', ',
    none: 'No rows match (0 rows)',
    result: n => `The result is ${n} rows`,
    titleAndOr: 'Use the parentheses switch to change how AND and OR bind',
    title: 'Choose the columns, conditions and sorting, and see the SQL and the result',
    table: 'Table: ', rows: (name, n) => `${name} (${n} rows)`,
    presets: 'Presets',
    selectCols: ['Columns to ', ''], all: '* (all)',
    whereCount: ['Number of ', ' conditions'], noneButton: 'None',
    joinHow: 'How condition 1 and condition 2 are joined',
    condCol: n => `Condition ${n} column`, condOp: n => `Condition ${n} operator`, condValue: n => `Condition ${n} value`,
    sortCol: 'Column to sort by', sortDir: 'Sort direction', noLimit: 'No LIMIT',
    paren: 'Put condition 1 OR condition 2 in parentheses',
    sql: 'The assembled SQL',
    parenOn: (veg, fruit) => `(category = '${veg}' OR category = '${fruit}') AND price >= 500: of "${veg} or ${fruit}", only those costing 500 yen or more remain.`,
    parenOff: (veg, fruit) => `AND binds first, so it's read as category = '${veg}' OR (category = '${fruit}' AND price >= 500). Every ${veg} remains, whatever its price.`,
    why: 'Why it was left out: ',
    ties: col => `The order of rows with the same ${col} isn't guaranteed. `,
    noOrder: "The order isn't guaranteed (shown here in the table's order).",
    nullPlace: 'Whether NULL comes first or last depends on the product (here, first).',
  },
  zh: {
    cut: n => `被 LIMIT ${n} 截掉`,
    reason: (cond, tv) => `${cond} 为${tv === 'F' ? '假' : ' UNKNOWN（与 NULL 比较）'}`,
    sep: '、',
    none: '没有符合条件的行（0 行）',
    result: n => `结果是 ${n} 行`,
    titleAndOr: '用括号开关改变 AND 与 OR 的结合方式',
    title: '选择列、条件和排序，查看 SQL 和结果',
    table: '表：', rows: (name, n) => `${name}（${n} 行）`,
    presets: '预设',
    selectCols: ['要 ', ' 的列'], all: '*（全部）',
    whereCount: ['', ' 条件的个数'], noneButton: '无',
    joinHow: '条件 1 与条件 2 的连接方式',
    condCol: n => `条件 ${n} 的列`, condOp: n => `条件 ${n} 的运算符`, condValue: n => `条件 ${n} 的值`,
    sortCol: '排序的列', sortDir: '排序方向', noLimit: '无 LIMIT',
    paren: '用括号把“条件 1 OR 条件 2”括起来',
    sql: '组装好的 SQL',
    parenOn: (veg, fruit) => `(category = '${veg}' OR category = '${fruit}') AND price >= 500：“${veg}或${fruit}”中只留下 500 日元以上的。`,
    parenOff: (veg, fruit) => `AND 先结合，所以被理解为 category = '${veg}' OR (category = '${fruit}' AND price >= 500)。${veg}不论价格都会留下。`,
    why: '被排除的原因：',
    ties: col => `${col} 值相同的行之间的顺序没有保证。`,
    noOrder: '顺序没有保证（这里按表中的顺序显示）。',
    nullPlace: 'NULL 排在开头还是末尾因产品而异（这里排在开头）。',
  },
};

const sqlBox: CSSProperties = {
  margin: 0, padding: '.6rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.85rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
};
const select: CSSProperties = {
  width: '100%', minWidth: 0, minHeight: 44, padding: '0 .3rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)',
  color: 'var(--text)', font: 'inherit', fontSize: '.88rem',
};
const condRow: CSSProperties = { display: 'grid', gridTemplateColumns: '3.9em minmax(0, 1.2fr) minmax(3.6em, .8fr) minmax(0, 1.2fr)', gap: '.3rem', alignItems: 'center' };
const check: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' };
const th: CSSProperties = { textAlign: 'left', padding: '.25rem .5rem', borderBottom: '1px solid var(--line)', color: 'var(--muted)', fontWeight: 600 };
const td: CSSProperties = { padding: '.25rem .5rem', borderBottom: '1px solid var(--line)' };

const show = (v: Value) => (v === null ? 'NULL' : String(v));
const valueKey = (v: Value) => (v === null ? 'null' : `${typeof v}:${v}`);

function QueryBuilder({ start }: { start: 'start' | 'andor' }) {
  const lang = useLang(), t = T[lang];
  const tables = tablesFor(lang), list = presets(lang);
  const [q, setQ] = useState<Query>(() => preset(start, lang));
  const table = tables[q.table];
  const res = runQuery(q, lang);
  const cols = selectedColumns(q);
  const set = (patch: Partial<Query>) => setQ({ ...q, ...patch });
  const setCond = (i: number, patch: Partial<Cond>) => set({ conds: q.conds.map((c, k) => (k === i ? { ...c, ...patch } : c)) });

  const switchTable = (name: TableName) => {
    if (name === q.table) return;
    setQ({ table: name, columns: name === 'items' ? ['name', 'price'] : ['name', 'branch'], conds: [], join: 'AND', paren: false, orderBy: null, limit: null });
  };
  const toggleColumn = (col: string) => {
    const now = q.columns === '*' ? table.columns : q.columns;
    const next = now.includes(col) ? now.filter(c => c !== col) : table.columns.filter(c => c === col || now.includes(c));
    if (next.length) set({ columns: next });
  };
  const setCount = (n: number) => {
    const extra: Cond[] = q.table === 'items'
      ? [{ col: 'category', op: '=', value: word('果物', lang) }, { col: 'price', op: '>=', value: 100 }, { col: 'price', op: '<=', value: 500 }]
      : [{ col: 'branch', op: '<>', value: word('札幌', lang) }, { col: 'id', op: '>', value: 1 }, { col: 'id', op: '<', value: 5 }];
    set({ conds: Array.from({ length: n }, (_, i) => q.conds[i] ?? extra[i]) });
  };

  const andor = preset('andor', lang);
  const onAndOr = q.table === 'items' && q.conds.length === 3 && q.join === 'OR'
    && q.conds.every((c, i) => condText(c) === condText(andor.conds[i]));
  const parenOn = parenActive(q);

  const reasonText = (r: (typeof res.shown)[number]) => {
    if (r.status === 'limit') return t.cut(q.limit);
    return r.reasons.map(({ i, tv }) => t.reason(condText(q.conds[i]), tv)).join(t.sep);
  };

  const status = res.result.length === 0 ? t.none : t.result(res.result.length);
  const veg = String(word('野菜', lang)), fruit = String(word('果物', lang));
  const kept = res.result.length;

  return (
    <DemoCard title={start === 'andor' ? t.titleAndOr : t.title}>
      <div className={f.row}>
        <span className={f.readout} style={{ alignSelf: 'center' }}>{t.table}</span>
        {(['items', 'staff'] as const).map(name => <button key={name} type="button" className={f.button} aria-pressed={q.table === name}
          onClick={() => switchTable(name)}>{t.rows(name, tables[name].rows.length)}</button>)}
      </div>
      <details className={f.more} open={start === 'start' || undefined}>
        <summary>{t.presets}</summary>
        <div className={f.row}>
          {list.map(p => <button key={p.key} type="button" className={f.button} onClick={() => setQ(p.query)}>{p.label}</button>)}
        </div>
      </details>

      <div style={{ display: 'grid', gap: '.4rem' }}>
        <div className={f.readout}>{t.selectCols[0]}<b>SELECT</b>{t.selectCols[1]}</div>
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={q.columns === '*'} onClick={() => set({ columns: q.columns === '*' ? [table.columns[1]] : '*' })}>{t.all}</button>
          {table.columns.map(c => <button key={c} type="button" className={f.button} aria-pressed={q.columns !== '*' && q.columns.includes(c)}
            disabled={q.columns === '*'} onClick={() => toggleColumn(c)}>{c}</button>)}
        </div>
        <div className={f.readout}>{t.whereCount[0]}<b>WHERE</b>{t.whereCount[1]}</div>
        <div className={f.row}>
          {[0, 1, 2, 3].map(n => <button key={n} type="button" className={f.button} aria-pressed={q.conds.length === n} onClick={() => setCount(n)}>{n === 0 ? t.noneButton : n}</button>)}
        </div>
        {q.conds.map((c, i) => (
          <div key={i} style={condRow}>
            {i === 1
              ? <select style={select} aria-label={t.joinHow} value={q.join} onChange={e => set({ join: e.target.value as 'AND' | 'OR' })}>
                <option value="AND">AND</option><option value="OR">OR</option>
              </select>
              : <span className={f.readout} style={{ textAlign: 'center' }}>{i === 0 ? 'WHERE' : 'AND'}</span>}
            <select style={select} aria-label={t.condCol(i + 1)} value={c.col} onChange={e => {
              const col = e.target.value;
              setCond(i, { col, value: table.values[col][0] });
            }}>
              {table.columns.map(col => <option key={col} value={col}>{col}</option>)}
            </select>
            <select style={select} aria-label={t.condOp(i + 1)} value={c.op} onChange={e => setCond(i, { op: e.target.value as Op })}>
              {OPS.map(op => <option key={op} value={op}>{op}</option>)}
            </select>
            {c.op === 'IS NULL' || c.op === 'IS NOT NULL'
              ? <span />
              : <select style={select} aria-label={t.condValue(i + 1)} value={valueKey(c.value)}
                onChange={e => setCond(i, { value: table.values[c.col].find(v => valueKey(v) === e.target.value) ?? null })}>
                {table.values[c.col].map(v => <option key={valueKey(v)} value={valueKey(v)}>{v === null ? 'NULL' : typeof v === 'string' ? `'${v}'` : v}</option>)}
              </select>}
          </div>
        ))}
        <div style={condRow}>
          <span className={f.readout} style={{ textAlign: 'center', gridColumn: 'span 1' }}>ORDER BY</span>
          <select style={select} aria-label={t.sortCol} value={q.orderBy?.col ?? ''}
            onChange={e => set({ orderBy: e.target.value ? { col: e.target.value, dir: q.orderBy?.dir ?? 'ASC' } : null })}>
            <option value="">{t.noneButton}</option>
            {table.columns.map(col => <option key={col} value={col}>{col}</option>)}
          </select>
          <select style={select} aria-label={t.sortDir} value={q.orderBy?.dir ?? 'ASC'} disabled={!q.orderBy}
            onChange={e => q.orderBy && set({ orderBy: { col: q.orderBy.col, dir: e.target.value as 'ASC' | 'DESC' } })}>
            <option value="ASC">ASC</option><option value="DESC">DESC</option>
          </select>
          <select style={select} aria-label="LIMIT" value={q.limit ?? ''} onChange={e => set({ limit: e.target.value ? Number(e.target.value) : null })}>
            <option value="">{t.noLimit}</option>
            {[1, 2, 3, 5].map(n => <option key={n} value={n}>LIMIT {n}</option>)}
          </select>
        </div>
      </div>
      {q.conds.length >= 2 && q.join === 'OR' && (
        <label style={{ ...check, fontWeight: 700 }}>
          <input type="checkbox" checked={q.paren} onChange={e => set({ paren: e.target.checked })} style={{ width: 22, height: 22 }} />
          {t.paren}
        </label>
      )}
      <pre style={sqlBox} aria-label={t.sql}>{sqlText(q)}</pre>

      {onAndOr && <p className={f.readout}>{parenOn ? t.parenOn(veg, fruit) : t.parenOff(veg, fruit)}</p>}

      <p className={f.status} data-tone={kept === 0 ? 'warn' : undefined} aria-live="polite">{status}</p>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '.9rem', fontVariantNumeric: 'tabular-nums' }}>
          <thead><tr>{cols.map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
          <tbody>
            {res.shown.map(r => {
              const out = r.status !== 'in';
              return [
                <tr key={r.index} style={out ? { color: 'var(--muted)', opacity: .55 } : undefined}>
                  {cols.map(c => <td key={c} style={{ ...td, borderBottom: out ? 'none' : td.borderBottom, fontStyle: r.row[c] === null ? 'italic' : undefined }}>{show(r.row[c])}</td>)}
                </tr>,
                out && <tr key={`${r.index}-why`} style={{ color: 'var(--muted)' }}>
                  <td colSpan={cols.length} style={{ ...td, paddingTop: 0, fontSize: '.8rem' }}>{t.why}{reasonText(r)}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>
        {q.orderBy ? (res.ties ? t.ties(q.orderBy.col) : '') : t.noOrder}
        {q.orderBy && q.table === 'staff' && q.orderBy.col === 'branch' && res.result.some(r => r.row.branch === null) && t.nullPlace}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'query-builder': () => <QueryBuilder start="start" />,
  'query-builder-andor': () => <QueryBuilder start="andor" />,
};
