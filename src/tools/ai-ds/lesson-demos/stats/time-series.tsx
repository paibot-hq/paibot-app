import { useId, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { AHEAD, PAST, PERIODS, backwardMA, centeredMA, forecast, gapRange, lag, level, maxGap, sales, simulatePast, stationary, trend } from './time-series-math';

// stats/time-series's demos. decompose (step 0): three years of quarterly sales (trend 100 + 3t, a season, fixed noise)
// with a backward moving average of k periods over them and the true trend dashed. decompose:centered (step 2): the same
// data with the backward average of 4 periods or the centred 2×4 average, also on a multiplicative model. ar1 (step 3): an
// AR(1) series left of the last observation x_T and its forecasts to the right, which approach μ = c/(1 − φ) when |φ| < 1.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');
const Y_LO = 85, Y_HI = 165; // the sales axis, fixed for every setting

function line(points: (number | null)[], X: (i: number) => number, Y: (v: number) => number) {
  let d = '', open = false;
  points.forEach((v, i) => {
    if (v === null) { open = false; return; }
    d += `${open ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
    open = true;
  });
  return d;
}

function Decompose({ variant }: { variant: 'backward' | 'centered' }) {
  const [k, setK] = useState(2);
  const [centered, setCentered] = useState(variant === 'centered');
  const [showTrend, setShowTrend] = useState(true);
  const [clean, setClean] = useState(false); // 不規則変動なし
  const [multiplicative, setMultiplicative] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width), h = Math.round(clamp(w * 0.62, 210, 290));
  const g = { l: 36, r: 10, t: 12, b: 34 };
  const X = (i: number) => g.l + (i + 0.5) / PERIODS * (w - g.l - g.r); // i = period − 1
  const Y = (v: number) => g.t + (Y_HI - clamp(v, Y_LO - 5, Y_HI + 5)) / (Y_HI - Y_LO) * (h - g.t - g.b);

  const mult = variant === 'centered' && multiplicative;
  const x = sales({ noise: !clean, multiplicative: mult });
  const kk = variant === 'centered' ? 4 : k;
  const useCentered = variant === 'centered' && centered;
  const avg = useCentered ? centeredMA(x) : backwardMA(x, kk);
  const trendLine = Array.from({ length: PERIODS }, (_, i) => trend(i + 1));
  const slot = (w - g.l - g.r) / PERIODS;

  let status: string;
  const notes: string[] = [];
  if (useCentered) {
    status = clean && !mult ? '中心化移動平均が真のトレンド 100 + 3t にぴったり重なります。'
      : mult ? '季節性は大部分ならされますが、乗法モデルではトレンドにぴったりは重なりません。'
        : '中心化移動平均は、トレンドの近くで小さく揺れます（不規則変動が残るため）。';
    notes.push(`第3期の値：${fmt(avg[2]!)}（真のトレンド ${trend(3)}）`, `トレンドとの差：最大 ${fmt(maxGap(avg))}`);
  } else if (kk === 1) {
    status = 'k = 1 では、移動平均は元の折れ線そのものです。';
  } else if (kk % 4 === 0 && mult) {
    // The multiplicative season is not cancelled exactly by the plain average: the gap to the trend still swings with it.
    const r = gapRange(avg);
    status = clean && r ? `季節の上下は大部分ならされますが、乗法モデルでは少し残ります（トレンドとの差 ${fmt(r.hi, 1)}〜${fmt(r.lo, 1)}）。遅れ (k − 1)/2 = ${fmt(lag(kk), 1)} 期。`
      : `季節の上下はほとんど消えます（乗法モデルでは少し残ります）。遅れ (k − 1)/2 = ${fmt(lag(kk), 1)} 期。`;
  } else if (kk % 4 === 0) {
    status = clean ? `季節の上下が消え、トレンドより ${fmt(3 * lag(kk), 1)} 低く平行にずれます（遅れ (k − 1)/2 = ${fmt(lag(kk), 1)} 期）。`
      : `季節の上下はほとんど消えます。遅れ (k − 1)/2 = ${fmt(lag(kk), 1)} 期。`;
  } else {
    status = `k が周期 4 の倍数でないので、季節の波が残ります。遅れ (k − 1)/2 = ${fmt(lag(kk), 1)} 期。`;
  }
  if (!useCentered && kk > 1) notes.push(`最初の ${kk - 1} 期は計算できないので、線を描きません。`);

  return (
    <DemoCard title={variant === 'centered' ? '後方移動平均と中心化移動平均を切り替えて比べる' : '移動平均の期間 k を変えて、なめらかさと遅れを見る'}>
      <p className={f.status} aria-live="polite">{status}</p>
      {useCentered && <p className={f.readout}>最初と最後の2期は、前後の値が足りないため計算できません（灰色の帯）。</p>}
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="3年分の四半期売上の折れ線と、移動平均の線、真のトレンドの点線">
          {useCentered && [[0, 2], [PERIODS - 2, PERIODS]].map(([a, b]) => <rect key={a} x={g.l + a * slot} y={g.t} width={(b - a) * slot}
            height={h - g.t - g.b} className={f.fMuted} fillOpacity={0.14} />)}
          {[90, 110, 130, 150].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[4, 8].map(t => <line key={t} x1={g.l + t * slot} x2={g.l + t * slot} y1={g.t} y2={h - g.b} className={`${f.sLine} ${f.dash}`} />)}
          <line x1={g.l} x2={w - g.r} y1={h - g.b} y2={h - g.b} className={f.sMuted} />
          {x.map((_, i) => <text key={i} x={X(i)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{i + 1}</text>)}
          {showTrend && <path d={line(trendLine, X, Y)} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />}
          <path d={line(x, X, Y)} className={f.sMuted} strokeWidth={1.5} />
          {x.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r={3} className={f.fMuted} />)}
          <path d={line(avg, X, Y)} className={f.sAccent} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
          {avg.map((v, i) => v !== null && <circle key={`a${i}`} cx={X(i)} cy={Y(v)} r={3.5} className={f.fAccent} />)}
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>横軸は期（4期で1年）。灰の折れ線：売上　青の太線：{useCentered ? '中心化移動平均（2×4）' : `後方移動平均（k = ${kk}）`}{showTrend && '　点線：真のトレンド 100 + 3t'}</span>
        {notes.map(note => <span key={note} className={f.line}>{note}</span>)}
      </p>
      {variant === 'backward' && <>
        <DemoStepper label="期間 k" valueText={String(k)} min={1} max={8} step={1} value={k} onChange={v => setK(clamp(Math.round(v), 1, 8))} />
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={k === 4} onClick={() => setK(4)}>k = 4（周期と同じ）</button>
        </div>
      </>}
      {variant === 'centered' && <div className={f.row} role="group" aria-label="移動平均の種類">
        <button type="button" className={f.button} aria-pressed={!centered} onClick={() => setCentered(false)}>後方移動平均（k = 4）</button>
        <button type="button" className={f.button} aria-pressed={centered} onClick={() => setCentered(true)}>中心化移動平均（2×4）</button>
      </div>}
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={showTrend} onClick={() => setShowTrend(!showTrend)}>真のトレンドを表示</button>
        <button type="button" className={f.button} aria-pressed={clean} onClick={() => setClean(!clean)}>不規則変動なし</button>
        {variant === 'centered' && <button type="button" className={f.button} aria-pressed={multiplicative} onClick={() => setMultiplicative(!multiplicative)}>乗法モデルで作る</button>}
      </div>
      {mult && <p className={f.readout}>乗法モデル：季節効果を第1〜第4四半期で 0.9, 0.95, 0.95, 1.2 倍にしています。</p>}
    </DemoCard>
  );
}

const AR_LO = -15, AR_HI = 15;
const AR_PRESETS = [
  { phi: 0.9, label: 'φ = 0.9 ゆっくり', note: 'φ = 0.9：予測値は μ にゆっくり近づきます。' },
  { phi: 0.2, label: 'φ = 0.2 すぐ', note: 'φ = 0.2：予測値は μ にすぐ近づきます。' },
  { phi: -0.7, label: 'φ = −0.7 上下しながら', note: 'φ = −0.7：予測値は μ の上下を行き来しながら近づきます。' },
  { phi: 1, label: 'φ = 1 ランダムウォーク', note: 'φ = 1：ランダムウォークです。' },
] as const;

function Ar1() {
  const [phi, setPhi] = useState(0.5);
  const [c, setC] = useState(1);
  const [xT, setXT] = useState(6);
  const [noNoise, setNoNoise] = useState(false);
  const clip = `ar1-clip-${safeId(useId())}`;
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width), h = Math.round(clamp(w * 0.66, 220, 300));
  const g = { l: 30, r: 10, t: 12, b: 30 };
  // Positions 0..39 are the past (x_T at 39) on the left 60%, 40..49 the forecasts 1..10 periods ahead on the right 40%.
  const plotW = w - g.l - g.r, split = g.l + 0.6 * plotW;
  const X = (i: number) => i <= PAST - 1 ? g.l + 6 + i / (PAST - 1) * (split - g.l - 6) : split + (i - PAST + 1) / AHEAD * (w - g.r - 6 - split);
  const Y = (v: number) => g.t + (AR_HI - clamp(v, -1e3, 1e3)) / (AR_HI - AR_LO) * (h - g.t - g.b);

  const mu = level(phi, c);
  const past = simulatePast(phi, c, xT, !noNoise);
  const ahead = forecast(phi, c, xT);
  const out = (v: number) => v < AR_LO || v > AR_HI;
  const muOff = mu !== null && out(mu);
  // Without errors the path is cut where it leaves the figure (earlier values null): its own off-chart part is no warning.
  const offChartPast = !noNoise && (past?.some(v => v !== null && out(v)) ?? false);
  const offChart = offChartPast || ahead.some(out);
  let pastPath = '';
  past?.forEach((v, i) => { if (v !== null) pastPath += `${pastPath ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; });
  const preset = AR_PRESETS.find(p => Math.abs(phi - p.phi) < 1e-9);
  let aheadPath = `M${X(PAST - 1).toFixed(1)},${Y(xT).toFixed(1)}`;
  ahead.forEach((v, i) => { aheadPath += `L${X(PAST + i).toFixed(1)},${Y(v).toFixed(1)}`; });

  let status: string;
  if (mu !== null) status = '予測値は μ に近づく';
  else status = '|φ| ≥ 1 では、予測値は一定の水準に近づいていきません（過去の値だけで決まる定常解がありません）';
  let walk = '';
  if (Math.abs(phi - 1) < 1e-9) walk = Math.abs(c) < 1e-9 ? 'φ = 1、c = 0：予測値は x_T のまま横ばいです。' : `φ = 1：予測値は毎期 c = ${fmt(c, 1)} ずつ動く直線です。`;

  return (
    <DemoCard title="φ を変えて、予測値の近づき方を見る">
      <p className={f.status} aria-live="polite">{status}</p>
      <p className={f.readout} aria-live="polite">
        {mu !== null && <span className={f.line}><b>μ</b> = c/(1 − φ) = {fmt(c, 1)}/(1 − {phi < 0 ? `(${fmt(phi)})` : fmt(phi)}) = {fmt(mu)}{muOff && '（図の外）'}</span>}
        <span className={f.line}><b>予測値</b>：x_T = {fmt(xT)} → {ahead.slice(0, 4).map(v => fmt(v)).join(' → ')} → …</span>
        {preset && !walk && <span className={f.line}>{preset.note}</span>}
        {walk && <span className={f.line}>{walk}</span>}
        {offChart && <span className={f.warnLine}>図の外に出ました（縦軸は −15〜15 で固定。線は端で切っています）</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="AR(1) のシミュレーション系列と、最後の観測値からの予測値の点線">
          <defs><clipPath id={clip}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          {[-15, -10, -5, 0, 5, 10, 15].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={X(PAST - 1)} x2={X(PAST - 1)} y1={g.t} y2={h - g.b} className={`${f.sMuted} ${f.dash}`} />
          <text x={X(PAST - 1)} y={h - g.b + 15} textAnchor="middle" className={f.tText}>T</text>
          <text x={X((PAST - 1) / 2)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{past ? 'シミュレーション' : '（|φ| ≥ 1 では描きません）'}</text>
          <text x={X(PAST + AHEAD / 2)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>予測</text>
          <g clipPath={`url(#${clip})`}>
            {mu !== null && !muOff && <>
              <line x1={g.l} x2={w - g.r} y1={Y(mu)} y2={Y(mu)} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} />
              <text x={g.l + 4} y={Y(mu) - 5} className={f.tOk}>μ</text>
            </>}
            {past && <path d={pastPath} className={f.sMuted} strokeWidth={1.6} strokeLinejoin="round" />}
            <path d={aheadPath} className={`${f.sAccent} ${f.dash}`} strokeWidth={2.5} />
            {ahead.map((v, i) => <circle key={i} cx={X(PAST + i)} cy={Y(v)} r={3} className={f.fAccent} />)}
            <circle cx={X(PAST - 1)} cy={Y(xT)} r={5} className={f.fText} />
          </g>
        </svg>
      </div>
      <p className={f.readout}>大きな点が最後の観測値 x_T、青の点線が {AHEAD} 期先までの予測値{mu !== null ? '、緑の点線が μ' : ''}です。{mu === null ? ''
        : noNoise ? (phi === 0 ? '誤差なしで φ = 0 のときは、前の期の影響がなく毎期 μ なので、x_T に来る過去の線はありません。' : '誤差なしでは、μ へ近づいていく途中で x_T に来た線です（図の外の期は描きません）。')
          : `シミュレーションは、乱数の種を固定した誤差で、x_T で終わる ${PAST} 期分を作っています。`}</p>
      <div className={f.row} role="group" aria-label="φ のプリセット">
        {AR_PRESETS.map(p => <button key={p.phi} type="button" className={f.button} aria-pressed={Math.abs(phi - p.phi) < 1e-9}
          onClick={() => setPhi(p.phi)}>{p.label}</button>)}
      </div>
      <DemoStepper label="φ" valueText={fmt(phi)} min={-1.2} max={1.2} step={0.05} value={phi} onChange={v => setPhi(clamp(Number(v.toFixed(2)), -1.2, 1.2))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={noNoise} disabled={!stationary(phi)} onClick={() => setNoNoise(!noNoise)}>誤差なし</button>
      </div>
      <details className={f.more}>
        <summary>c と最後の観測値 x_T を変える</summary>
        <DemoStepper label="c" valueText={fmt(c, 1)} min={-5} max={5} step={0.5} value={c} onChange={v => setC(clamp(Number(v.toFixed(1)), -5, 5))} />
        <DemoStepper label="x_T" valueText={fmt(xT, 1)} min={-10} max={10} step={0.5} value={xT} onChange={v => setXT(clamp(Number(v.toFixed(1)), -10, 10))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'decompose': () => <Decompose variant="backward" />,
  'decompose:centered': () => <Decompose variant="centered" />,
  'ar1': () => <Ar1 />,
};
