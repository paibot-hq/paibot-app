import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { MAX_DETECTIONS, N_GT_MAX, N_GT_MIN, averagePrecision, tpCount } from './task-metrics-math';

// eval/task-metrics's demos. ap-ranking (step 2): one class's detections in order of confidence, each TP or FP (tap a chip
// to switch it), the precision at each rank, and the non-interpolated AP: the precisions at the TP ranks over the number of
// objects, drawn as the area under the precision-recall staircase.

const EXAMPLE = [true, false, true, true, false, false, true]; // 例題2, N_GT = 5: AP ≈ 0.598

function ApRanking() {
  const [flags, setFlags] = useState<boolean[]>(EXAMPLE);
  const [nGt, setNGt] = useState(5);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const tp = tpCount(flags);
  const full = tp >= nGt;
  const { rows, sum, ap } = averagePrecision(flags, nGt);
  const tpRows = rows.filter(r => r.tp);

  const toggle = (i: number) => {
    if (!flags[i] && full) return;
    setFlags(list => list.map((x, j) => j === i ? !x : x));
  };
  const load = (next: boolean[], gt: number) => { setFlags(next); setNGt(gt); };
  const isPreset = (next: boolean[], gt: number) => gt === nGt && next.length === flags.length && next.every((x, i) => x === flags[i]);

  // The precision-recall figure.
  const w = Math.min(Math.max(280, width), 420), h = Math.round(w * 0.72);
  const g = { l: 38, r: 12, t: 10, b: 36 };
  const X = (v: number) => g.l + v * (w - g.l - g.r), Y = (v: number) => g.t + (1 - v) * (h - g.t - g.b);
  let stair = `M${X(0)} ${Y(0)}`;
  tpRows.forEach((r, k) => { stair += `L${X(k / nGt)} ${Y(r.precision)}L${X((k + 1) / nGt)} ${Y(r.precision)}`; });
  stair += `L${X(tpRows.length / nGt)} ${Y(0)}Z`;

  const formula = tpRows.length === 0 ? `AP = 0 ÷ ${nGt} = 0`
    : `AP = (${tpRows.map(r => `${r.tpSoFar}/${r.rank}`).join(' + ')}) ÷ ${nGt} = ${fmt(sum, 3)} ÷ ${nGt} = ${fmt(ap, 3)}`;

  return (
    <DemoCard title="TP と FP を入れ替えて、AP の変わり方を見る">
      <p className={f.readout}>信頼度の高い順の判定です。チップをタップすると TP と FP が入れ替わります。</p>
      <div className={f.row}>
        {flags.map((x, i) => <button key={i} type="button" className={f.button} aria-pressed={x} disabled={!x && full}
          aria-label={`${i + 1}位：${x ? 'TP' : 'FP'}（タップで切り替え）`} onClick={() => toggle(i)}
          style={x ? { borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 700 } : undefined}>
          {i + 1}位 {x ? 'TP' : 'FP'}
        </button>)}
      </div>
      <p className={f.status} data-tone={full && flags.some(x => !x) ? 'warn' : undefined} aria-live="polite">
        {full && flags.some(x => !x) ? `正解物体は ${nGt} 個なので、TP はこれ以上増やせません` : ''}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={flags.length >= MAX_DETECTIONS} onClick={() => setFlags([...flags, false])}>検出を追加</button>
        <button type="button" className={f.button} disabled={flags.length <= 1} onClick={() => setFlags(flags.slice(0, -1))}>最後を削除</button>
      </div>
      <div className={f.stepper} style={{ display: 'flex', gap: '.35rem' }}>
        <span style={{ flex: '1 1 auto', fontSize: '.9rem' }}>正解物体の数 N<sub>GT</sub> <output>{nGt}</output></span>
        <button type="button" className={f.button} aria-label="正解物体の数を 1 減らす" disabled={nGt <= Math.max(N_GT_MIN, tp)}
          onClick={() => setNGt(Math.max(N_GT_MIN, tp, nGt - 1))}>−</button>
        <button type="button" className={f.button} aria-label="正解物体の数を 1 増やす" disabled={nGt >= N_GT_MAX}
          onClick={() => setNGt(Math.min(N_GT_MAX, nGt + 1))}>＋</button>
      </div>
      <table style={{ borderCollapse: 'collapse', fontSize: '.9rem', fontVariantNumeric: 'tabular-nums', margin: '.5rem 0' }}>
        <thead><tr>
          {['順位', '判定', 'その順位までの適合率'].map(hd => <th key={hd} style={{ padding: '.2rem .6rem', borderBottom: '1px solid var(--line)', textAlign: 'left' }}>{hd}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(r => <tr key={r.rank} style={r.tp ? { fontWeight: 700, color: 'var(--accent)' } : { color: 'var(--muted)' }}>
            <td style={{ padding: '.15rem .6rem' }}>{r.rank}</td>
            <td style={{ padding: '.15rem .6rem' }}>{r.tp ? 'TP' : 'FP'}</td>
            <td style={{ padding: '.15rem .6rem' }}>{r.tpSoFar}/{r.rank} = {fmt(r.precision, 3)}</td>
          </tr>)}
        </tbody>
      </table>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>AP = {fmt(ap, 3)}</span>
        <span className={f.line}>AP = (TP の行の適合率の和) ÷ N<sub>GT</sub></span>
        <span className={f.line}>{formula}</span>
        {tp < nGt && <span className={f.line}>見逃した {nGt - tp} 個は、足す側には何も加えず、分母にだけ入ります。</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`再現率と適合率の階段。塗った面積が AP = ${fmt(ap, 3)}`}>
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={X(0)} x2={X(1)} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={X(0) - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {Array.from({ length: nGt + 1 }, (_, k) => <g key={k}>
            <line x1={X(k / nGt)} x2={X(k / nGt)} y1={Y(0)} y2={Y(0) + 4} className={f.sMuted} />
            {(nGt <= 5 || k % 2 === 0 || k === nGt) && <text x={X(k / nGt)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>{k === 0 ? '0' : k === nGt ? '1' : `${k}/${nGt}`}</text>}
          </g>)}
          <path d={stair} className={f.fSoft} />
          <path d={stair} className={f.sAccent} strokeWidth={2} strokeLinejoin="round" />
          {rows.map(r => <circle key={r.rank} cx={X(r.recall)} cy={Y(r.precision)} r={r.tp ? 4.5 : 3.5}
            className={r.tp ? f.fAccent : f.sMuted} strokeWidth={1.5} />)}
          <text x={(X(0) + X(1)) / 2} y={h - 4} textAnchor="middle" className={f.tText}>再現率（TP の数 ÷ N<tspan baselineShift="sub" fontSize="9">GT</tspan>）</text>
          <text x={X(0) + 4} y={g.t + 13} className={f.tText}>適合率</text>
        </svg>
      </div>
      <p className={f.readout}>TP ごとに再現率が 1/{nGt} 進み、そのときの適合率の高さの帯を足した面積が AP です（白抜きの点は FP の順位）。</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={isPreset(Array(nGt).fill(true), nGt)}
          onClick={() => load(Array(nGt).fill(true), nGt)}>完ぺき</button>
        <button type="button" className={f.button} aria-pressed={isPreset(EXAMPLE, 5)} onClick={() => load(EXAMPLE, 5)}>例題</button>
        <button type="button" className={f.button} aria-pressed={isPreset([true, true], 4)} onClick={() => load([true, true], 4)}>見逃しあり</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ap-ranking': () => <ApRanking />,
};
