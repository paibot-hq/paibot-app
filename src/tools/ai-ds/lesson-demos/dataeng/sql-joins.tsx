import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { CUSTOMERS, MIN_AMOUNT, ORDERS, crossProduct, join, sqlText, type CondPlace, type JoinKind, type JoinRow } from './sql-joins-math';

// dataeng/sql-joins' demos. join-rows (step 2): customers and orders side by side, the pairs the join links drawn as lines;
// INNER / LEFT / RIGHT / FULL OUTER change the lines, the result (NULL in grey) and its row count; "すべての組み合わせを見る"
// draws the 12 pairs of the cross product, of which INNER keeps 3. join-rows-onwhere (step 3): LEFT JOIN with o.amount >= 1000
// written nowhere, in ON or in WHERE (4, 3 or 1 rows), WHERE's rejects in grey with the reason.

const KINDS: [JoinKind, string][] = [['INNER', 'INNER'], ['LEFT', 'LEFT'], ['RIGHT', 'RIGHT'], ['FULL', 'FULL OUTER']];
const PLACES: [CondPlace, string][] = [['none', '書かない'], ['on', 'ON に書く'], ['where', 'WHERE に書く']];

const sqlBox: CSSProperties = {
  margin: 0, padding: '.6rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.85rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
};
const th: CSSProperties = { textAlign: 'left', padding: '.25rem .45rem', borderBottom: '1px solid var(--line)', color: 'var(--muted)', fontWeight: 600 };
const td: CSSProperties = { padding: '.25rem .45rem', borderBottom: '1px solid var(--line)' };
const tableStyle: CSSProperties = { borderCollapse: 'collapse', width: '100%', fontSize: '.9rem', fontVariantNumeric: 'tabular-nums' };

const Null = () => <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>NULL</span>;

function Tables({ links, cross, kind, place }: { links: [number, number][]; cross: boolean; kind: JoinKind; place: CondPlace }) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 540), rowH = 30, top = 44, h = top + ORDERS.length * rowH + 8;
  const leftW = Math.round(w * 0.36), rightW = Math.round(w * 0.44), rightX = w - rightW;
  const lc = [0, Math.round(leftW * 0.34)]; // cid, name
  const rc = [rightX, rightX + Math.round(rightW * 0.36), rightX + Math.round(rightW * 0.62)]; // oid, cid, amount
  const y = (i: number) => top + i * rowH + rowH / 2;
  const linked = (i: number | null, j: number | null) => links.some(([a, b]) => (i === null || a === i) && (j === null || b === j));
  const keepLeft = kind === 'LEFT' || kind === 'FULL', keepRight = kind === 'RIGHT' || kind === 'FULL';
  const pairs = cross ? crossProduct() : [];
  return <div ref={wrapRef} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="表 customers と表 orders、結びつく行の組を線で結んだ図">
      <text x={0} y={14} className={f.tText}>customers c</text>
      <text x={rightX} y={14} className={f.tText}>orders o</text>
      {(['cid', 'name'] as const).map((c, k) => <text key={c} x={lc[k] + 4} y={top - 8} className={f.tMuted}>{c}</text>)}
      {(['oid', 'cid', 'amount'] as const).map((c, k) => <text key={c} x={rc[k] + 4} y={top - 8} className={f.tMuted}>{c}</text>)}
      {CUSTOMERS.map((c, i) => {
        const on = cross || linked(i, null) || keepLeft;
        return <g key={c.cid} opacity={on ? 1 : 0.4}>
          <rect x={0.5} y={top + i * rowH + 2} width={leftW - 1} height={rowH - 4} rx={4} className={linked(i, null) ? f.sAccent : f.sLine} />
          <text x={lc[0] + 6} y={y(i) + 4} className={f.tText}>{c.cid}</text>
          <text x={lc[1] + 4} y={y(i) + 4} className={f.tText}>{c.name}</text>
        </g>;
      })}
      {ORDERS.map((o, j) => {
        const on = cross || linked(null, j) || keepRight;
        return <g key={o.oid} opacity={on ? 1 : 0.4}>
          <rect x={rightX + 0.5} y={top + j * rowH + 2} width={rightW - 1} height={rowH - 4} rx={4} className={linked(null, j) ? f.sAccent : f.sLine} />
          <text x={rc[0] + 4} y={y(j) + 4} className={f.tText}>{o.oid}</text>
          <text x={rc[1] + 6} y={y(j) + 4} className={f.tText}>{o.cid}</text>
          <text x={rc[2] + 4} y={y(j) + 4} className={f.tText}>{o.amount}</text>
        </g>;
      })}
      {cross
        ? pairs.map(p => <line key={`${p.i}-${p.j}`} x1={leftW} y1={y(p.i)} x2={rightX} y2={y(p.j)}
          className={p.match ? f.sAccent : `${f.sMuted} ${f.dash}`} strokeWidth={p.match ? 2.5 : 1} opacity={p.match ? 1 : 0.6} />)
        : links.map(([i, j]) => <line key={`${i}-${j}`} x1={leftW} y1={y(i)} x2={rightX} y2={y(j)} className={f.sAccent} strokeWidth={2.5} />)}
      {/* A customer with no partner is marked inside its own row box (right-aligned), not in the gap that the lines cross. */}
      {!cross && keepLeft && CUSTOMERS.map((c, i) => !linked(i, null) && <text key={c.cid} x={leftW - 6} y={y(i) + 4} textAnchor="end" className={f.tMuted}>
        {leftW >= 140 ? '相手なし' : 'なし'}</text>)}
      {!cross && keepRight && ORDERS.map((o, j) => !linked(null, j) && <text key={o.oid} x={rightX - 6} y={y(j) + 4} textAnchor="end" className={f.tMuted}>相手なし</text>)}
    </svg>
  </div>;
}

function ResultTable({ rows, place }: { rows: JoinRow[]; place: CondPlace }) {
  return <div style={{ overflowX: 'auto' }}>
    <table style={tableStyle}>
      <thead><tr>{['c.cid', 'c.name', 'o.oid', 'o.amount'].map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, k) => {
          const out = !r.kept;
          const cells = [r.c?.cid, r.c?.name, r.o?.oid, r.o?.amount];
          return [
            <tr key={k} style={out ? { color: 'var(--muted)', opacity: .55 } : undefined}>
              {cells.map((v, n) => <td key={n} style={{ ...td, borderBottom: out ? 'none' : td.borderBottom }}>{v === undefined ? <Null /> : v}</td>)}
            </tr>,
            out && place === 'where' && <tr key={`${k}-why`} style={{ color: 'var(--muted)' }}>
              <td colSpan={4} style={{ ...td, paddingTop: 0, fontSize: '.8rem' }}>
                外れた理由：{r.where === 'U' ? `o.amount が NULL なので、o.amount >= ${MIN_AMOUNT} は UNKNOWN` : `${r.o!.amount} >= ${MIN_AMOUNT} が偽（条件が偽）`}
              </td>
            </tr>,
          ];
        })}
      </tbody>
    </table>
  </div>;
}

function JoinRows({ variant }: { variant: 'kinds' | 'onwhere' }) {
  const [kind, setKind] = useState<JoinKind>(variant === 'kinds' ? 'INNER' : 'LEFT');
  const [place, setPlace] = useState<CondPlace>('none');
  const [cross, setCross] = useState(false);
  const p = variant === 'onwhere' ? place : 'none';
  const res = join(kind, p);
  const n = res.result.length;

  let status = `結果は ${n} 行`;
  if (cross) status = `すべての組み合わせ（直積）は ${CUSTOMERS.length} × ${ORDERS.length} = ${crossProduct().length} 組。c.cid = o.cid を満たすのは ${crossProduct().filter(x => x.match).length} 組だけ`;
  else if (variant === 'kinds') status += kind === 'INNER' ? '（相手がいる組だけ）' : kind === 'LEFT' ? '（顧客の行はすべて残る）'
    : kind === 'RIGHT' ? '（注文の行はすべて残る）' : '（両方の行がすべて残る）';
  else status += p === 'none' ? '（LEFT JOIN だけ）' : p === 'on' ? '（ON は結びつける相手を選ぶだけ。顧客の行はすべて残る）' : '（WHERE は結合の後の行を絞る）';

  return (
    <DemoCard title={variant === 'kinds' ? '結合の種類を切り替えて、残る行を見る' : '条件を ON に書くか WHERE に書くかで、結果を見比べる'}>
      <div className={f.row} role="group" aria-label={variant === 'kinds' ? '結合の種類' : '条件 o.amount >= 1000 を書く場所'}>
        {variant === 'kinds'
          ? KINDS.map(([k, label]) => <button key={k} type="button" className={f.button} aria-pressed={!cross && kind === k}
            onClick={() => { setKind(k); setCross(false); }}>{label}</button>)
          : PLACES.map(([k, label]) => <button key={k} type="button" className={f.button} aria-pressed={place === k} onClick={() => setPlace(k)}>{label}</button>)}
      </div>
      <pre style={sqlBox} aria-label="組み立てた SQL">{cross ? 'SELECT c.cid, c.name, o.oid, o.cid FROM customers c CROSS JOIN orders o;' : sqlText(kind, p)}</pre>
      <Tables links={res.links} cross={cross} kind={kind} place={p} />
      <p className={f.status} aria-live="polite">{status}</p>
      {cross
        ? <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead><tr>{['c.cid', 'c.name', 'o.oid', 'o.cid', ''].map((c, k) => <th key={k} style={th}>{c}</th>)}</tr></thead>
            <tbody>{crossProduct().map(x => <tr key={`${x.i}-${x.j}`} style={x.match ? { fontWeight: 700 } : { color: 'var(--muted)', opacity: .6 }}>
              <td style={td}>{x.c.cid}</td><td style={td}>{x.c.name}</td><td style={td}>{x.o.oid}</td><td style={td}>{x.o.cid}</td>
              <td style={{ ...td, fontSize: '.8rem' }}>{x.match ? '残る' : 'cid が違う'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        : <ResultTable rows={res.rows} place={p} />}
      {!cross && <p className={f.readout}>ORDER BY がないので行の順番は保証されません（ここでは顧客の順に表示）。相手がいない側は NULL です。</p>}
      {variant === 'kinds' && <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={cross} onClick={() => { setCross(!cross); setKind('INNER'); }}>
          {cross ? 'INNER JOIN の結果に戻る' : 'すべての組み合わせを見る'}
        </button>
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'join-rows': () => <JoinRows variant="kinds" />,
  'join-rows-onwhere': () => <JoinRows variant="onwhere" />,
};
