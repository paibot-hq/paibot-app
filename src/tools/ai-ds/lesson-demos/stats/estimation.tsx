import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { betaMode, choose, estimates, fitK, logChoose, logLik, mle, plainLik, relBeta, relLik, sci } from './estimation-math';

// stats/estimation's demos. likelihood-curve (step 0): the likelihood L(p) = p^k (1 − p)^(n − k) of k heads in n tosses
// (relative to its maximum) over the log likelihood, a point at p on both, the maximum at k/n; switched to the count's
// likelihood C(n, k)·L(p), the peak's height changes but not its place. likelihood-curve:prior (step 3): the likelihood, a
// Beta(a, b) prior and the posterior Beta(k + a, n − k + b), each scaled to a maximum of 1, with the MLE, the MAP and the
// posterior mean.

const T = {
  ja: {
    curveTitle: 'p を動かして、尤度がいちばん高くなる場所を探す',
    atP: (p: string) => `（p = ${p}）=`, likCount: '尤度 C(n, k)·L(p)', likRel: '相対尤度 L(p)/L(k/n)', logLik: '対数尤度 log',
    edgeMax: (v: number) => `境界で最大：最尤推定値 = k/n = ${v}`, mle: (k: number, n: number, v: string) => `最尤推定値 = k/n = ${k}/${n} = ${v}`,
    curveAria: '尤度の曲線（上）と対数尤度の曲線（下）。p の位置の点と、最尤推定値の点線',
    topCount: '尤度 C(n, k)·L(p)（実際の値）', topRel: '尤度（最大を 1 にそろえる）', mleMark: (v: string) => `最尤推定値 ${v}`,
    below: '図の下',
    dotted: (v: string) => `点線が最尤推定値 k/n = ${v} です。丸をドラッグするか、図を横になぞって p を動かします。`,
    peaks: (n: number, k: number, c: string, v: string) => [`山の高さ：並び `, ` → 回数 `, `（C(${n}, ${k}) = ${c} 倍）。山の位置は k/n = ${v} のままです。`] as const,
    tosses: '投げた回数 n', heads: '表の回数 k', countsData: '並びではなく回数をデータにする', fineP: 'p をスライダーで細かく動かす',
    priorTitle: '事前分布を変えて、MAP 推定値の引き戻され方を見る',
    mleBold: '最尤推定値', mapBold: 'MAP 推定値', edgePost: '（事後分布は端で最大）', meanBold: '事後平均',
    priorAria: '尤度・事前分布・事後分布の曲線（どれも最大を 1 にそろえる）と、3つの推定値の縦線',
    marks: ['最尤', 'MAP', '平均'],
    legend: (a: string, b: string, flat: boolean, pa: string, pb: string) => `灰：尤度、点線：事前分布 Beta(${a}, ${b})${flat ? '（平らなので一番上の線に重なります）' : ''}、青：事後分布 Beta(${pa}, ${pb})。どれも最大を 1 にそろえています。`,
    presets: '事前分布のプリセット', tenfold: 'データを10倍',
    tooBig: 'n を10倍すると 50 を超えるので、「データを10倍」は押せません。', closer: 'n と k を10倍すると、MAP 推定値が最尤推定値に近づきます。',
    diff: 'MAP と最尤推定値の差：', fineAB: '事前分布の a, b を細かく変える',
    abNote: 'a, b は 1 以上だけを扱います（1 未満では端で密度が無限大になり、最頻値が1つに決まらないため）。',
  },
  en: {
    curveTitle: 'Move p and find where the likelihood is highest',
    atP: (p: string) => ` (p = ${p}) =`, likCount: 'Likelihood C(n, k)·L(p)', likRel: 'Relative likelihood L(p)/L(k/n)', logLik: 'Log-likelihood log',
    edgeMax: (v: number) => `Largest at the edge: MLE = k/n = ${v}`, mle: (k: number, n: number, v: string) => `MLE = k/n = ${k}/${n} = ${v}`,
    curveAria: 'The likelihood curve (top) and the log-likelihood curve (bottom), with the points at p and a dotted line at the MLE',
    topCount: 'Likelihood C(n, k)·L(p) (actual values)', topRel: 'Likelihood (scaled to a maximum of 1)', mleMark: (v: string) => `MLE ${v}`,
    below: 'Below the figure',
    dotted: (v: string) => `The dotted line is the MLE k/n = ${v}. Drag the circle, or slide across the figure, to move p.`,
    peaks: (n: number, k: number, c: string, v: string) => [`Height of the peak: sequence `, ` → count `, ` (C(${n}, ${k}) = ${c} times as high). The peak stays at k/n = ${v}.`] as const,
    tosses: 'Tosses n', heads: 'Heads k', countsData: 'Use the count, not the sequence, as the data', fineP: 'Move p finely with a slider',
    priorTitle: 'Change the prior distribution and see how it pulls the MAP estimate back',
    mleBold: 'MLE', mapBold: 'MAP estimate', edgePost: ' (the posterior is largest at the edge)', meanBold: 'Posterior mean',
    priorAria: 'Curves of the likelihood, the prior and the posterior distributions (each scaled to a maximum of 1), and vertical lines at the 3 estimates',
    marks: ['MLE', 'MAP', 'Mean'],
    legend: (a: string, b: string, flat: boolean, pa: string, pb: string) => `Gray: likelihood; dotted: prior distribution Beta(${a}, ${b})${flat ? " (it's flat, so it lies on the top line)" : ''}; blue: posterior distribution Beta(${pa}, ${pb}). Each is scaled to a maximum of 1.`,
    presets: 'Prior distribution presets', tenfold: 'Data ×10',
    tooBig: 'Multiplying n by 10 would go over 50, so "Data ×10" is off. ', closer: 'Multiply n and k by 10, and the MAP estimate gets closer to the MLE. ',
    diff: 'Difference between the MAP estimate and the MLE: ', fineAB: "Change the prior's a and b finely",
    abNote: "Only a, b of 1 or more are allowed (below 1 the density is infinite at an edge, and there's no single mode).",
  },
  zh: {
    curveTitle: '移动 p，找出似然最高的位置',
    atP: (p: string) => `（p = ${p}）=`, likCount: '似然 C(n, k)·L(p)', likRel: '相对似然 L(p)/L(k/n)', logLik: '对数似然 log',
    edgeMax: (v: number) => `在边界处最大：最大似然估计值 = k/n = ${v}`, mle: (k: number, n: number, v: string) => `最大似然估计值 = k/n = ${k}/${n} = ${v}`,
    curveAria: '似然曲线（上）和对数似然曲线（下），p 处的点和最大似然估计值的虚线',
    topCount: '似然 C(n, k)·L(p)（实际值）', topRel: '似然（最大值统一为 1）', mleMark: (v: string) => `最大似然估计值 ${v}`,
    below: '在图的下方',
    dotted: (v: string) => `虚线是最大似然估计值 k/n = ${v}。拖动圆点，或在图上横向滑动来移动 p。`,
    peaks: (n: number, k: number, c: string, v: string) => [`峰的高度：序列 `, ` → 次数 `, `（C(${n}, ${k}) = ${c} 倍）。峰的位置仍在 k/n = ${v}。`] as const,
    tosses: '抛的次数 n', heads: '正面次数 k', countsData: '用次数而不是序列作为数据', fineP: '用滑块细调 p',
    priorTitle: '改变先验分布，看 MAP 估计值被拉回的情况',
    mleBold: '最大似然估计值', mapBold: 'MAP 估计值', edgePost: '（后验分布在端点处最大）', meanBold: '后验均值',
    priorAria: '似然、先验分布、后验分布的曲线（最大值都统一为 1），以及 3 个估计值的竖线',
    marks: ['最大似然', 'MAP', '均值'],
    legend: (a: string, b: string, flat: boolean, pa: string, pb: string) => `灰：似然，虚线：先验分布 Beta(${a}, ${b})${flat ? '（是平的，所以和最上面的线重合）' : ''}，蓝：后验分布 Beta(${pa}, ${pb})。最大值都统一为 1。`,
    presets: '先验分布的预设', tenfold: '数据扩大 10 倍',
    tooBig: 'n 扩大 10 倍会超过 50，所以不能点击“数据扩大 10 倍”。', closer: '把 n 和 k 扩大 10 倍，MAP 估计值就会接近最大似然估计值。',
    diff: 'MAP 与最大似然估计值之差：', fineAB: '细调先验分布的 a、b',
    abNote: 'a、b 只取 1 以上的值（小于 1 时端点处的密度为无穷大，众数无法唯一确定）。',
  },
} satisfies Record<Lang, Record<string, unknown>>;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

// Following a finger on a figure: from its grip at once, elsewhere only once it has moved 6px sideways (and more than up or
// down), so that a tap changes nothing and the page still scrolls. `onX` gets the pointer's x in the SVG's own units.
function useScrub(onX: (x: number) => void) {
  const drag = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);
  const follow = (event: ReactPointerEvent<HTMLDivElement>) => {
    const svg = event.currentTarget.querySelector('svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const units = svg.viewBox.baseVal?.width || rect.width;
    onX((event.clientX - rect.left) * (units / (rect.width || 1)));
  };
  const end = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    gripRef,
    handlers: {
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button) return;
        const onGrip = !!(event.target as Element).closest?.('[data-grip]');
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: onGrip };
        if (onGrip) {
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
          event.preventDefault();
        }
      },
      onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d || event.pointerId !== d.id) return;
        if (!d.on) {
          const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
          if (dy > 10 && dy > dx) { drag.current = null; return; }
          if (dx < 6 || dx < dy) return;
          d.on = true;
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
        }
        follow(event);
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}

// "0.267" from 0.001 up (to read against the axis' 0.15, 0.30), below that "1.2×10^−9" with the exponent raised.
function Sci({ x }: { x: number }) {
  if (plainLik(x)) return <>{x.toFixed(3)}</>;
  const { mant, exp } = sci(x);
  if (exp === 0) return <>{mant}</>;
  return <>{mant}×10<sup>{String(exp).replace('-', '−')}</sup></>;
}

function path(fn: (p: number) => number, a: number, b: number, X: (p: number) => number, Y: (v: number) => number, steps = 200) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const p = a + (b - a) * i / steps;
    const v = fn(p);
    if (!Number.isFinite(v)) continue;
    d += `${d ? 'L' : 'M'}${X(p).toFixed(1)},${Y(v).toFixed(1)}`;
  }
  return d;
}

function LikelihoodCurve() {
  const t = T[useLang()];
  const [n, setN] = useState(10);
  const [k, setK] = useState(3);
  const [p, setP] = useState(0.5);
  const [counts, setCounts] = useState(false);
  const clip = `lik-clip-${safeId(useId())}`;
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width);
  const g = { l: 46, r: 14 };
  const topH = 150, gap = 46, lowH = 150, top0 = 26;
  const low0 = top0 + topH + gap, h = low0 + lowH + 62;
  const X = (x: number) => g.l + x * (w - g.l - g.r);
  const scrub = useScrub(x => setP(clamp(Math.round((x - g.l) / (w - g.l - g.r) * 100) / 100, 0.01, 0.99)));

  const hat = mle(n, k);
  const lc = counts ? logChoose(n, k) : 0;
  const peak = Math.exp(logLik(hat, n, k) + lc); // the likelihood's maximum (of the sequence or of the count)
  const yMaxTop = counts ? Math.ceil(peak * 10 / 1.0001) / 10 : 1;
  const topY = (v: number) => top0 + topH - v / yMaxTop * topH;
  const lik = (q: number) => counts ? Math.exp(logLik(q, n, k) + lc) : relLik(q, n, k);
  const logv = (q: number) => logLik(q, n, k) + lc;
  const logPeak = logv(clamp(hat, 0.01, 0.99));
  const logTop = Math.ceil((logPeak + 0.5) / 5) * 5, logBottom = logTop - 20;
  const lowY = (v: number) => low0 + (logTop - v) / (logTop - logBottom) * lowH;
  const ticksTop = counts ? [0, yMaxTop / 2, yMaxTop] : [0, 0.5, 1];
  const ticksLow = [0, 1, 2, 3, 4].map(i => logTop - 5 * i);
  const knobY = low0 + lowH + 40;

  const atP = lik(p), logAtP = logv(p);
  const below = logAtP < logBottom;
  const edge = k === 0 || k === n;
  const seqPeak = Math.exp(logLik(hat, n, k)), countPeak = Math.exp(logLik(hat, n, k) + logChoose(n, k));

  const setNk = (nn: number, kk: number) => { setN(nn); setK(fitK(nn, kk)); };
  const peaks = t.peaks(n, k, choose(n, k).toLocaleString('en-US'), fmt(hat));

  return (
    <DemoCard title={t.curveTitle}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{counts ? t.likCount : t.likRel}</b>{t.atP(p.toFixed(2))} {counts ? <Sci x={atP} /> : fmt(atP, 3)}</span>
        <span className={f.line}><b>{t.logLik} {counts ? 'C(n, k)·L(p)' : 'L(p)'}</b> = {fmt(logAtP)}</span>
      </p>
      <p className={f.status} aria-live="polite">
        {edge ? t.edgeMax(k === 0 ? 0 : 1) : t.mle(k, n, fmt(hat))}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} {...scrub.handlers}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.curveAria}>
          <defs><clipPath id={clip}><rect x={g.l} y={low0} width={w - g.l - g.r} height={lowH} /></clipPath></defs>
          <text x={4} y={top0 - 10} className={f.tText}>{counts ? t.topCount : t.topRel}</text>
          {ticksTop.map(v => <g key={`t${v}`}>
            <line x1={g.l} x2={w - g.r} y1={topY(v)} y2={topY(v)} className={f.sLine} />
            <text x={g.l - 5} y={topY(v) + 4} textAnchor="end" className={f.tMuted}>{counts ? v.toFixed(v === 0 ? 0 : 2) : fmt(v, v === 0 || v === 1 ? 0 : 1)}</text>
          </g>)}
          <path d={path(lik, 0, 1, X, topY, 300)} className={f.sAccent} strokeWidth={2.5} />
          <text x={4} y={low0 - 8} className={f.tText}>{t.logLik} {counts ? 'C(n, k)·L(p)' : 'L(p)'}</text>
          {ticksLow.map(v => <g key={`l${v}`}>
            <line x1={g.l} x2={w - g.r} y1={lowY(v)} y2={lowY(v)} className={f.sLine} />
            <text x={g.l - 5} y={lowY(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <path d={path(logv, 0.01, 0.99, X, lowY, 300)} clipPath={`url(#${clip})`} className={f.sAccent} strokeWidth={2.5} />
          <line x1={g.l} x2={w - g.r} y1={low0 + lowH} y2={low0 + lowH} className={f.sMuted} />
          {[0, 0.25, 0.5, 0.75, 1].map(v => <text key={v} x={X(v)} y={low0 + lowH + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <line x1={X(hat)} x2={X(hat)} y1={top0} y2={low0 + lowH} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />
          <text x={X(hat) + (hat > 0.6 ? -5 : 5)} y={top0 + topH + 16} textAnchor={hat > 0.6 ? 'end' : 'start'} className={f.tText}>{t.mleMark(fmt(hat))}</text>
          <line x1={X(p)} x2={X(p)} y1={top0} y2={knobY} className={f.sMuted} strokeWidth={1} />
          <circle cx={X(p)} cy={topY(atP)} r={6} className={f.fAccent} />
          {!below && <circle cx={X(p)} cy={lowY(logAtP)} r={6} className={f.fAccent} />}
          {below && <text x={X(p)} y={low0 + lowH - 6} textAnchor={p > 0.5 ? 'end' : 'start'} className={f.tMuted}>{t.below}</text>}
          <g ref={scrub.gripRef} data-grip="" className={f.grip}>
            <circle cx={X(p)} cy={knobY} r={22} fill="transparent" />
            <circle cx={X(p)} cy={knobY} r={9} className={f.fText} fillOpacity={0.85} />
          </g>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.dotted(fmt(hat))}</span>
        {counts && <span className={f.line}>{peaks[0]}<Sci x={seqPeak} />{peaks[1]}<Sci x={countPeak} />{peaks[2]}</span>}
      </p>
      <DemoStepper label={t.tosses} valueText={String(n)} min={1} max={50} step={1} value={n} onChange={x => setNk(clamp(Math.round(x), 1, 50), k)} />
      <DemoStepper label={t.heads} valueText={String(k)} min={0} max={n} step={1} value={k} onChange={x => setK(fitK(n, Math.round(x)))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={counts} onClick={() => setCounts(!counts)}>{t.countsData}</button>
      </div>
      <details className={f.more}>
        <summary>{t.fineP}</summary>
        <DemoStepper label="p" valueText={p.toFixed(2)} min={0.01} max={0.99} step={0.01} value={p} onChange={x => setP(clamp(Number(x.toFixed(2)), 0.01, 0.99))} />
      </details>
    </DemoCard>
  );
}

const PRIORS: readonly { label: Record<Lang, string>; a: number; b: number }[] = [
  { label: { ja: '一様 Beta(1,1)', en: 'Uniform Beta(1,1)', zh: '均匀 Beta(1,1)' }, a: 1, b: 1 },
  { label: { ja: '0.5 付近を強く信じる Beta(10,10)', en: 'Strongly believe near 0.5 Beta(10,10)', zh: '坚信在 0.5 附近 Beta(10,10)' }, a: 10, b: 10 },
  { label: { ja: '表が出やすいと思う Beta(5,2)', en: 'Think heads is likely Beta(5,2)', zh: '认为容易出正面 Beta(5,2)' }, a: 5, b: 2 },
];

function LikelihoodPrior() {
  const lang = useLang(), t = T[lang];
  const [n, setN] = useState(3);
  const [k, setK] = useState(3);
  const [a, setA] = useState(2);
  const [b, setB] = useState(2);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width), h = Math.round(clamp(w * 0.62, 210, 290));
  const g = { l: 34, r: 14, t: 52, b: 30 };
  const X = (x: number) => g.l + x * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - v * (h - g.t - g.b);
  const est = estimates(n, k, a, b);
  const pa = k + a, pb = n - k + b;
  const marks = [
    { name: t.marks[0], value: est.mle, cls: f.sMuted, text: f.tMuted, dash: '5 4', row: 0 },
    { name: t.marks[1], value: est.map, cls: f.sAccent, text: f.tAccent, dash: undefined, row: 1 },
    { name: t.marks[2], value: est.mean, cls: f.sText, text: f.tText, dash: '2 3', row: 2 },
  ];
  const setNk = (nn: number, kk: number) => { setN(nn); setK(fitK(nn, kk)); };
  const flatPrior = betaMode(a, b) === null;

  return (
    <DemoCard title={t.priorTitle}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.mleBold}</b> k/n = {fmt(est.mle)}</span>
        <span className={f.line}><b>{t.mapBold}</b> (k + a − 1)/(n + a + b − 2) = {fmt(est.map)}{est.edge && t.edgePost}</span>
        <span className={f.line}><b>{t.meanBold}</b> (k + a)/(n + a + b) = {fmt(est.mean)}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.priorAria}>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, v === 0.5 ? 1 : 0)}</text>
          </g>)}
          {[0, 0.25, 0.5, 0.75, 1].map(v => <text key={v} x={X(v)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <path d={path(q => relLik(q, n, k), 0, 1, X, Y, 300)} className={f.sMuted} strokeWidth={2.5} />
          <path d={path(q => relBeta(q, a, b), 0, 1, X, Y, 300)} className={`${f.sText} ${f.dash}`} strokeWidth={1.8} />
          <path d={path(q => relBeta(q, pa, pb), 0, 1, X, Y, 300)} className={f.sAccent} strokeWidth={3} />
          {marks.map(m => <g key={m.name}>
            <line x1={X(m.value)} x2={X(m.value)} y1={g.t - 4 - (2 - m.row) * 14} y2={Y(0)} className={m.cls} strokeWidth={1.5} strokeDasharray={m.dash} />
            <text x={clamp(X(m.value), g.l + 14, w - g.r - 14)} y={g.t - 8 - (2 - m.row) * 14} textAnchor="middle" className={m.text}>{m.name}</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.legend(fmt(a, 1), fmt(b, 1), flatPrior, fmt(pa, 1), fmt(pb, 1))}</span>
      </p>
      <div className={f.row} role="group" aria-label={t.presets}>
        {PRIORS.map(x => <button key={x.label.ja} type="button" className={f.button} aria-pressed={a === x.a && b === x.b}
          onClick={() => { setA(x.a); setB(x.b); }}>{x.label[lang]}</button>)}
      </div>
      <DemoStepper label={t.tosses} valueText={String(n)} min={1} max={50} step={1} value={n} onChange={x => setNk(clamp(Math.round(x), 1, 50), k)} />
      <DemoStepper label={t.heads} valueText={String(k)} min={0} max={n} step={1} value={k} onChange={x => setK(fitK(n, Math.round(x)))} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n * 10 > 50} onClick={() => setNk(n * 10, k * 10)}>{t.tenfold}</button>
      </div>
      <p className={f.readout}>
        {n * 10 > 50 ? t.tooBig : t.closer}
        {t.diff}{fmt(Math.abs(est.map - est.mle))}
      </p>
      <details className={f.more}>
        <summary>{t.fineAB}</summary>
        <DemoStepper label="a" valueText={fmt(a, 1)} min={1} max={10} step={0.5} value={a} onChange={x => setA(clamp(Number(x.toFixed(1)), 1, 10))} />
        <DemoStepper label="b" valueText={fmt(b, 1)} min={1} max={10} step={0.5} value={b} onChange={x => setB(clamp(Number(x.toFixed(1)), 1, 10))} />
        <p className={f.readout}>{t.abNote}</p>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'likelihood-curve': () => <LikelihoodCurve />,
  'likelihood-curve:prior': () => <LikelihoodPrior />,
};
