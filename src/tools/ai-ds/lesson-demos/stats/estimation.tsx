import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { betaMode, choose, estimates, fitK, logChoose, logLik, mle, plainLik, relBeta, relLik, sci } from './estimation-math';

// stats/estimation's demos. likelihood-curve (step 0): the likelihood L(p) = p^k (1 − p)^(n − k) of k heads in n tosses
// (relative to its maximum) over the log likelihood, a point at p on both, the maximum at k/n; switched to the count's
// likelihood C(n, k)·L(p), the peak's height changes but not its place. likelihood-curve:prior (step 3): the likelihood, a
// Beta(a, b) prior and the posterior Beta(k + a, n − k + b), each scaled to a maximum of 1, with the MLE, the MAP and the
// posterior mean.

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

  return (
    <DemoCard title="p を動かして、尤度がいちばん高くなる場所を探す">
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{counts ? '尤度 C(n, k)·L(p)' : '相対尤度 L(p)/L(k/n)'}</b>（p = {p.toFixed(2)}）= {counts ? <Sci x={atP} /> : fmt(atP, 3)}</span>
        <span className={f.line}><b>対数尤度 log {counts ? 'C(n, k)·L(p)' : 'L(p)'}</b> = {fmt(logAtP)}</span>
      </p>
      <p className={f.status} aria-live="polite">
        {edge ? `境界で最大：最尤推定値 = k/n = ${k === 0 ? 0 : 1}` : `最尤推定値 = k/n = ${k}/${n} = ${fmt(hat)}`}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} {...scrub.handlers}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="尤度の曲線（上）と対数尤度の曲線（下）。p の位置の点と、最尤推定値の点線">
          <defs><clipPath id={clip}><rect x={g.l} y={low0} width={w - g.l - g.r} height={lowH} /></clipPath></defs>
          <text x={4} y={top0 - 10} className={f.tText}>{counts ? '尤度 C(n, k)·L(p)（実際の値）' : '尤度（最大を 1 にそろえる）'}</text>
          {ticksTop.map(t => <g key={`t${t}`}>
            <line x1={g.l} x2={w - g.r} y1={topY(t)} y2={topY(t)} className={f.sLine} />
            <text x={g.l - 5} y={topY(t) + 4} textAnchor="end" className={f.tMuted}>{counts ? t.toFixed(t === 0 ? 0 : 2) : fmt(t, t === 0 || t === 1 ? 0 : 1)}</text>
          </g>)}
          <path d={path(lik, 0, 1, X, topY, 300)} className={f.sAccent} strokeWidth={2.5} />
          <text x={4} y={low0 - 8} className={f.tText}>対数尤度 log {counts ? 'C(n, k)·L(p)' : 'L(p)'}</text>
          {ticksLow.map(t => <g key={`l${t}`}>
            <line x1={g.l} x2={w - g.r} y1={lowY(t)} y2={lowY(t)} className={f.sLine} />
            <text x={g.l - 5} y={lowY(t) + 4} textAnchor="end" className={f.tMuted}>{fmt(t, 0)}</text>
          </g>)}
          <path d={path(logv, 0.01, 0.99, X, lowY, 300)} clipPath={`url(#${clip})`} className={f.sAccent} strokeWidth={2.5} />
          <line x1={g.l} x2={w - g.r} y1={low0 + lowH} y2={low0 + lowH} className={f.sMuted} />
          {[0, 0.25, 0.5, 0.75, 1].map(t => <text key={t} x={X(t)} y={low0 + lowH + 16} textAnchor="middle" className={f.tMuted}>{t}</text>)}
          <line x1={X(hat)} x2={X(hat)} y1={top0} y2={low0 + lowH} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />
          <text x={X(hat) + (hat > 0.6 ? -5 : 5)} y={top0 + topH + 16} textAnchor={hat > 0.6 ? 'end' : 'start'} className={f.tText}>最尤推定値 {fmt(hat)}</text>
          <line x1={X(p)} x2={X(p)} y1={top0} y2={knobY} className={f.sMuted} strokeWidth={1} />
          <circle cx={X(p)} cy={topY(atP)} r={6} className={f.fAccent} />
          {!below && <circle cx={X(p)} cy={lowY(logAtP)} r={6} className={f.fAccent} />}
          {below && <text x={X(p)} y={low0 + lowH - 6} textAnchor={p > 0.5 ? 'end' : 'start'} className={f.tMuted}>図の下</text>}
          <g ref={scrub.gripRef} data-grip="" className={f.grip}>
            <circle cx={X(p)} cy={knobY} r={22} fill="transparent" />
            <circle cx={X(p)} cy={knobY} r={9} className={f.fText} fillOpacity={0.85} />
          </g>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>点線が最尤推定値 k/n = {fmt(hat)} です。丸をドラッグするか、図を横になぞって p を動かします。</span>
        {counts && <span className={f.line}>山の高さ：並び <Sci x={seqPeak} /> → 回数 <Sci x={countPeak} />（C({n}, {k}) = {choose(n, k).toLocaleString('en-US')} 倍）。山の位置は k/n = {fmt(hat)} のままです。</span>}
      </p>
      <DemoStepper label="投げた回数 n" valueText={String(n)} min={1} max={50} step={1} value={n} onChange={x => setNk(clamp(Math.round(x), 1, 50), k)} />
      <DemoStepper label="表の回数 k" valueText={String(k)} min={0} max={n} step={1} value={k} onChange={x => setK(fitK(n, Math.round(x)))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={counts} onClick={() => setCounts(!counts)}>並びではなく回数をデータにする</button>
      </div>
      <details className={f.more}>
        <summary>p をスライダーで細かく動かす</summary>
        <DemoStepper label="p" valueText={p.toFixed(2)} min={0.01} max={0.99} step={0.01} value={p} onChange={x => setP(clamp(Number(x.toFixed(2)), 0.01, 0.99))} />
      </details>
    </DemoCard>
  );
}

const PRIORS = [
  { label: '一様 Beta(1,1)', a: 1, b: 1 },
  { label: '0.5 付近を強く信じる Beta(10,10)', a: 10, b: 10 },
  { label: '表が出やすいと思う Beta(5,2)', a: 5, b: 2 },
] as const;

function LikelihoodPrior() {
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
    { name: '最尤', value: est.mle, cls: f.sMuted, text: f.tMuted, dash: '5 4', row: 0 },
    { name: 'MAP', value: est.map, cls: f.sAccent, text: f.tAccent, dash: undefined, row: 1 },
    { name: '平均', value: est.mean, cls: f.sText, text: f.tText, dash: '2 3', row: 2 },
  ];
  const setNk = (nn: number, kk: number) => { setN(nn); setK(fitK(nn, kk)); };
  const flatPrior = betaMode(a, b) === null;

  return (
    <DemoCard title="事前分布を変えて、MAP 推定値の引き戻され方を見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>最尤推定値</b> k/n = {fmt(est.mle)}</span>
        <span className={f.line}><b>MAP 推定値</b> (k + a − 1)/(n + a + b − 2) = {fmt(est.map)}{est.edge && '（事後分布は端で最大）'}</span>
        <span className={f.line}><b>事後平均</b> (k + a)/(n + a + b) = {fmt(est.mean)}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="尤度・事前分布・事後分布の曲線（どれも最大を 1 にそろえる）と、3つの推定値の縦線">
          {[0, 0.5, 1].map(t => <g key={t}>
            <line x1={g.l} x2={w - g.r} y1={Y(t)} y2={Y(t)} className={f.sLine} />
            <text x={g.l - 5} y={Y(t) + 4} textAnchor="end" className={f.tMuted}>{fmt(t, t === 0.5 ? 1 : 0)}</text>
          </g>)}
          {[0, 0.25, 0.5, 0.75, 1].map(t => <text key={t} x={X(t)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{t}</text>)}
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
        <span className={f.line}>灰：尤度、点線：事前分布 Beta({fmt(a, 1)}, {fmt(b, 1)}){flatPrior && '（平らなので一番上の線に重なります）'}、青：事後分布 Beta({fmt(pa, 1)}, {fmt(pb, 1)})。どれも最大を 1 にそろえています。</span>
      </p>
      <div className={f.row} role="group" aria-label="事前分布のプリセット">
        {PRIORS.map(x => <button key={x.label} type="button" className={f.button} aria-pressed={a === x.a && b === x.b}
          onClick={() => { setA(x.a); setB(x.b); }}>{x.label}</button>)}
      </div>
      <DemoStepper label="投げた回数 n" valueText={String(n)} min={1} max={50} step={1} value={n} onChange={x => setNk(clamp(Math.round(x), 1, 50), k)} />
      <DemoStepper label="表の回数 k" valueText={String(k)} min={0} max={n} step={1} value={k} onChange={x => setK(fitK(n, Math.round(x)))} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n * 10 > 50} onClick={() => setNk(n * 10, k * 10)}>データを10倍</button>
      </div>
      <p className={f.readout}>
        {n * 10 > 50 ? 'n を10倍すると 50 を超えるので、「データを10倍」は押せません。' : 'n と k を10倍すると、MAP 推定値が最尤推定値に近づきます。'}
        MAP と最尤推定値の差：{fmt(Math.abs(est.map - est.mle))}
      </p>
      <details className={f.more}>
        <summary>事前分布の a, b を細かく変える</summary>
        <DemoStepper label="a" valueText={fmt(a, 1)} min={1} max={10} step={0.5} value={a} onChange={x => setA(clamp(Number(x.toFixed(1)), 1, 10))} />
        <DemoStepper label="b" valueText={fmt(b, 1)} min={1} max={10} step={0.5} value={b} onChange={x => setB(clamp(Number(x.toFixed(1)), 1, 10))} />
        <p className={f.readout}>a, b は 1 以上だけを扱います（1 未満では端で密度が無限大になり、最頻値が1つに決まらないため）。</p>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'likelihood-curve': () => <LikelihoodCurve />,
  'likelihood-curve:prior': () => <LikelihoodPrior />,
};
