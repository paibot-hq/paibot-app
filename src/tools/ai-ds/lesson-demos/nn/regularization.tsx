import { useMemo, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { EPOCHS, earlyStop, trainLoss, valLosses } from './regularization-math';

// nn/regularization's demos. early-stopping (step 5): training and validation loss over 100 epochs; with a patience, where
// training stops (the line) and the best epoch kept (the circle). The curves after the stop are drawn faint.

const Y_MAX = 0.9;

interface Words {
  title: string; noStop: string; stopped: (e: number, v: string) => string; bestLabel: string; colon: string; best: (e: number, v: string) => string;
  why: (best: number, patience: number, stop: number) => string; aria: (stop: number | null, best: number) => string; epoch: string;
  stopMark: string; bestMark: string; train: string; val: string; legend: string; bigger: string; tooEarly: string;
}
const T = {
  ja: {
    title: 'patience を変えて、止まる時点と使うパラメータを見る',
    noStop: '最後まで学習（停止せず）',
    stopped: (e, v) => `${e} エポックで停止（検証損失 ${v}）`,
    bestLabel: '保存される最良', colon: '：', best: (e, v) => `${e} エポック（検証損失 ${v}）`,
    why: (b, p, s) => `${b} エポックのあと ${p} エポック続けて最良を下回らなかったので、${s} エポックで止めました。`,
    aria: (s, b) => `エポックごとの訓練損失と検証損失。${s === null ? '停止せず' : `${s} エポックで停止`}、最良は ${b} エポック`,
    epoch: 'エポック', stopMark: '停止', bestMark: '最良', train: '訓練', val: '検証',
    legend: '縦の線が学習を止めた時点、丸が保存される最良のエポック（止めた時点までで検証損失が最小）です。止めた後ろの曲線は薄く描いています。',
    bigger: '揺れを大きく',
    tooEarly: '一時的な揺れで検証損失が上がっただけなのに、早く止まりすぎています（なめらかな曲線の最小は 29 エポック付近）。',
  },
  en: {
    title: 'Change patience and see where training stops and which parameters are used',
    noStop: 'Trained to the end (no stop)',
    stopped: (e, v) => `Stopped at epoch ${e} (validation loss ${v})`,
    bestLabel: 'Best saved', colon: ': ', best: (e, v) => `epoch ${e} (validation loss ${v})`,
    why: (b, p, s) => `After epoch ${b}, ${p} epochs in a row did not beat the best, so training stopped at epoch ${s}.`,
    aria: (s, b) => `Training and validation loss by epoch. ${s === null ? 'No stop' : `Stopped at epoch ${s}`}; best at epoch ${b}`,
    epoch: 'Epoch', stopMark: 'Stop', bestMark: 'Best', train: 'Training', val: 'Validation',
    legend: 'The vertical line is where training stopped; the circle is the best epoch saved (the smallest validation loss up to the stop). The curves after the stop are drawn faint.',
    bigger: 'Bigger fluctuations',
    tooEarly: 'The validation loss only went up from a temporary fluctuation, yet training stopped too early (the smooth curve is lowest near epoch 29).',
  },
  zh: {
    title: '改变 patience，看停止的时刻和所用的参数',
    noStop: '学习到最后（没有停止）',
    stopped: (e, v) => `在第 ${e} 轮停止（验证损失 ${v}）`,
    bestLabel: '保存的最佳', colon: '：', best: (e, v) => `第 ${e} 轮（验证损失 ${v}）`,
    why: (b, p, s) => `第 ${b} 轮之后，连续 ${p} 轮都没有低于最佳值，所以在第 ${s} 轮停止。`,
    aria: (s, b) => `每个轮次的训练损失和验证损失。${s === null ? '没有停止' : `在第 ${s} 轮停止`}，最佳是第 ${b} 轮`,
    epoch: '轮次（epoch）', stopMark: '停止', bestMark: '最佳', train: '训练', val: '验证',
    legend: '竖线是停止学习的时刻，圆圈是保存的最佳轮次（到停止时为止验证损失最小）。停止之后的曲线画得较淡。',
    bigger: '加大波动',
    tooEarly: '验证损失只是因暂时的波动而上升，却停得太早了（平滑曲线的最小值在第 29 轮附近）。',
  },
} satisfies Record<Lang, Words>;

function EarlyStopping() {
  const t: Words = T[useLang()];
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
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        {stop === null
          ? <span className={f.big}>{t.noStop}</span>
          : <span className={f.big}>{t.stopped(stop, fmt(val(stop), 3))}</span>}
        <span className={f.line}><b>{t.bestLabel}</b>{t.colon}{t.best(best, fmt(val(best), 3))}</span>
        {stop !== null && <span className={f.line}>{t.why(best, patience, stop)}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria(stop, best)}>
          {[0, 0.2, 0.4, 0.6, 0.8].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v.toFixed(1)}</text>
          </g>)}
          {[1, 20, 40, 60, 80, 100].map(e => <text key={e} x={X(e)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{e}</text>)}
          <text x={(g.l + w - g.r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>{t.epoch}</text>
          {stop !== null && <rect x={X(stop)} y={g.t} width={X(EPOCHS) - X(stop)} height={h - g.t - g.b} className={f.fMuted} fillOpacity={0.08} />}
          <path d={line(trainLoss, 1, end)} className={f.sMuted} strokeWidth={2} />
          <path d={line(val, 1, end)} className={f.sAccent} strokeWidth={2.2} />
          {stop !== null && stop < EPOCHS && <>
            <path d={line(trainLoss, stop, EPOCHS)} className={f.sMuted} strokeWidth={2} strokeOpacity={0.3} />
            <path d={line(val, stop, EPOCHS)} className={f.sAccent} strokeWidth={2} strokeOpacity={0.3} />
          </>}
          {stop !== null && <>
            <line x1={X(stop)} x2={X(stop)} y1={g.t} y2={h - g.b} style={{ stroke: 'var(--error)' }} strokeWidth={2} />
            <text x={Math.min(X(stop) + 4, w - g.r - 40)} y={g.t + 13} className={f.tError}>{t.stopMark}</text>
          </>}
          <circle cx={X(best)} cy={Y(val(best))} r={6.5} className={f.sOk} strokeWidth={2.5} />
          <text x={X(best)} y={Y(val(best)) + 20} textAnchor="middle" className={f.tOk}>{t.bestMark}</text>
          <text x={w - g.r - 2} y={Y(trainLoss(EPOCHS)) - 6} textAnchor="end" className={f.tMuted}>{t.train}</text>
          <text x={w - g.r - 2} y={Y(val(EPOCHS)) - 6} textAnchor="end" className={f.tAccent}>{t.val}</text>
        </svg>
      </div>
      <p className={f.readout}>{t.legend}</p>
      <DemoStepper label="patience" valueText={`${patience}`} min={1} max={20} step={1} value={patience} onChange={setPatience} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={big} onClick={() => setBig(!big)}>{t.bigger}</button>
      </div>
      {stop !== null && best < 25 && <p className={f.status} data-tone="warn">
        {t.tooEarly}
      </p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'early-stopping': () => <EarlyStopping />,
};
