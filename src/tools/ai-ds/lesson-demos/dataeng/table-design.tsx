import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoMetrics, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  COLUMN_NAMES, DEPENDENCIES, INSERTS, MEMBERS, MEMBERS_DDL, SLIP, SLIP_COLUMNS, dependencyText, insertSql, joinBack, rowsToFix, schema,
  tryInsert,
  type Cell, type Relation, type Row,
} from './table-design-math';

// dataeng/table-design's demos. normalize (step 3): the order slip as one table, split by its functional dependencies into
// the 2nd normal form (orders, goods, order lines) and the 3rd (customers too), back again, or joined back to check; with the
// number of rows to fix when a name changes. insert-tester (step 5): seven INSERT statements against members' constraints,
// each run on the table as it starts: the row it adds (in the table), or the constraint that refuses it (under the button).

const code: CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.8rem', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };
const sqlBox: CSSProperties = { ...code, margin: 0, padding: '.55rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', fontSize: '.82rem' };
const th: CSSProperties = { textAlign: 'left', padding: '.2rem .25rem', borderBottom: '1px solid var(--line)', fontWeight: 600, whiteSpace: 'nowrap', verticalAlign: 'bottom' };
const td: CSSProperties = { padding: '.2rem .25rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' };
const tableStyle: CSSProperties = { borderCollapse: 'collapse', fontSize: '.84rem', fontVariantNumeric: 'tabular-nums' };

const show = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v).replace('-', '−') : v);
// The slip's dates are all in 2026: shown as month-day (04-01), so that the seven columns fit a phone without scrolling.
const showCell = (col: string, v: Cell) => (col === 'odate' && typeof v === 'string' ? v.slice(5) : show(v));

function RelTable({ rel, highlight }: { rel: Relation; highlight?: (row: Row) => boolean }) {
  return <div style={{ display: 'grid', gap: '.2rem', minWidth: 0, maxWidth: '100%' }}>
    <div style={{ fontSize: '.85rem', fontWeight: 700 }}>{rel.name}<span style={{ color: 'var(--muted)', fontWeight: 400 }}>（{rel.columns.join(', ')}）</span></div>
    <div style={{ overflowX: 'auto' }}>
      <table style={tableStyle}>
        <thead><tr>{rel.columns.map(c => {
          const fk = rel.fks.find(x => x.col === c);
          return <th key={c} style={th}>
            <span style={rel.key.includes(c) ? { textDecoration: 'underline', textUnderlineOffset: 3 } : undefined}>{c}</span>
            {fk && <span style={{ display: 'block', fontSize: '.72rem', color: 'var(--accent)', fontWeight: 700 }}>→ {fk.to}</span>}
          </th>;
        })}</tr></thead>
        <tbody>{rel.rows.map((row, i) => <tr key={i} style={highlight?.(row) ? { color: 'var(--accent)', fontWeight: 700 } : undefined}>
          {rel.columns.map(c => <td key={c} style={td}>{showCell(c, row[c])}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}

function Normalize() {
  const [stage, setStage] = useState(0);
  const [joined, setJoined] = useState(false);
  const rels = schema(stage);
  const back = joinBack(rels);
  const same = back.length === SLIP.length && back.every((r, i) => SLIP_COLUMNS.every(c => r[c] === SLIP[i][c]));
  const go = (s: number) => { setStage(s); setJoined(false); };
  const status = stage === 0 ? '注文の伝票をそのまま1つにした表です（主キーは oid と code の組）。'
    : stage === 1 ? '第2正規形：主キーの一部だけで決まる列（部分関数従属）を、注文・商品の表に分けました。'
      : '第3正規形：主キーでない cid を介して決まる cname（推移的関数従属）を、顧客の表に分けました。';
  return (
    <DemoCard title="関数従属の矢印をたどって、伝票の表を分ける">
      <p className={f.readout}>{SLIP_COLUMNS.map(c => `${c}：${COLUMN_NAMES[c]}${c === 'odate' ? '（2026 年の月-日）' : ''}`).join('、')}</p>
      <div style={{ display: 'grid', gap: '.15rem' }} aria-label="関数従属">
        {DEPENDENCIES.map(d => {
          const split = d.splitAt > 0 && stage >= d.splitAt;
          const t = dependencyText(d);
          return <div key={d.to.join()} className={f.readout} style={{ color: split ? 'var(--success)' : undefined }}>
            <b>{t.arrow}</b>：{t.what}{split ? '（分けた）' : ''}
          </div>;
        })}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={stage !== 0} onClick={() => go(1)}>部分関数従属を分ける</button>
        <button type="button" className={f.button} disabled={stage !== 1} onClick={() => go(2)}>推移的関数従属を分ける</button>
        <button type="button" className={f.button} disabled={stage === 0} onClick={() => go(stage - 1)}>戻る</button>
      </div>
      <p className={f.status} aria-live="polite">{status}</p>
      <DemoMetrics items={[
        { label: '顧客 C1 の名前を直す行', value: String(rowsToFix(rels, 'cname', 'cid', 'C1')), accent: true },
        { label: '商品 P1 の名前を直す行', value: String(rowsToFix(rels, 'pname', 'code', 'P1')) },
      ]} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.9rem 1.2rem', alignItems: 'flex-start' }}>
        {rels.map(r => <RelTable key={r.name} rel={r} highlight={row => row.cid === 'C1' && r.columns.includes('cname')} />)}
      </div>
      <p className={f.readout}>下線は主キー、「→ 表名」はその表の主キーを参照する外部キーです。強調した行が、顧客 C1 の名前を直すときに書き換える行です。</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={joined} onClick={() => setJoined(!joined)}>{joined ? '結合した表を閉じる' : '結合して確かめる'}</button>
      </div>
      {joined && <>
        <RelTable rel={{ name: rels.length > 1 ? 'すべての表を共通の列で結合' : '元の表', columns: SLIP_COLUMNS, key: [], fks: [], rows: back }} />
        <p className={f.status} data-tone={same ? 'ok' : 'warn'}>{same ? `元の ${SLIP.length} 行と同じになりました。分けても情報は失われていません。` : '元の表と一致しません。'}</p>
      </>}
    </DemoCard>
  );
}

function InsertTester() {
  const [picked, setPicked] = useState<number | null>(null);
  const outcome = picked === null ? null : tryInsert(INSERTS[picked]);
  const rows = outcome?.ok ? [...MEMBERS, outcome.row] : MEMBERS;
  return (
    <DemoCard title="INSERT 文を押して、入るか拒まれるかを確かめる">
      <pre style={sqlBox} aria-label="表の定義">{MEMBERS_DDL.replace('(id', '(\n  id').replace(/, (email|age|plan) /g, ',\n  $1 ').replace(/\);$/, '\n);')}</pre>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ ...tableStyle, width: '100%' }}>
          <thead><tr>{['id', 'email', 'age', 'plan'].map(c => <th key={c} style={th}>
            <span style={c === 'id' ? { textDecoration: 'underline', textUnderlineOffset: 3 } : undefined}>{c}</span></th>)}</tr></thead>
          <tbody>{rows.map((m, i) => {
            const added = i >= MEMBERS.length;
            return <tr key={m.id} style={added ? { color: 'var(--success)', fontWeight: 700 } : undefined}>
              {([m.id, m.email, m.age, m.plan] as Cell[]).map((v, k) => <td key={k} style={{ ...td, fontStyle: v === null ? 'italic' : undefined }}>{show(v)}</td>)}
            </tr>;
          })}
          {/* The second row is kept even when nothing was added, so that the buttons below never move under the finger. */}
          {!outcome?.ok && <tr><td colSpan={4} style={{ ...td, color: 'var(--muted)', fontSize: '.8rem' }}>
            {outcome ? '（拒まれたので、行は増えていません）' : '（入った行はここに出ます）'}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>ボタンを押すと、最初の1行だけの表に対してその INSERT 文を実行します。結果はボタンのすぐ下に出ます。</p>
      {/* The result goes right under the button pressed, so that it is in view wherever the button is on a phone. */}
      <div style={{ display: 'grid', gap: '.45rem' }}>
        {INSERTS.map((ins, i) => <div key={i} style={{ display: 'grid', gap: '.3rem' }}>
          <button type="button" className={f.button} aria-pressed={picked === i} onClick={() => setPicked(i)}
            style={{ textAlign: 'left', display: 'grid', gap: '.15rem' }}>
            <span style={{ fontWeight: 700, fontSize: '.88rem' }}>{i + 1}. {ins.label}</span>
            <span style={code}>{insertSql(ins)}</span>
          </button>
          {picked === i && outcome && <p className={f.status} data-tone={outcome.ok ? 'ok' : 'warn'} role="status">
            {outcome.ok ? `1行が入りました（表の緑の行）。${outcome.note ?? ''}` : `拒まれました。${outcome.message}`}
          </p>}
        </div>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'normalize': () => <Normalize />,
  'insert-tester': () => <InsertTester />,
};
