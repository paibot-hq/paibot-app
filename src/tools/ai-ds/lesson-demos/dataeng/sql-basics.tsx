import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  OPS, PRESETS, TABLES, condText, parenActive, runQuery, selectedColumns, sqlText,
  type Cond, type Op, type Query, type TableName, type Value,
} from './sql-basics-math';

// dataeng/sql-basics' demos. query-builder (step 0): choose the table, the columns, up to three WHERE conditions, ORDER BY
// and LIMIT; the SQL and its result change together, and the rows WHERE leaves out stay in grey with the reason. The controls
// come before the SQL and the result, so that the result growing or shrinking never moves the control in hand.
// query-builder-andor (step 2): the same, opened on "AND と OR の順番", the parentheses switch at hand.

const preset = (key: string) => PRESETS.find(p => p.key === key)!.query;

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
  const [q, setQ] = useState<Query>(() => preset(start));
  const table = TABLES[q.table];
  const res = runQuery(q);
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
      ? [{ col: 'category', op: '=', value: '果物' }, { col: 'price', op: '>=', value: 100 }, { col: 'price', op: '<=', value: 500 }]
      : [{ col: 'branch', op: '<>', value: '札幌' }, { col: 'id', op: '>', value: 1 }, { col: 'id', op: '<', value: 5 }];
    set({ conds: Array.from({ length: n }, (_, i) => q.conds[i] ?? extra[i]) });
  };

  const andor = PRESETS.find(p => p.key === 'andor')!.query;
  const onAndOr = q.table === 'items' && q.conds.length === 3 && q.join === 'OR'
    && q.conds.every((c, i) => condText(c) === condText(andor.conds[i]));
  const parenOn = parenActive(q);

  const reasonText = (r: (typeof res.shown)[number]) => {
    if (r.status === 'limit') return `LIMIT ${q.limit} で切られた`;
    return r.reasons.map(({ i, tv }) => `${condText(q.conds[i])} が${tv === 'F' ? '偽' : ' UNKNOWN（NULL との比較）'}`).join('、');
  };

  const status = res.result.length === 0 ? '該当する行がありません（0行）' : `結果は ${res.result.length} 行`;
  const kept = res.result.length;

  return (
    <DemoCard title={start === 'andor' ? '括弧のスイッチで、AND と OR の結びつき方を変える' : '列・条件・並べ替えを選んで、SQL と結果を見る'}>
      <div className={f.row}>
        <span className={f.readout} style={{ alignSelf: 'center' }}>表：</span>
        {(['items', 'staff'] as const).map(name => <button key={name} type="button" className={f.button} aria-pressed={q.table === name}
          onClick={() => switchTable(name)}>{name}（{TABLES[name].rows.length}行）</button>)}
      </div>
      <details className={f.more} open={start === 'start' || undefined}>
        <summary>プリセット</summary>
        <div className={f.row}>
          {PRESETS.map(p => <button key={p.key} type="button" className={f.button} onClick={() => setQ(p.query)}>{p.label}</button>)}
        </div>
      </details>

      <div style={{ display: 'grid', gap: '.4rem' }}>
        <div className={f.readout}><b>SELECT</b> する列</div>
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={q.columns === '*'} onClick={() => set({ columns: q.columns === '*' ? [table.columns[1]] : '*' })}>*（すべて）</button>
          {table.columns.map(c => <button key={c} type="button" className={f.button} aria-pressed={q.columns !== '*' && q.columns.includes(c)}
            disabled={q.columns === '*'} onClick={() => toggleColumn(c)}>{c}</button>)}
        </div>
        <div className={f.readout}><b>WHERE</b> の条件の数</div>
        <div className={f.row}>
          {[0, 1, 2, 3].map(n => <button key={n} type="button" className={f.button} aria-pressed={q.conds.length === n} onClick={() => setCount(n)}>{n === 0 ? 'なし' : n}</button>)}
        </div>
        {q.conds.map((c, i) => (
          <div key={i} style={condRow}>
            {i === 1
              ? <select style={select} aria-label="条件1と条件2のつなぎ方" value={q.join} onChange={e => set({ join: e.target.value as 'AND' | 'OR' })}>
                <option value="AND">AND</option><option value="OR">OR</option>
              </select>
              : <span className={f.readout} style={{ textAlign: 'center' }}>{i === 0 ? 'WHERE' : 'AND'}</span>}
            <select style={select} aria-label={`条件${i + 1}の列`} value={c.col} onChange={e => {
              const col = e.target.value;
              setCond(i, { col, value: table.values[col][0] });
            }}>
              {table.columns.map(col => <option key={col} value={col}>{col}</option>)}
            </select>
            <select style={select} aria-label={`条件${i + 1}の演算子`} value={c.op} onChange={e => setCond(i, { op: e.target.value as Op })}>
              {OPS.map(op => <option key={op} value={op}>{op}</option>)}
            </select>
            {c.op === 'IS NULL' || c.op === 'IS NOT NULL'
              ? <span />
              : <select style={select} aria-label={`条件${i + 1}の値`} value={valueKey(c.value)}
                onChange={e => setCond(i, { value: table.values[c.col].find(v => valueKey(v) === e.target.value) ?? null })}>
                {table.values[c.col].map(v => <option key={valueKey(v)} value={valueKey(v)}>{v === null ? 'NULL' : typeof v === 'string' ? `'${v}'` : v}</option>)}
              </select>}
          </div>
        ))}
        <div style={condRow}>
          <span className={f.readout} style={{ textAlign: 'center', gridColumn: 'span 1' }}>ORDER BY</span>
          <select style={select} aria-label="並べ替える列" value={q.orderBy?.col ?? ''}
            onChange={e => set({ orderBy: e.target.value ? { col: e.target.value, dir: q.orderBy?.dir ?? 'ASC' } : null })}>
            <option value="">なし</option>
            {table.columns.map(col => <option key={col} value={col}>{col}</option>)}
          </select>
          <select style={select} aria-label="並べ替えの向き" value={q.orderBy?.dir ?? 'ASC'} disabled={!q.orderBy}
            onChange={e => q.orderBy && set({ orderBy: { col: q.orderBy.col, dir: e.target.value as 'ASC' | 'DESC' } })}>
            <option value="ASC">ASC</option><option value="DESC">DESC</option>
          </select>
          <select style={select} aria-label="LIMIT" value={q.limit ?? ''} onChange={e => set({ limit: e.target.value ? Number(e.target.value) : null })}>
            <option value="">LIMIT なし</option>
            {[1, 2, 3, 5].map(n => <option key={n} value={n}>LIMIT {n}</option>)}
          </select>
        </div>
      </div>
      {q.conds.length >= 2 && q.join === 'OR' && (
        <label style={{ ...check, fontWeight: 700 }}>
          <input type="checkbox" checked={q.paren} onChange={e => set({ paren: e.target.checked })} style={{ width: 22, height: 22 }} />
          条件1 OR 条件2 を括弧でまとめる
        </label>
      )}
      <pre style={sqlBox} aria-label="組み立てた SQL">{sqlText(q)}</pre>

      {onAndOr && <p className={f.readout}>{parenOn
        ? '(category = \'野菜\' OR category = \'果物\') AND price >= 500：「野菜か果物」のうち 500円以上だけが残ります。'
        : 'AND が先に結びつくので、category = \'野菜\' OR (category = \'果物\' AND price >= 500) と読まれます。野菜は価格に関係なく残ります。'}</p>}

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
                  <td colSpan={cols.length} style={{ ...td, paddingTop: 0, fontSize: '.8rem' }}>外れた理由：{reasonText(r)}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>
        {q.orderBy ? (res.ties ? `${q.orderBy.col} が同じ値の行どうしの順番は保証されません。` : '') : '順番は保証されません（ここでは表の順に表示）。'}
        {q.orderBy && q.table === 'staff' && q.orderBy.col === 'branch' && res.result.some(r => r.row.branch === null) && 'NULL が先頭と末尾のどちらに来るかは製品によって異なります（ここでは先頭）。'}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'query-builder': () => <QueryBuilder start="start" />,
  'query-builder-andor': () => <QueryBuilder start="andor" />,
};
