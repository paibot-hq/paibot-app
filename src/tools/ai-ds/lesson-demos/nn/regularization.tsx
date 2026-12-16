import { useMemo, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { EPOCHS, earlyStop, trainLoss, valLosses } from './regularization-math';

// nn/regularization's demos. early-stopping (step 5): training and validation loss over 100 epochs; with a patience, where
// training stops (the line) and the best epoch kept (the circle). The curves after the stop are drawn faint.

const Y_MAX = 0.9;

function EarlyStopping() {
  const [patience, setPatience] = useState(5);
  const [big, setBig] = useState(false);
  const vals = useMemo(() => valLosses(big), [big]);
  const { stop, best } = earlyStop(vals, patience);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, Math.min(width, 640)), h = Math.round(Math.min(280, Math.max(210, w * 0.62)));
  const g = { l: 38, r: 10, t: 10, b: 34 };
  const X = (e: number) => g.l + (e - 1) / (EPOCHS - 1) * (w - g.l - g.r);
  const Y = (v: number) => g.t + (1 - Math.min(Y_MAX, Math.max(0, v)) / Y_MAX) * (h - g.t - g.b);
  const end = stop ?? EPOCHS;
  const line = (ys: (e: number) => number, from: number, to: number) => {
    let d = '';
    for (let e = from; e <= to; e++) d += `${e === from ? 'M' : 'L'}${X(e).toFixed(1)} ${Y(ys(e)).toFixed(1)}`;
    return d;
  };
  const val = (e: number) => vals[e - 1];

  return (
    <DemoCard title="patience を変えて、止まる時点と使うパラメータを見る">
      <p className={f.readout} aria-live="polite">
        {stop === null
          ? <span className={f.big}>最後まで学習（停止せず）</span>
          : <span className={f.big}>{stop} エポックで停止（検証損失 {fmt(val(stop), 3)}）</span>}
        <span className={f.line}><b>保存される最良</b>：{best} エポック（検証損失 {fmt(val(best), 3)}）</span>
        {stop !== null && <span className={f.line}>{best} エポックのあと {patience} エポック続けて最良を下回らなかったので、{stop} エポックで止めました。</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`エポックごとの訓練損失と検証損失。${stop === null ? '停止せず' : `${stop} エポックで停止`}、最良は ${best} エポック`}>
          {[0, 0.2, 0.4, 0.6, 0.8].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v.toFixed(1)}</text>
          </g>)}
          {[1, 20, 40, 60, 80, 100].map(e => <text key={e} x={X(e)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{e}</text>)}
          <text x={(g.l + w - g.r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>エポック</text>
          {stop !== null && <rect x={X(stop)} y={g.t} width={X(EPOCHS) - X(stop)} height={h - g.t - g.b} className={f.fMuted} fillOpacity={0.08} />}
          <path d={line(trainLoss, 1, end)} className={f.sMuted} strokeWidth={2} />
          <path d={line(val, 1, end)} className={f.sAccent} strokeWidth={2.2} />
          {stop !== null && stop < EPOCHS && <>
            <path d={line(trainLoss, stop, EPOCHS)} className={f.sMuted} strokeWidth={2} strokeOpacity={0.3} />
            <path d={line(val, stop, EPOCHS)} className={f.sAccent} strokeWidth={2} strokeOpacity={0.3} />
          </>}
          {stop !== null && <>
            <line x1={X(stop)} x2={X(stop)} y1={g.t} y2={h - g.b} style={{ stroke: 'var(--error)' }} strokeWidth={2} />
            <text x={Math.min(X(stop) + 4, w - g.r - 40)} y={g.t + 13} className={f.tError}>停止</text>
          </>}
          <circle cx={X(best)} cy={Y(val(best))} r={6.5} className={f.sOk} strokeWidth={2.5} />
          <text x={X(best)} y={Y(val(best)) + 20} textAnchor="middle" className={f.tOk}>最良</text>
          <text x={w - g.r - 2} y={Y(trainLoss(EPOCHS)) - 6} textAnchor="end" className={f.tMuted}>訓練</text>
          <text x={w - g.r - 2} y={Y(val(EPOCHS)) - 6} textAnchor="end" className={f.tAccent}>検証</text>
        </svg>
      </div>
      <p className={f.readout}>縦の線が学習を止めた時点、丸が保存される最良のエポック（止めた時点までで検証損失が最小）です。止めた後ろの曲線は薄く描いています。</p>
      <DemoStepper label="patience" valueText={`${patience}`} min={1} max={20} step={1} value={patience} onChange={setPatience} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={big} onClick={() => setBig(!big)}>揺れを大きく</button>
      </div>
      {stop !== null && best < 25 && <p className={f.status} data-tone="warn">
        一時的な揺れで検証損失が上がっただけなのに、早く止まりすぎています（なめらかな曲線の最小は 29 エポック付近）。
      </p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'early-stopping': () => <EarlyStopping />,
};
