import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, cOf, chordSlope, isParallel } from './mean-value-math';

// univ-calculus/mean-value's secant demo (step 1): the chord AB of y = √x on 0 ≤ x ≤ 4 (or eˣ, or |x|) and the tangent at a
// point P(c, f(c)) inside. Drag P along the curve or use the slider; the tangent turns green where it is parallel to the
// chord. |x| has no such point: it is not differentiable at 0.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '接線が弦と平行になる点を探す',
    aria: (cv: string, c: string, s: string) => `${cv} のグラフと弦 AB、点 P での接線。c = ${c}。${s}`,
    grip: '点 P の位置 c', chord: '弦の傾き', tangent: '接線の傾き f′(c)', parallel: '弦と平行',
    kink: 'x = 0 で微分できない', noMvt: '区間の中に微分できない点があるので、平均値の定理は使えない',
    hint: '点 P をつかんで曲線に沿って動かせます。', sep: '、',
  },
  en: {
    title: 'Find a point where the tangent is parallel to the secant',
    aria: (cv: string, c: string, s: string) => `The graph of ${cv} with the secant AB and the tangent at P. c = ${c}. ${s}`,
    grip: 'Position c of the point P', chord: 'Slope of the secant', tangent: 'Slope of the tangent f′(c)', parallel: 'Parallel to the secant',
    kink: 'Not differentiable at x = 0', noMvt: 'There is a point inside the interval where f is not differentiable, so the mean value theorem does not apply',
    hint: 'Grab the point P to move it along the curve.', sep: ', ',
  },
  zh: {
    title: '寻找切线与弦平行的点',
    aria: (cv: string, c: string, s: string) => `${cv} 的图象、弦 AB 及点 P 处的切线。c = ${c}。${s}`,
    grip: '点 P 的位置 c', chord: '弦的斜率', tangent: '切线的斜率 f′(c)', parallel: '与弦平行',
    kink: '在 x = 0 处不可导', noMvt: '区间内有不可导的点，所以不能使用中值定理',
    hint: '可以抓住点 P 沿曲线移动。', sep: '，',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function MeanValue() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [k, setK] = useState(curve.k0);
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 24, r: 8, t: 8, b: 8 };
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (y - y0) / (y1 - y0) * (h - g.t - g.b);
  const c = cOf(curve, k), fc = curve.f(c), d = curve.df(c), m = chordSlope(curve), par = isParallel(curve, k);
  let path = '';
  for (let i = 0; i <= 240; i++) {
    const x = curve.a + (curve.b - curve.a) * i / 240;
    path += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(curve.f(x)).toFixed(1)}`;
  }
  const A = [curve.a, curve.f(curve.a)], B = [curve.b, curve.f(curve.b)];
  const tangent = d === null ? null : `M${X(x0)},${Y(fc + d * (x0 - c))}L${X(x1)},${Y(fc + d * (x1 - c))}`;
  const near = Math.abs(c - curve.a) < 0.25 || Math.abs(c - curve.b) < 0.25;
  const decimals = curve.key === 'exp' ? 3 : 2;
  const cText = fmt(c, decimals);
  const state = d === null ? t.kink : `${t.tangent} ${fmt(d, 4)}${par ? `${t.sep}${t.parallel}` : ''}`;

  // P follows the finger along the curve (snapped to the step); the rest of the figure scrolls the page.
  const svgRef = useRef<SVGSVGElement>(null);
  // `off`: how far (in x) the finger landed from P's centre, kept while it drags so that P does not jump.
  const drag = useRef<{ id: number; off: number } | null>(null);
  const xAt = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return x0 + ((event.clientX - rect.left) * (w / (rect.width || w)) - g.l) / (w - g.l - g.r) * (x1 - x0);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-grip]') || event.button) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, off: xAt(event) - c };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    setK(clamp(Math.round((xAt(event) - d.off - curve.a) / curve.step), 1, curve.kMax));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: ReactKeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setK(clamp(k + step, 1, curve.kMax));
  };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={t.aria(curve.label, cText, state)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <defs><clipPath id={ids}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={g.t} y2={h - g.b} className={f.sMuted} />
          <text x={w - g.r - 2} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 5} y={g.t + 11} className={f.tMuted}>y</text>
          <g clipPath={`url(#${ids})`}>
            <path d={path} className={f.sText} strokeWidth={2} />
            <line x1={X(A[0])} y1={Y(A[1])} x2={X(B[0])} y2={Y(B[1])} className={f.sMuted} strokeWidth={2} />
            {tangent && <path d={tangent} className={par ? f.sOk : f.sAccent} strokeWidth={par ? 3 : 2.5} />}
          </g>
          <circle cx={X(A[0])} cy={Y(A[1])} r={4} className={f.fMuted} />
          <circle cx={X(B[0])} cy={Y(B[1])} r={4} className={f.fMuted} />
          <text x={X(A[0]) - 6} y={Y(A[1]) + 16} textAnchor="end" className={f.tMuted}>A</text>
          <text x={X(B[0]) + 6} y={Y(B[1]) + 16} className={f.tMuted}>B</text>
          <g data-grip="" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={cOf(curve, 1)} aria-valuemax={cOf(curve, curve.kMax)}
            aria-valuenow={c} aria-valuetext={`c = ${cText}`} onKeyDown={onKey} style={{ outline: 'none' }}>
            <circle cx={X(c)} cy={Y(fc)} r={22} fill="transparent" />
            <circle cx={X(c)} cy={Y(fc)} r={8} className={par ? f.fOk : f.fAccent} />
          </g>
          <text x={X(c) - 10} y={Y(fc) + (near ? -16 : 18)} textAnchor="end" className={f.tText}>P</text>
        </svg>
      </div>
      <DemoStepper label="c" valueText={cText} min={cOf(curve, 1)} max={cOf(curve, curve.kMax)} step={curve.step} value={c}
        onChange={v => setK(clamp(Math.round((v - curve.a) / curve.step), 1, curve.kMax))} />
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((cv, i) => <button key={cv.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => { setWhich(i); setK(cv.k0); }}>
          {cv.label} ({fmt(cv.a, 0)} ≤ x ≤ {fmt(cv.b, 0)})</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.chord} = <b>{fmt(m, 4)}</b>　c = <b>{cText}</b></span>
        <span className={f.big} style={par ? { color: 'var(--success)' } : undefined}>{d === null ? t.kink : `${t.tangent} = ${fmt(d, 4)}`}{par && `　${t.parallel}`}</span>
        {!curve.smooth && <span className={f.warnLine}>{t.noMvt}</span>}
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'secant': () => <MeanValue />,
};
