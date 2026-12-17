import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { LONG_RUN, ROI_INITIAL, ROI_PRESETS, lastWeekAverage, lift, periodAverage, roi, settled } from './value-creation-math';

// business/value-creation's demos. roi-calc (step 2): ROI and payback from the yearly cost and effect and the initial cost.
// novelty (step 5): a made-up lift that fades from 30% to 5% after launch; the average over the period used to decide,
// against its last week's and the long-run effect.

function RoiCalc() {
  const [cost, setCost] = useState<number>(ROI_INITIAL.cost);
  const [effect, setEffect] = useState<number>(ROI_INITIAL.effect);
  const [initial, setInitial] = useState<number>(ROI_INITIAL.initial);
  const r = roi(cost, effect, initial);
  const tone = r.roiPct > 1e-9 ? 'var(--success)' : r.roiPct < -1e-9 ? 'var(--error)' : 'var(--text)';
  const payback = r.payback.kind === 'never' ? null
    : r.payback.kind === 'none' ? '0 年（初期費用なし）'
      : r.payback.kind === 'over20' ? '20 年以上' : `${fmt(r.payback.years, 1)} 年`;

  return (
    <DemoCard title="費用と効果を動かして、ROI と回収期間を見る">
      <div className={f.readout} aria-live="polite">
        <span className={f.big} style={{ color: tone }}>ROI = ({effect} − {cost}) ÷ {cost} × 100 = {fmt(r.roiPct, 1)}%{r.roiPct < -1e-9 ? '（赤字）' : ''}</span>
        <span className={f.line}>効果 ÷ 費用の倍率：<b>{fmt(r.ratioPct, 1).replace(/\.0$/, '')}%</b>（ROI は倍率から 100% を引いた値）</span>
        <span className={f.line}>ROI は年間の費用と効果だけで計算。初期費用は回収期間にだけ使う</span>
      </div>
      <p className={f.status} data-tone={payback ? 'ok' : 'warn'}>
        {payback ? `回収期間 = ${initial} ÷ (${effect} − ${cost}) → ${payback}` : '毎年の利益が 0 以下なので回収できない'}
      </p>
      <div className={f.row}>
        {ROI_PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={p.cost === cost && p.effect === effect && p.initial === initial}
          onClick={() => { setCost(p.cost); setEffect(p.effect); setInitial(p.initial); }}>{p.label}</button>)}
      </div>
      <DemoStepper label="年間の費用" valueText={`${cost}万円`} min={100} max={2000} step={50} value={cost} onChange={setCost} />
      <DemoStepper label="年間の効果" valueText={`${effect}万円`} min={0} max={3000} step={50} value={effect} onChange={setEffect} />
      <p className={f.readout}>年間の効果は、費用を引く前の利益の増加です。</p>
      <details className={f.more}>
        <summary>初期費用を変える（いま {initial}万円）</summary>
        <DemoStepper label="初期費用" valueText={`${initial}万円`} min={0} max={3000} step={100} value={initial} onChange={setInitial} />
      </details>
    </DemoCard>
  );
}

const DAYS = 56; // days 0-55

function Novelty() {
  const [weeks, setWeeks] = useState(1);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const avg = periodAverage(weeks), last = lastWeekAverage(weeks), calm = settled(weeks);
  const w = Math.max(260, Math.min(width, 560)), h = 200, l = 36, r = 10, t = 10, b = 34;
  const X = (d: number) => l + (d / (DAYS - 1)) * (w - l - r);
  const Y = (v: number) => t + (h - t - b) * (1 - v / 30);
  const path = Array.from({ length: DAYS }, (_, d) => `${d ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(lift(d)).toFixed(1)}`).join('');
  const end = 7 * weeks - 1;
  const bars = [
    ['公開から選んだ期間の平均', avg],
    ['選んだ期間の最後の1週間の平均', last],
    ['長期の効果', LONG_RUN],
  ] as const;

  return (
    <DemoCard title="判断に使う期間を動かして、伸びの見積もりを比べる">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="公開後の日数と利用時間の伸び（比較群に対する%）の折れ線">
          <rect x={X(0)} y={t} width={X(end) - X(0)} height={h - t - b} className={f.fSoft} />
          {[0, 10, 20, 30].map(v => <g key={v}>
            <line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}%</text>
          </g>)}
          {[0, 7, 14, 21, 28, 35, 42, 49].map(d => <text key={d} x={X(d)} y={h - b + 16} textAnchor="middle" className={f.tMuted}>{d}</text>)}
          <text x={(l + w - r) / 2} y={h - 3} textAnchor="middle" className={f.tText}>公開後の日数 t</text>
          <line x1={l} x2={w - r} y1={Y(LONG_RUN)} y2={Y(LONG_RUN)} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <line x1={X(0)} x2={X(end)} y1={Y(avg)} y2={Y(avg)} className={f.sAccent} strokeWidth={2} strokeDasharray="6 3" />
          <path d={path} className={f.sAccent} strokeWidth={2.5} />
        </svg>
      </div>
      <p className={f.readout}>網かけ：判断に使う期間（0〜{end} 日目）　横の破線：その平均　点線：長期の効果 5%</p>
      <div style={{ display: 'grid', gap: '.4rem' }} aria-live="polite">
        {bars.map(([label, v]) => <div key={label} style={{ display: 'grid', gap: '.15rem' }}>
          <span className={f.readout}>{label}：<b>{fmt(v, 1)}%</b></span>
          <div style={{ height: 16, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(v / 30) * 100}%`, background: label === '長期の効果' ? 'var(--muted)' : 'var(--accent)' }} />
          </div>
        </div>)}
      </div>
      <p className={f.status} data-tone={calm ? 'ok' : undefined}>
        {calm ? '落ち着いた：最後の1週間の平均が、長期の効果から 0.5 ポイント以内です' : `まだ落ち着いていない：最後の1週間の平均が長期の効果より ${fmt(last - LONG_RUN, 1)} ポイント高い`}
      </p>
      <DemoStepper label="判断に使う期間" valueText={`${weeks}週`} min={1} max={8} step={1} value={weeks} onChange={setWeeks} />
      <p className={f.readout} style={{ fontSize: '.8rem' }}>数値は説明用の架空のモデル（伸び(t) = 5 ＋ 25 × exp(−t/7)）です。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'roi-calc': () => <RoiCalc />,
  'novelty': () => <Novelty />,
};
