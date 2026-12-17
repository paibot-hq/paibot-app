import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, formula, taylor, zeroCoefficient } from './taylor-math';

// series/taylor's degree demo (step 6): y = f(x) (thick) and its Maclaurin polynomial Tₙ (blue) for sin x, cos x, eˣ and
// 1/(1 + x²), Tₙ written out above. Raise the degree n with the slider and drag the point x₀ along the axis: for sin, cos
// and eˣ the overlap keeps widening, for 1/(1 + x²) Tₙ strays more and more outside |x| < 1.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '次数を上げると、どこまで関数に重なる？',
    aria: (fn: string, n: number, x: string, e: string) => `y = ${fn}（黒）と ${n} 次のマクローリン多項式（青）のグラフ。x₀ = ${x} での誤差 ${e}`,
    degree: '次数 n', grip: '点 x₀', zero: (n: number) => `${n} 次の係数は 0。1つ前と同じ式`,
    edge: '収束する範囲の端', all: 'すべての x で収束', error: '誤差', huge: '1000000 以上',
    hint: '横軸上の x₀ の丸をつかんで動かせます。',
  },
  en: {
    title: 'Raise the degree: how far does it overlap the function?',
    aria: (fn: string, n: number, x: string, e: string) => `y = ${fn} (black) and its Maclaurin polynomial of degree ${n} (blue). Error at x₀ = ${x}: ${e}`,
    degree: 'Degree n', grip: 'Point x₀', zero: (n: number) => `The degree-${n} coefficient is 0: the same formula as the one before`,
    edge: 'Edge of the range of convergence', all: 'Converges for every x', error: 'Error', huge: '1000000 or more',
    hint: 'Grab the circle x₀ on the horizontal axis to move it.',
  },
  zh: {
    title: '升高次数，会与函数重合到哪里？',
    aria: (fn: string, n: number, x: string, e: string) => `y = ${fn}（黑）及其 ${n} 次麦克劳林多项式（蓝）的图象。x₀ = ${x} 处的误差 ${e}`,
    degree: '次数 n', grip: '点 x₀', zero: (n: number) => `${n} 次的系数是 0，与前一个式子相同`,
    edge: '收敛范围的端点', all: '对所有 x 收敛', error: '误差', huge: '1000000 以上',
    hint: '可以抓住横轴上的 x₀ 圆点来移动它。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Degree() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [n, setN] = useState(curve.n0);
  const [kx, setKx] = useState(Math.round(curve.x0 * 20)); // x₀ = kx/20
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 26, r: 8, t: 8, b: 8 };
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (y - y0) / (y1 - y0) * (h - g.t - g.b);
  const Yc = (y: number) => clamp(Y(y), -2000, 2000);
  const kxMax = Math.round(curve.xMax * 20);
  const xp = kx / 20, fv = curve.f(xp), tv = taylor(curve.key, n, xp), err = Math.abs(fv - tv);
  let fPath = '', tPath = '';
  for (let i = 0; i <= 280; i++) {
    const x = x0 + (x1 - x0) * i / 280;
    fPath += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Yc(curve.f(x)).toFixed(1)}`;
    tPath += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Yc(taylor(curve.key, n, x)).toFixed(1)}`;
  }
  const inside = (y: number) => y >= y0 && y <= y1;
  const fy = Y(fv), ty = Y(tv), close = inside(fv) && inside(tv) && Math.abs(fy - ty) < 8;
  const errText = err >= 1e6 ? t.huge : fmt(err, 6);
  const bump = curve.key === 'bump';

  const svgRef = useRef<SVGSVGElement>(null);
  // `off`: how far (in x) the finger landed from the grip's centre, kept while it drags so that the grip does not jump.
  const drag = useRef<{ id: number; off: number } | null>(null);
  const xAt = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return x0 + ((event.clientX - rect.left) * (w / (rect.width || w)) - g.l) / (w - g.l - g.r) * (x1 - x0);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-grip]') || event.button) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, off: xAt(event) - xp };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    setKx(clamp(Math.round((xAt(event) - d.off) * 20), -kxMax, kxMax));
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
    setKx(clamp(kx + step, -kxMax, kxMax));
  };
  const pick = (i: number) => { setWhich(i); setN(CURVES[i].n0); setKx(Math.round(CURVES[i].x0 * 20)); };
  const xTicks = curve.key === 'sin' || curve.key === 'cos' ? [-6, -4, -2, 2, 4, 6] : curve.key === 'exp' ? [-2, -1, 1, 2] : [-1, 1];
  const yTicks = curve.key === 'exp' ? [2, 4, 6, 8] : [-1, 1];

  return (
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big} style={{ fontWeight: 600 }}>{formula(curve.key, n)}</span>
        {zeroCoefficient(curve.key, n) && <span className={f.line} style={{ fontSize: '.8rem' }}>{t.zero(n)}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={t.aria(curve.label, n, fmt(xp), errText)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <defs><clipPath id={ids}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          {yTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={g.t} y2={h - g.b} className={f.sMuted} />
          {xTicks.map(v => <text key={v} x={X(v)} y={Y(0) + 14} textAnchor="middle" className={f.tMuted}>{fmt(v, 0)}</text>)}
          {bump && <>
            {[-1, 1].map(v => <line key={v} x1={X(v)} x2={X(v)} y1={g.t + 16} y2={h - g.b} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />)}
            <text x={X(0)} y={g.t + 11} textAnchor="middle" className={f.tMuted}>{t.edge}</text>
          </>}
          <g clipPath={`url(#${ids})`}>
            <path d={fPath} className={f.sText} strokeWidth={3} />
            <path d={tPath} className={f.sAccent} strokeWidth={2} />
          </g>
          <line x1={X(xp)} x2={X(xp)} y1={g.t} y2={h - g.b} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          {inside(fv) && <circle cx={X(xp)} cy={fy} r={5} style={{ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />}
          {inside(tv) && <circle cx={X(xp)} cy={ty} r={close ? 7 : 5} style={close ? { fill: 'none', stroke: 'var(--accent)', strokeWidth: 2 } : { fill: 'var(--accent)', stroke: 'none' }} />}
          <g data-grip="" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={-curve.xMax} aria-valuemax={curve.xMax}
            aria-valuenow={xp} aria-valuetext={`x₀ = ${fmt(xp)}`} onKeyDown={onKey} style={{ outline: 'none' }}>
            <circle cx={X(xp)} cy={Y(0)} r={22} fill="transparent" />
            <circle cx={X(xp)} cy={Y(0)} r={14} style={{ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />
            <text x={X(xp)} y={Y(0) + 4} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>x₀</text>
          </g>
        </svg>
      </div>
      <DemoStepper label={t.degree} valueText={String(n)} min={0} max={curve.nMax} step={1} value={n} onChange={v => setN(clamp(v, 0, curve.nMax))} />
      <div role="group" aria-label="f(x)" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>n = <b>{n}</b>　x₀ = <b>{fmt(xp)}</b>{!bump && `　${t.all}`}</span>
        <span className={f.line}>f(x₀) = <b>{fmt(fv, 6)}</b>　T<sub>{n}</sub>(x₀) = <b>{fmt(tv, 6)}</b></span>
        <span className={f.big}>{t.error} |f(x₀) − T<sub>{n}</sub>(x₀)| = {errText}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'degree': () => <Degree />,
};
