import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  COLS, FACE_PROBS, INDEPENDENT_COUNTS, MAX_ROLLS, MAX_TOTAL, MIN_TOTAL, ROWS, START_COUNTS, bump, colTotal, conditional,
  emptyRecord, expected, iconGrid, independenceDigits, independent, roll, rowTotal, total, type Counts,
} from './probability-math';

// stats/probability's demos. joint-table (step 2): 100 people as icons and as a 2×2 table; tapping a heading narrows the
// world to that row or column (the denominator), tapping a cell in it picks the numerator. dice-average (step 4): the
// running average of die rolls on a log scale of rolls, settling at the expected value 3.5 (4.5 for a loaded die).

const sameCounts = (a: Counts, b: Counts) => a.every((row, r) => row.every((x, k) => x === b[r][k]));

// A person: a head and shoulders, filled (bought) or outlined (did not); スマホ a round head in the accent colour, PC a
// square head in the text colour (the shape tells them apart where the colours are close).
function Person({ cx, cy, c, row, bought, faded }: { cx: number; cy: number; c: number; row: number; bought: boolean; faded?: boolean }) {
  const colour = row === 0 ? 'var(--accent)' : 'var(--text)';
  const paint = bought ? { fill: colour, stroke: 'none' } : { fill: 'none', stroke: colour, strokeWidth: 1.3 };
  return <g opacity={faded ? 0.16 : 1}>
    {row === 0 ? <circle cx={cx} cy={cy - c * 0.2} r={c * 0.16} style={paint} />
      : <rect x={cx - c * 0.15} y={cy - c * 0.35} width={c * 0.3} height={c * 0.3} style={paint} />}
    <rect x={cx - c * 0.25} y={cy + c * 0.02} width={c * 0.5} height={c * 0.3} rx={c * 0.14} style={paint} />
  </g>;
}

function JointTable() {
  const [counts, setCounts] = useState<Counts>(START_COUNTS);
  const [sel, setSel] = useState<{ r: number; k: number; given: 'row' | 'col' }>({ r: 0, k: 0, given: 'row' });
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const n = total(counts);
  const { cols, c } = iconGrid(n, width);
  const iconW = c * cols, iconH = Math.ceil(n / cols) * c;
  const inCondition = (r: number, k: number) => (sel.given === 'row' ? r === sel.r : k === sel.k);

  const icons: { r: number; k: number }[] = [];
  for (const [r, k] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) for (let i = 0; i < counts[r][k]; i++) icons.push({ r, k });

  const main = conditional(counts, sel.r, sel.k, sel.given);
  const other = conditional(counts, sel.r, sel.k, sel.given === 'row' ? 'col' : 'row');
  const name = (given: 'row' | 'col') => (given === 'row' ? `P(${COLS[sel.k]} | ${ROWS[sel.r]})` : `P(${ROWS[sel.r]} | ${COLS[sel.k]})`);
  const otherGiven = sel.given === 'row' ? 'col' : 'row';
  const show = (x: ReturnType<typeof conditional>) => (x.value === null ? null : `${x.num}/${x.den} = ${fmt(x.value)}`);

  const pPhone = rowTotal(counts, 0) / n, pBuy = colTotal(counts, 0) / n, pBoth = counts[0][0] / n;
  const indep = independent(counts);
  // Not independent, yet equal to 3 decimals: more decimals, and both as fractions over n², so that they read apart.
  const digits = independenceDigits(counts), exact = digits > 3;

  const cellStyle = { padding: '.15rem', textAlign: 'center' as const, borderTop: '1px solid var(--line)' };
  const btn = { width: '100%', padding: '.2rem .3rem', lineHeight: 1.25 };
  return (
    <DemoCard title="見出しで条件を選び、セルで分子を選ぶ">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={iconW} height={Math.max(c, iconH)} viewBox={`0 0 ${iconW} ${Math.max(c, iconH)}`} role="img"
          aria-label={`${n} 人のアイコン。条件（${sel.given === 'row' ? ROWS[sel.r] : COLS[sel.k]}）の外は薄く表示`}>
          {icons.map((icon, i) => <Person key={i} cx={(i % cols + 0.5) * c} cy={(Math.floor(i / cols) + 0.5) * c} c={c} row={icon.r}
            bought={icon.k === 0} faded={!inCondition(icon.r, icon.k)} />)}
        </svg>
      </div>
      <p className={f.readout}>丸い頭：<b style={{ color: 'var(--accent)' }}>スマホ</b>、四角い頭：<b>PC</b>、塗りつぶし：購入、線だけ：購入なし</p>
      <p className={f.readout} aria-live="polite">
        {main.value === null ? <span className={f.warnLine}>{name(sel.given)}：条件の人数が 0 なので定義できません</span>
          : <span className={f.big}>{name(sel.given)} = {show(main)}</span>}
        <span className={f.line}>
          逆向き {name(otherGiven)} = {show(other) ?? '定義できません（条件の人数が 0）'}
          {main.value !== null && other.value !== null && (main.den !== other.den ? `　分子は同じ ${main.num} 人、分母が違う` : `　分子は同じ ${main.num} 人、分母もこのときは同じ`)}
        </span>
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums' }}>
        <thead><tr>
          <th />
          {COLS.map((col, k) => <th key={col} style={{ padding: '.15rem' }}>
            <button type="button" className={f.button} style={btn} aria-pressed={sel.given === 'col' && sel.k === k}
              onClick={() => setSel({ r: sel.r, k, given: 'col' })}>{col}</button>
          </th>)}
          <th style={{ color: 'var(--muted)', fontWeight: 400 }}>計</th>
        </tr></thead>
        <tbody>
          {ROWS.map((row, r) => <tr key={row}>
            <th style={{ padding: '.15rem', borderTop: '1px solid var(--line)' }}>
              <button type="button" className={f.button} style={btn} aria-pressed={sel.given === 'row' && sel.r === r}
                onClick={() => setSel({ r, k: sel.k, given: 'row' })}>{row}</button>
            </th>
            {COLS.map((col, k) => <td key={col} style={cellStyle}>
              <button type="button" className={f.button} style={btn} disabled={!inCondition(r, k)} aria-pressed={sel.r === r && sel.k === k}
                aria-label={`${row}・${col}：${counts[r][k]} 人、確率 ${fmt(counts[r][k] / n)}`}
                onClick={() => setSel({ ...sel, r, k })}>{counts[r][k]} 人<br />{fmt(counts[r][k] / n)}</button>
            </td>)}
            <td style={{ ...cellStyle, color: 'var(--muted)' }}>{rowTotal(counts, r)} 人<br />{fmt(rowTotal(counts, r) / n)}</td>
          </tr>)}
          <tr>
            <th style={{ ...cellStyle, color: 'var(--muted)', fontWeight: 400 }}>計</th>
            {COLS.map((col, k) => <td key={col} style={{ ...cellStyle, color: 'var(--muted)' }}>{colTotal(counts, k)} 人<br />{fmt(colTotal(counts, k) / n)}</td>)}
            <td style={{ ...cellStyle, color: 'var(--muted)' }}>{n} 人<br />1</td>
          </tr>
        </tbody>
      </table>
      <div className={f.pair}>
        {ROWS.flatMap((row, r) => COLS.map((col, k) => <div key={`${r}${k}`} style={{ display: 'flex', alignItems: 'center', gap: '.35rem', margin: '.15rem 0' }}>
          <span style={{ flex: '1 1 auto', fontSize: '.9rem' }}>{row}・{col}</span>
          <button type="button" className={f.button} aria-label={`${row}・${col}を 1 人減らす`} disabled={counts[r][k] === 0 || n <= MIN_TOTAL}
            onClick={() => setCounts(bump(counts, r, k, -1))}>−</button>
          <output style={{ minWidth: '2.2em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{counts[r][k]}</output>
          <button type="button" className={f.button} aria-label={`${row}・${col}を 1 人増やす`} disabled={n >= MAX_TOTAL}
            onClick={() => setCounts(bump(counts, r, k, 1))}>＋</button>
        </div>))}
      </div>
      <div className={f.readout}>
        <div><b>独立なら</b> P(スマホ)P(購入) = {exact
          ? `${rowTotal(counts, 0)}/${n} × ${colTotal(counts, 0)}/${n} = ${rowTotal(counts, 0) * colTotal(counts, 0)}/${n * n}`
          : `${fmt(pPhone)} × ${fmt(pBuy)}`} = {fmt(pPhone * pBuy, digits)}</div>
        <div><b>実際の</b> P(スマホ, 購入) = {counts[0][0]}/{n} = {exact && `${counts[0][0] * n}/${n * n} = `}{fmt(pBoth, digits)}</div>
      </div>
      <p className={f.status} data-tone={indep ? 'ok' : undefined}>{indep ? '独立です（同時確率が積に等しい）。' : '独立ではありません（同時確率と積が違う）。'}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={sameCounts(counts, INDEPENDENT_COUNTS)} onClick={() => setCounts(INDEPENDENT_COUNTS)}>独立にする</button>
        <button type="button" className={f.button} aria-pressed={sameCounts(counts, START_COUNTS)} onClick={() => setCounts(START_COUNTS)}>最初の表に戻す</button>
      </div>
    </DemoCard>
  );
}

function DiceAverage() {
  const [loaded, setLoaded] = useState(false);
  const [record, setRecord] = useState(emptyRecord);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width);
  const mu = expected(loaded);
  const rolls = record.averages.length, full = rolls >= MAX_ROLLS;

  // The running average against the number of rolls (log scale 1-10000): one point per pixel column.
  const h1 = 200, g = { l: 28, r: 12, t: 10, b: 36 };
  const pw = w - g.l - g.r;
  const X = (k: number) => g.l + (Math.log10(k) / 4) * pw;
  const Y = (v: number) => g.t + (6 - v) / 5 * (h1 - g.t - g.b);
  let path = '', lastPx = -1;
  record.averages.forEach((v, i) => {
    const px = Math.round(X(i + 1));
    if (px === lastPx && i !== rolls - 1) return;
    lastPx = px;
    path += `${path ? 'L' : 'M'}${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`;
  });

  // The relative frequencies of the faces, against their true probabilities.
  const h2 = 150, g2 = { l: 34, r: 12, t: 10, b: 24 };
  const probs = loaded ? FACE_PROBS.loaded : FACE_PROBS.fair;
  const rel = record.counts.map(x => (rolls ? x / rolls : 0));
  const top = Math.ceil(Math.max(loaded ? 0.6 : 0.4, ...rel) * 10 - 1e-9) / 10;
  const slot = (w - g2.l - g2.r) / 6, bw = Math.min(36, slot * 0.6);
  const BX = (i: number) => g2.l + slot * (i + 0.5);
  const BY = (v: number) => g2.t + (1 - v / top) * (h2 - g2.t - g2.b);
  const yTicks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += top > 0.6 ? 0.2 : 0.1) yTicks.push(Math.round(v * 10) / 10);

  const go = (times: number) => setRecord(roll(record, times, loaded));
  const toggle = () => { setLoaded(!loaded); setRecord(emptyRecord()); };

  return (
    <DemoCard title="サイコロを振って、出た目の平均の動きを見る">
      <div className={`${f.row} ${f.strip}`}>
        {[1, 10, 100, 1000].map(t => <button key={t} type="button" className={f.button} disabled={full} onClick={() => go(t)}>{t}回振る</button>)}
        <button type="button" className={f.button} onClick={() => setRecord(emptyRecord())}>リセット</button>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>平均 {rolls ? record.averages[rolls - 1].toFixed(3) : '—'}</span>
        <span className={f.line}>回数 {rolls}　最後に出た目 {record.last ?? '—'}　期待値 {fmt(mu, 1)}</span>
      </p>
      {full && <p className={f.status} data-tone="warn">上限の 10000 回です</p>}
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label="振った回数（対数目盛）と、それまでに出た目の平均の折れ線">
          {[1, 2, 3, 4, 5, 6].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[1, 10, 100, 1000, 10000].map(k => <text key={k} x={X(k)} y={h1 - g.b + 16} textAnchor={k === 1 ? 'start' : k === 10000 ? 'end' : 'middle'} className={f.tMuted}>{k}</text>)}
          <text x={(g.l + w - g.r) / 2} y={h1 - 4} textAnchor="middle" className={f.tText}>振った回数（対数目盛）</text>
          <line x1={g.l} x2={w - g.r} y1={Y(mu)} y2={Y(mu)} className={`${f.sAccent} ${f.dash}`} strokeWidth={1.5} />
          <text x={w - g.r} y={Y(mu) - 5} textAnchor="end" className={f.tAccent}>期待値 {fmt(mu, 1)}</text>
          {rolls > 0 && <path d={path} className={f.sText} strokeWidth={1.8} strokeLinejoin="round" />}
          {rolls > 0 && <circle cx={X(rolls)} cy={Y(record.averages[rolls - 1])} r={4} className={f.fText} />}
          {!rolls && <text x={(g.l + w - g.r) / 2} y={Y(3.5) + 22} textAnchor="middle" className={f.tMuted}>まだ振っていません</text>}
        </svg>
      </div>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label="出た目ごとの相対度数の棒グラフと、本当の確率の線">
          {yTicks.map(v => <g key={v}>
            <line x1={g2.l} x2={w - g2.r} y1={BY(v)} y2={BY(v)} className={f.sLine} />
            <text x={g2.l - 6} y={BY(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 1)}</text>
          </g>)}
          {rel.map((v, i) => <g key={i}>
            <rect x={BX(i) - bw / 2} y={BY(v)} width={bw} height={BY(0) - BY(v)} className={f.fSoft} />
            <rect x={BX(i) - bw / 2} y={BY(v)} width={bw} height={BY(0) - BY(v)} className={f.sAccent} />
            <line x1={BX(i) - bw / 2 - 5} x2={BX(i) + bw / 2 + 5} y1={BY(probs[i])} y2={BY(probs[i])} className={`${f.sText} ${f.dash}`} strokeWidth={1.8} />
            <text x={BX(i)} y={h2 - 6} textAnchor="middle" className={f.tText}>{i + 1}</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout}>棒：出た目の相対度数　点線：{loaded ? '本当の確率（1〜5 は 1/10、6 は 1/2）' : '本当の確率 1/6'}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={loaded} onClick={toggle}>{loaded ? '公平なサイコロに戻す' : 'いかさまサイコロ'}</button>
      </div>
      {loaded && <p className={f.readout}>いかさまサイコロ：6 の確率 1/2、1〜5 は 1/10 ずつ（期待値 4.5）。切り替えると記録はリセットされます。</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'joint-table': () => <JointTable />,
  'dice-average': () => <DiceAverage />,
};
