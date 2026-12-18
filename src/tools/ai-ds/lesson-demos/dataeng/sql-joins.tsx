import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { CUSTOMERS, MIN_AMOUNT, ORDERS, crossProduct, customerName, join, sqlText, type CondPlace, type JoinKind, type JoinRow } from './sql-joins-math';

// dataeng/sql-joins' demos. join-rows (step 2): customers and orders side by side, the pairs the join links drawn as lines;
// INNER / LEFT / RIGHT / FULL OUTER change the lines, the result (NULL in grey) and its row count; "すべての組み合わせを見る"
// draws the 12 pairs of the cross product, of which INNER keeps 3. join-rows-onwhere (step 3): LEFT JOIN with o.amount >= 1000
// written nowhere, in ON or in WHERE (4, 3 or 1 rows), WHERE's rejects in grey with the reason.

const KINDS: [JoinKind, string][] = [['INNER', 'INNER'], ['LEFT', 'LEFT'], ['RIGHT', 'RIGHT'], ['FULL', 'FULL OUTER']];
const PLACES: CondPlace[] = ['none', 'on', 'where'];

const ja = {
  places: { none: '書かない', on: 'ON に書く', where: 'WHERE に書く' } as Record<CondPlace, string>,
  figure: '表 customers と表 orders、結びつく行の組を線で結んだ図',
  noMatch: '相手なし', noMatchShort: 'なし',
  why: '外れた理由：',
  whyNull: (min: number) => `o.amount が NULL なので、o.amount >= ${min} は UNKNOWN`,
  whyFalse: (amount: number, min: number) => `${amount} >= ${min} が偽（条件が偽）`,
  result: (n: number) => `結果は ${n} 行`,
  cross: (c: number, o: number, all: number, match: number) => `すべての組み合わせ（直積）は ${c} × ${o} = ${all} 組。c.cid = o.cid を満たすのは ${match} 組だけ`,
  kinds: { INNER: '（相手がいる組だけ）', LEFT: '（顧客の行はすべて残る）', RIGHT: '（注文の行はすべて残る）', FULL: '（両方の行がすべて残る）' } as Record<JoinKind, string>,
  onwhere: {
    none: '（LEFT JOIN だけ）', on: '（ON は結びつける相手を選ぶだけ。顧客の行はすべて残る）', where: '（WHERE は結合の後の行を絞る）',
  } as Record<CondPlace, string>,
  titleKinds: '結合の種類を切り替えて、残る行を見る',
  titleOnWhere: '条件を ON に書くか WHERE に書くかで、結果を見比べる',
  kindGroup: '結合の種類', placeGroup: '条件 o.amount >= 1000 を書く場所',
  sql: '組み立てた SQL',
  stays: '残る', otherCid: 'cid が違う',
  order: 'ORDER BY がないので行の順番は保証されません（ここでは顧客の順に表示）。相手がいない側は NULL です。',
  backToInner: 'INNER JOIN の結果に戻る', seeAll: 'すべての組み合わせを見る',
};
const T: Record<Lang, typeof ja> = {
  ja,
  en: {
    places: { none: 'Leave it out', on: 'Put it in ON', where: 'Put it in WHERE' },
    figure: 'Tables customers and orders, with lines joining the pairs of rows that are linked',
    noMatch: 'no match', noMatchShort: 'none',
    why: 'Why it was left out: ',
    whyNull: min => `o.amount is NULL, so o.amount >= ${min} is UNKNOWN`,
    whyFalse: (amount, min) => `${amount} >= ${min} is false (the condition is false)`,
    result: n => `The result is ${n} rows`,
    cross: (c, o, all, match) => `All combinations (the Cartesian product): ${c} × ${o} = ${all} pairs. Only ${match} of them satisfy c.cid = o.cid`,
    kinds: { INNER: ' (only pairs with a match)', LEFT: ' (every customer row remains)', RIGHT: ' (every order row remains)', FULL: ' (every row of both tables remains)' },
    onwhere: {
      none: ' (LEFT JOIN only)', on: ' (ON only chooses which rows to pair with. Every customer row remains)', where: ' (WHERE filters the rows after the join)',
    },
    titleKinds: 'Switch the kind of join and see which rows remain',
    titleOnWhere: 'Compare the results of writing the condition in ON or in WHERE',
    kindGroup: 'Kind of join', placeGroup: 'Where to write the condition o.amount >= 1000',
    sql: 'The assembled SQL',
    stays: 'remains', otherCid: 'cid differs',
    order: "With no ORDER BY, the order of the rows isn't guaranteed (shown here in customer order). The side with no match is NULL.",
    backToInner: 'Back to the INNER JOIN result', seeAll: 'See all combinations',
  },
  zh: {
    places: { none: '不写', on: '写在 ON 中', where: '写在 WHERE 中' },
    figure: '表 customers 和表 orders，用线连接配对的行',
    noMatch: '无匹配', noMatchShort: '无',
    why: '被排除的原因：',
    whyNull: min => `o.amount 是 NULL，所以 o.amount >= ${min} 为 UNKNOWN`,
    whyFalse: (amount, min) => `${amount} >= ${min} 为假（条件为假）`,
    result: n => `结果是 ${n} 行`,
    cross: (c, o, all, match) => `所有组合（直积）是 ${c} × ${o} = ${all} 组。满足 c.cid = o.cid 的只有 ${match} 组`,
    kinds: { INNER: '（只有有匹配对象的组合）', LEFT: '（顾客的行全部留下）', RIGHT: '（订单的行全部留下）', FULL: '（两边的行全部留下）' },
    onwhere: {
      none: '（只有 LEFT JOIN）', on: '（ON 只是选择配对的对象。顾客的行全部留下）', where: '（WHERE 筛选连接之后的行）',
    },
    titleKinds: '切换连接的种类，看哪些行留下',
    titleOnWhere: '比较条件写在 ON 中和写在 WHERE 中的结果',
    kindGroup: '连接的种类', placeGroup: '条件 o.amount >= 1000 写在哪里',
    sql: '组装好的 SQL',
    stays: '留下', otherCid: 'cid 不同',
    order: '没有 ORDER BY，所以行的顺序没有保证（这里按顾客的顺序显示）。没有匹配对象的一侧是 NULL。',
    backToInner: '回到 INNER JOIN 的结果', seeAll: '查看所有组合',
  },
};

const sqlBox: CSSProperties = {
  margin: 0, padding: '.6rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.85rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
};
const th: CSSProperties = { textAlign: 'left', padding: '.25rem .45rem', borderBottom: '1px solid var(--line)', color: 'var(--muted)', fontWeight: 600 };
const td: CSSProperties = { padding: '.25rem .45rem', borderBottom: '1px solid var(--line)' };
const tableStyle: CSSProperties = { borderCollapse: 'collapse', width: '100%', fontSize: '.9rem', fontVariantNumeric: 'tabular-nums' };

const Null = () => <span style={{ color: 'var(--muted)', fontStyle: 'italic' }}>NULL</span>;

function Tables({ links, cross, kind, place }: { links: [number, number][]; cross: boolean; kind: JoinKind; place: CondPlace }) {
  const lang = useLang(), t = T[lang];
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
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.figure}>
      <text x={0} y={14} className={f.tText}>customers c</text>
      <text x={rightX} y={14} className={f.tText}>orders o</text>
      {(['cid', 'name'] as const).map((c, k) => <text key={c} x={lc[k] + 4} y={top - 8} className={f.tMuted}>{c}</text>)}
      {(['oid', 'cid', 'amount'] as const).map((c, k) => <text key={c} x={rc[k] + 4} y={top - 8} className={f.tMuted}>{c}</text>)}
      {CUSTOMERS.map((c, i) => {
        const on = cross || linked(i, null) || keepLeft;
        return <g key={c.cid} opacity={on ? 1 : 0.4}>
          <rect x={0.5} y={top + i * rowH + 2} width={leftW - 1} height={rowH - 4} rx={4} className={linked(i, null) ? f.sAccent : f.sLine} />
          <text x={lc[0] + 6} y={y(i) + 4} className={f.tText}>{c.cid}</text>
          <text x={lc[1] + 4} y={y(i) + 4} className={f.tText}>{customerName(c.name, lang)}</text>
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
        {leftW >= 140 ? t.noMatch : t.noMatchShort}</text>)}
      {!cross && keepRight && ORDERS.map((o, j) => !linked(null, j) && <text key={o.oid} x={rightX - 6} y={y(j) + 4} textAnchor="end" className={f.tMuted}>{t.noMatch}</text>)}
    </svg>
  </div>;
}

function ResultTable({ rows, place }: { rows: JoinRow[]; place: CondPlace }) {
  const lang = useLang(), t = T[lang];
  return <div style={{ overflowX: 'auto' }}>
    <table style={tableStyle}>
      <thead><tr>{['c.cid', 'c.name', 'o.oid', 'o.amount'].map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, k) => {
          const out = !r.kept;
          const cells = [r.c?.cid, r.c ? customerName(r.c.name, lang) : undefined, r.o?.oid, r.o?.amount];
          return [
            <tr key={k} style={out ? { color: 'var(--muted)', opacity: .55 } : undefined}>
              {cells.map((v, n) => <td key={n} style={{ ...td, borderBottom: out ? 'none' : td.borderBottom }}>{v === undefined ? <Null /> : v}</td>)}
            </tr>,
            out && place === 'where' && <tr key={`${k}-why`} style={{ color: 'var(--muted)' }}>
              <td colSpan={4} style={{ ...td, paddingTop: 0, fontSize: '.8rem' }}>
                {t.why}{r.where === 'U' ? t.whyNull(MIN_AMOUNT) : t.whyFalse(r.o!.amount, MIN_AMOUNT)}
              </td>
            </tr>,
          ];
        })}
      </tbody>
    </table>
  </div>;
}

function JoinRows({ variant }: { variant: 'kinds' | 'onwhere' }) {
  const lang = useLang(), t = T[lang];
  const [kind, setKind] = useState<JoinKind>(variant === 'kinds' ? 'INNER' : 'LEFT');
  const [place, setPlace] = useState<CondPlace>('none');
  const [cross, setCross] = useState(false);
  const p = variant === 'onwhere' ? place : 'none';
  const res = join(kind, p);
  const n = res.result.length;

  let status = t.result(n);
  if (cross) status = t.cross(CUSTOMERS.length, ORDERS.length, crossProduct().length, crossProduct().filter(x => x.match).length);
  else if (variant === 'kinds') status += t.kinds[kind];
  else status += t.onwhere[p];

  return (
    <DemoCard title={variant === 'kinds' ? t.titleKinds : t.titleOnWhere}>
      <div className={f.row} role="group" aria-label={variant === 'kinds' ? t.kindGroup : t.placeGroup}>
        {variant === 'kinds'
          ? KINDS.map(([k, label]) => <button key={k} type="button" className={f.button} aria-pressed={!cross && kind === k}
            onClick={() => { setKind(k); setCross(false); }}>{label}</button>)
          : PLACES.map(k => <button key={k} type="button" className={f.button} aria-pressed={place === k} onClick={() => setPlace(k)}>{t.places[k]}</button>)}
      </div>
      <pre style={sqlBox} aria-label={t.sql}>{cross ? 'SELECT c.cid, c.name, o.oid, o.cid FROM customers c CROSS JOIN orders o;' : sqlText(kind, p)}</pre>
      <Tables links={res.links} cross={cross} kind={kind} place={p} />
      <p className={f.status} aria-live="polite">{status}</p>
      {cross
        ? <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead><tr>{['c.cid', 'c.name', 'o.oid', 'o.cid', ''].map((c, k) => <th key={k} style={th}>{c}</th>)}</tr></thead>
            <tbody>{crossProduct().map(x => <tr key={`${x.i}-${x.j}`} style={x.match ? { fontWeight: 700 } : { color: 'var(--muted)', opacity: .6 }}>
              <td style={td}>{x.c.cid}</td><td style={td}>{customerName(x.c.name, lang)}</td><td style={td}>{x.o.oid}</td><td style={td}>{x.o.cid}</td>
              <td style={{ ...td, fontSize: '.8rem' }}>{x.match ? t.stays : t.otherCid}</td>
            </tr>)}</tbody>
          </table>
        </div>
        : <ResultTable rows={res.rows} place={p} />}
      {!cross && <p className={f.readout}>{t.order}</p>}
      {variant === 'kinds' && <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={cross} onClick={() => { setCross(!cross); setKind('INNER'); }}>
          {cross ? t.backToInner : t.seeAll}
        </button>
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'join-rows': () => <JoinRows variant="kinds" />,
  'join-rows-onwhere': () => <JoinRows variant="onwhere" />,
};
