import { useId, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { AHEAD, PAST, PERIODS, backwardMA, centeredMA, forecast, gapRange, lag, level, maxGap, sales, simulatePast, stationary, trend } from './time-series-math';

// stats/time-series's demos. decompose (step 0): three years of quarterly sales (trend 100 + 3t, a season, fixed noise)
// with a backward moving average of k periods over them and the true trend dashed. decompose:centered (step 2): the same
// data with the backward average of 4 periods or the centred 2×4 average, also on a multiplicative model. ar1 (step 3): an
// AR(1) series left of the last observation x_T and its forecasts to the right, which approach μ = c/(1 − φ) when |φ| < 1.

const T = {
  ja: {
    centeredExact: '中心化移動平均が真のトレンド 100 + 3t にぴったり重なります。',
    centeredMult: '季節性は大部分ならされますが、乗法モデルではトレンドにぴったりは重なりません。',
    centeredNoise: '中心化移動平均は、トレンドの近くで小さく揺れます（不規則変動が残るため）。',
    third: (v: string, tr: number) => `第3期の値：${v}（真のトレンド ${tr}）`, maxGap: (v: string) => `トレンドとの差：最大 ${v}`,
    k1: 'k = 1 では、移動平均は元の折れ線そのものです。',
    lagText: (l: string) => `遅れ (k − 1)/2 = ${l} 期。`,
    multClean: (hi: string, lo: string, l: string) => `季節の上下は大部分ならされますが、乗法モデルでは少し残ります（トレンドとの差 ${hi}〜${lo}）。遅れ (k − 1)/2 = ${l} 期。`,
    multNoise: (l: string) => `季節の上下はほとんど消えます（乗法モデルでは少し残ります）。遅れ (k − 1)/2 = ${l} 期。`,
    addClean: (d: string, l: string) => `季節の上下が消え、トレンドより ${d} 低く平行にずれます（遅れ (k − 1)/2 = ${l} 期）。`,
    addNoise: (l: string) => `季節の上下はほとんど消えます。遅れ (k − 1)/2 = ${l} 期。`,
    notMultiple: (l: string) => `k が周期 4 の倍数でないので、季節の波が残ります。遅れ (k − 1)/2 = ${l} 期。`,
    firstPeriods: (n: number) => `最初の ${n} 期は計算できないので、線を描きません。`,
    titleCentered: '後方移動平均と中心化移動平均を切り替えて比べる', titleBackward: '移動平均の期間 k を変えて、なめらかさと遅れを見る',
    edges: '最初と最後の2期は、前後の値が足りないため計算できません（灰色の帯）。',
    aria: '3年分の四半期売上の折れ線と、移動平均の線、真のトレンドの点線',
    legend: (avg: string, trendShown: boolean) => `横軸は期（4期で1年）。灰の折れ線：売上　青の太線：${avg}${trendShown ? '　点線：真のトレンド 100 + 3t' : ''}`,
    centeredName: '中心化移動平均（2×4）', backwardName: (k: number) => `後方移動平均（k = ${k}）`,
    period: '期間 k', k4: 'k = 4（周期と同じ）', kindGroup: '移動平均の種類',
    showTrend: '真のトレンドを表示', clean: '不規則変動なし', mult: '乗法モデルで作る',
    multNote: '乗法モデル：季節効果を第1〜第4四半期で 0.9, 0.95, 0.95, 1.2 倍にしています。',
    toMu: '予測値は μ に近づく',
    noLevel: '|φ| ≥ 1 では、予測値は一定の水準に近づいていきません（過去の値だけで決まる定常解がありません）',
    flat: 'φ = 1、c = 0：予測値は x_T のまま横ばいです。', drift: (c: string) => `φ = 1：予測値は毎期 c = ${c} ずつ動く直線です。`,
    arTitle: 'φ を変えて、予測値の近づき方を見る', outside: '（図の外）', forecasts: '予測値', colon: '：',
    offChart: '図の外に出ました（縦軸は −15〜15 で固定。線は端で切っています）',
    arAria: 'AR(1) のシミュレーション系列と、最後の観測値からの予測値の点線',
    simulation: 'シミュレーション', notDrawn: '（|φ| ≥ 1 では描きません）', forecast: '予測',
    arLegend: (ahead: number, mu: boolean) => `大きな点が最後の観測値 x_T、青の点線が ${ahead} 期先までの予測値${mu ? '、緑の点線が μ' : ''}です。`,
    phi0: '誤差なしで φ = 0 のときは、前の期の影響がなく毎期 μ なので、x_T に来る過去の線はありません。',
    noNoisePath: '誤差なしでは、μ へ近づいていく途中で x_T に来た線です（図の外の期は描きません）。',
    seeded: (past: number) => `シミュレーションは、乱数の種を固定した誤差で、x_T で終わる ${past} 期分を作っています。`,
    presets: 'φ のプリセット', noNoise: '誤差なし', moreParams: 'c と最後の観測値 x_T を変える',
    presetLabels: ['φ = 0.9 ゆっくり', 'φ = 0.2 すぐ', 'φ = −0.7 上下しながら', 'φ = 1 ランダムウォーク'],
    presetNotes: ['φ = 0.9：予測値は μ にゆっくり近づきます。', 'φ = 0.2：予測値は μ にすぐ近づきます。', 'φ = −0.7：予測値は μ の上下を行き来しながら近づきます。', 'φ = 1：ランダムウォークです。'],
  },
  en: {
    centeredExact: 'The centered moving average lies exactly on the true trend 100 + 3t.',
    centeredMult: "The seasonality is mostly smoothed out, but in the multiplicative model it doesn't lie exactly on the trend.",
    centeredNoise: 'The centered moving average wobbles a little near the trend (the irregular variation remains).',
    third: (v: string, tr: number) => `Value in period 3: ${v} (true trend ${tr})`, maxGap: (v: string) => `Gap to the trend: at most ${v}`,
    k1: 'With k = 1, the moving average is the original line itself.',
    lagText: (l: string) => `Lag (k − 1)/2 = ${l} periods.`,
    multClean: (hi: string, lo: string, l: string) => `The seasonal ups and downs are mostly smoothed out, but a little remains in the multiplicative model (gap to the trend ${hi} to ${lo}). Lag (k − 1)/2 = ${l} periods.`,
    multNoise: (l: string) => `The seasonal ups and downs almost vanish (a little remains in the multiplicative model). Lag (k − 1)/2 = ${l} periods.`,
    addClean: (d: string, l: string) => `The seasonal ups and downs vanish, and the line runs parallel to the trend, ${d} lower (lag (k − 1)/2 = ${l} periods).`,
    addNoise: (l: string) => `The seasonal ups and downs almost vanish. Lag (k − 1)/2 = ${l} periods.`,
    notMultiple: (l: string) => `k is not a multiple of the period 4, so the seasonal waves remain. Lag (k − 1)/2 = ${l} periods.`,
    firstPeriods: (n: number) => `The first ${n} ${n === 1 ? 'period' : 'periods'} can't be computed, so no line is drawn there.`,
    titleCentered: 'Switch between the trailing and the centered moving average and compare', titleBackward: 'Change the moving-average window k and see the smoothness and the lag',
    edges: "The first and last 2 periods can't be computed, since values before or after are missing (gray bands).",
    aria: 'Line of 3 years of quarterly sales, with the moving-average line and the true trend dotted',
    legend: (avg: string, trendShown: boolean) => `The horizontal axis is the period (4 periods = 1 year). Gray line: sales · Thick blue line: ${avg}${trendShown ? ' · Dotted: true trend 100 + 3t' : ''}`,
    centeredName: 'Centered moving average (2×4)', backwardName: (k: number) => `Trailing moving average (k = ${k})`,
    period: 'Window k', k4: 'k = 4 (same as the period)', kindGroup: 'Kind of moving average',
    showTrend: 'Show the true trend', clean: 'No irregular variation', mult: 'Use a multiplicative model',
    multNote: 'Multiplicative model: the seasonal effects for quarters 1 to 4 are ×0.9, 0.95, 0.95 and 1.2.',
    toMu: 'The forecasts approach μ',
    noLevel: "With |φ| ≥ 1, the forecasts don't approach a fixed level (there's no stationary solution determined by past values alone)",
    flat: 'φ = 1, c = 0: the forecasts stay flat at x_T.', drift: (c: string) => `φ = 1: the forecasts are a straight line moving c = ${c} each period.`,
    arTitle: 'Change φ and see how the forecasts approach', outside: ' (outside the figure)', forecasts: 'Forecasts', colon: ': ',
    offChart: 'It went outside the figure (the vertical axis is fixed at −15 to 15; the lines are cut at the edge)',
    arAria: 'A simulated AR(1) series, and the dotted forecasts from the last observation',
    simulation: 'Simulation', notDrawn: '(not drawn for |φ| ≥ 1)', forecast: 'Forecast',
    arLegend: (ahead: number, mu: boolean) => `The large dot is the last observation x_T, the blue dotted line the forecasts up to ${ahead} periods ahead${mu ? ', and the green dotted line μ' : ''}. `,
    phi0: "With no errors and φ = 0, the previous period has no effect and every period is μ, so there's no past line leading to x_T.",
    noNoisePath: 'With no errors, this is the line that reached x_T on its way toward μ (periods outside the figure are not drawn).',
    seeded: (past: number) => `The simulation makes ${past} periods ending at x_T, with errors from a fixed random seed.`,
    presets: 'φ presets', noNoise: 'No errors', moreParams: 'Change c and the last observation x_T',
    presetLabels: ['φ = 0.9 slowly', 'φ = 0.2 quickly', 'φ = −0.7 up and down', 'φ = 1 random walk'],
    presetNotes: ['φ = 0.9: the forecasts approach μ slowly.', 'φ = 0.2: the forecasts approach μ quickly.', 'φ = −0.7: the forecasts approach μ, going back and forth above and below it.', 'φ = 1: a random walk.'],
  },
  zh: {
    centeredExact: '中心化移动平均与真实趋势 100 + 3t 完全重合。',
    centeredMult: '季节性大部分被抹平了，但在乘法模型中并不与趋势完全重合。',
    centeredNoise: '中心化移动平均在趋势附近小幅摆动（因为不规则变动还在）。',
    third: (v: string, tr: number) => `第 3 期的值：${v}（真实趋势 ${tr}）`, maxGap: (v: string) => `与趋势之差：最大 ${v}`,
    k1: 'k = 1 时，移动平均就是原来的折线本身。',
    lagText: (l: string) => `滞后 (k − 1)/2 = ${l} 期。`,
    multClean: (hi: string, lo: string, l: string) => `季节的高低大部分被抹平了，但在乘法模型中还残留一点（与趋势之差 ${hi}～${lo}）。滞后 (k − 1)/2 = ${l} 期。`,
    multNoise: (l: string) => `季节的高低几乎消失（在乘法模型中还残留一点）。滞后 (k − 1)/2 = ${l} 期。`,
    addClean: (d: string, l: string) => `季节的高低消失了，线比趋势低 ${d}，平行错开（滞后 (k − 1)/2 = ${l} 期）。`,
    addNoise: (l: string) => `季节的高低几乎消失。滞后 (k − 1)/2 = ${l} 期。`,
    notMultiple: (l: string) => `k 不是周期 4 的倍数，所以季节的波动还在。滞后 (k − 1)/2 = ${l} 期。`,
    firstPeriods: (n: number) => `最初的 ${n} 期无法计算，所以不画线。`,
    titleCentered: '切换后向移动平均和中心化移动平均进行比较', titleBackward: '改变移动平均的期数 k，看平滑程度和滞后',
    edges: '最初和最后的 2 期因为前后的值不够，无法计算（灰色带）。',
    aria: '3 年的季度销售额折线、移动平均线，以及真实趋势的虚线',
    legend: (avg: string, trendShown: boolean) => `横轴是期（4 期为 1 年）。灰色折线：销售额　蓝色粗线：${avg}${trendShown ? '　虚线：真实趋势 100 + 3t' : ''}`,
    centeredName: '中心化移动平均（2×4）', backwardName: (k: number) => `后向移动平均（k = ${k}）`,
    period: '期数 k', k4: 'k = 4（与周期相同）', kindGroup: '移动平均的种类',
    showTrend: '显示真实趋势', clean: '无不规则变动', mult: '用乘法模型生成',
    multNote: '乘法模型：第 1～第 4 季度的季节效应分别为 0.9、0.95、0.95、1.2 倍。',
    toMu: '预测值接近 μ',
    noLevel: '|φ| ≥ 1 时，预测值不会接近一个固定的水平（不存在只由过去值决定的平稳解）',
    flat: 'φ = 1，c = 0：预测值保持在 x_T 不变。', drift: (c: string) => `φ = 1：预测值是每期变动 c = ${c} 的直线。`,
    arTitle: '改变 φ，看预测值如何接近', outside: '（在图外）', forecasts: '预测值', colon: '：',
    offChart: '超出了图的范围（纵轴固定为 −15～15，线在边上截断）',
    arAria: 'AR(1) 的模拟序列，以及从最后观测值出发的预测值虚线',
    simulation: '模拟', notDrawn: '（|φ| ≥ 1 时不画）', forecast: '预测',
    arLegend: (ahead: number, mu: boolean) => `大点是最后的观测值 x_T，蓝色虚线是到 ${ahead} 期之后的预测值${mu ? '，绿色虚线是 μ' : ''}。`,
    phi0: '无误差且 φ = 0 时，没有前一期的影响，每期都是 μ，所以没有通往 x_T 的过去的线。',
    noNoisePath: '无误差时，这是在接近 μ 的途中到达 x_T 的线（图外的期不画）。',
    seeded: (past: number) => `模拟用固定随机种子的误差，生成了以 x_T 结束的 ${past} 期数据。`,
    presets: 'φ 的预设', noNoise: '无误差', moreParams: '改变 c 和最后的观测值 x_T',
    presetLabels: ['φ = 0.9 缓慢', 'φ = 0.2 很快', 'φ = −0.7 上下摆动', 'φ = 1 随机游走'],
    presetNotes: ['φ = 0.9：预测值缓慢地接近 μ。', 'φ = 0.2：预测值很快接近 μ。', 'φ = −0.7：预测值在 μ 的上下来回摆动着接近。', 'φ = 1：这是随机游走。'],
  },
} satisfies Record<Lang, Record<string, unknown>>;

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
  const t = T[useLang()];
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
    status = clean && !mult ? t.centeredExact
      : mult ? t.centeredMult
        : t.centeredNoise;
    notes.push(t.third(fmt(avg[2]!), trend(3)), t.maxGap(fmt(maxGap(avg))));
  } else if (kk === 1) {
    status = t.k1;
  } else if (kk % 4 === 0 && mult) {
    // The multiplicative season is not cancelled exactly by the plain average: the gap to the trend still swings with it.
    const r = gapRange(avg);
    status = clean && r ? t.multClean(fmt(r.hi, 1), fmt(r.lo, 1), fmt(lag(kk), 1))
      : t.multNoise(fmt(lag(kk), 1));
  } else if (kk % 4 === 0) {
    status = clean ? t.addClean(fmt(3 * lag(kk), 1), fmt(lag(kk), 1))
      : t.addNoise(fmt(lag(kk), 1));
  } else {
    status = t.notMultiple(fmt(lag(kk), 1));
  }
  if (!useCentered && kk > 1) notes.push(t.firstPeriods(kk - 1));

  return (
    <DemoCard title={variant === 'centered' ? t.titleCentered : t.titleBackward}>
      <p className={f.status} aria-live="polite">{status}</p>
      {useCentered && <p className={f.readout}>{t.edges}</p>}
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria}>
          {useCentered && [[0, 2], [PERIODS - 2, PERIODS]].map(([a, b]) => <rect key={a} x={g.l + a * slot} y={g.t} width={(b - a) * slot}
            height={h - g.t - g.b} className={f.fMuted} fillOpacity={0.14} />)}
          {[90, 110, 130, 150].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[4, 8].map(q => <line key={q} x1={g.l + q * slot} x2={g.l + q * slot} y1={g.t} y2={h - g.b} className={`${f.sLine} ${f.dash}`} />)}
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
        <span className={f.line}>{t.legend(useCentered ? t.centeredName : t.backwardName(kk), showTrend)}</span>
        {notes.map(note => <span key={note} className={f.line}>{note}</span>)}
      </p>
      {variant === 'backward' && <>
        <DemoStepper label={t.period} valueText={String(k)} min={1} max={8} step={1} value={k} onChange={v => setK(clamp(Math.round(v), 1, 8))} />
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={k === 4} onClick={() => setK(4)}>{t.k4}</button>
        </div>
      </>}
      {variant === 'centered' && <div className={f.row} role="group" aria-label={t.kindGroup}>
        <button type="button" className={f.button} aria-pressed={!centered} onClick={() => setCentered(false)}>{t.backwardName(4)}</button>
        <button type="button" className={f.button} aria-pressed={centered} onClick={() => setCentered(true)}>{t.centeredName}</button>
      </div>}
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={showTrend} onClick={() => setShowTrend(!showTrend)}>{t.showTrend}</button>
        <button type="button" className={f.button} aria-pressed={clean} onClick={() => setClean(!clean)}>{t.clean}</button>
        {variant === 'centered' && <button type="button" className={f.button} aria-pressed={multiplicative} onClick={() => setMultiplicative(!multiplicative)}>{t.mult}</button>}
      </div>
      {mult && <p className={f.readout}>{t.multNote}</p>}
    </DemoCard>
  );
}

const AR_LO = -15, AR_HI = 15;
// The φ presets; their labels and notes are T's presetLabels and presetNotes, in this order.
const AR_PRESETS = [0.9, 0.2, -0.7, 1] as const;

function Ar1() {
  const t = T[useLang()];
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
  const presetIndex = AR_PRESETS.findIndex(p => Math.abs(phi - p) < 1e-9);
  let aheadPath = `M${X(PAST - 1).toFixed(1)},${Y(xT).toFixed(1)}`;
  ahead.forEach((v, i) => { aheadPath += `L${X(PAST + i).toFixed(1)},${Y(v).toFixed(1)}`; });

  let status: string;
  if (mu !== null) status = t.toMu;
  else status = t.noLevel;
  let walk = '';
  if (Math.abs(phi - 1) < 1e-9) walk = Math.abs(c) < 1e-9 ? t.flat : t.drift(fmt(c, 1));

  return (
    <DemoCard title={t.arTitle}>
      <p className={f.status} aria-live="polite">{status}</p>
      <p className={f.readout} aria-live="polite">
        {mu !== null && <span className={f.line}><b>μ</b> = c/(1 − φ) = {fmt(c, 1)}/(1 − {phi < 0 ? `(${fmt(phi)})` : fmt(phi)}) = {fmt(mu)}{muOff && t.outside}</span>}
        <span className={f.line}><b>{t.forecasts}</b>{t.colon}x_T = {fmt(xT)} → {ahead.slice(0, 4).map(v => fmt(v)).join(' → ')} → …</span>
        {presetIndex >= 0 && !walk && <span className={f.line}>{t.presetNotes[presetIndex]}</span>}
        {walk && <span className={f.line}>{walk}</span>}
        {offChart && <span className={f.warnLine}>{t.offChart}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.arAria}>
          <defs><clipPath id={clip}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          {[-15, -10, -5, 0, 5, 10, 15].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={X(PAST - 1)} x2={X(PAST - 1)} y1={g.t} y2={h - g.b} className={`${f.sMuted} ${f.dash}`} />
          <text x={X(PAST - 1)} y={h - g.b + 15} textAnchor="middle" className={f.tText}>T</text>
          <text x={X((PAST - 1) / 2)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{past ? t.simulation : t.notDrawn}</text>
          <text x={X(PAST + AHEAD / 2)} y={h - g.b + 15} textAnchor="middle" className={f.tMuted}>{t.forecast}</text>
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
      <p className={f.readout}>{t.arLegend(AHEAD, mu !== null)}{mu === null ? ''
        : noNoise ? (phi === 0 ? t.phi0 : t.noNoisePath)
          : t.seeded(PAST)}</p>
      <div className={f.row} role="group" aria-label={t.presets}>
        {AR_PRESETS.map((p, i) => <button key={p} type="button" className={f.button} aria-pressed={Math.abs(phi - p) < 1e-9}
          onClick={() => setPhi(p)}>{t.presetLabels[i]}</button>)}
      </div>
      <DemoStepper label="φ" valueText={fmt(phi)} min={-1.2} max={1.2} step={0.05} value={phi} onChange={v => setPhi(clamp(Number(v.toFixed(2)), -1.2, 1.2))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={noNoise} disabled={!stationary(phi)} onClick={() => setNoNoise(!noNoise)}>{t.noNoise}</button>
      </div>
      <details className={f.more}>
        <summary>{t.moreParams}</summary>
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
