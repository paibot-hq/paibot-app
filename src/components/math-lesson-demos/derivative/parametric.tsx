import { useId, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, K_MAX, slopeAt, tOf } from './parametric-math';
import { piText } from './transcendental-math';

// derivative/parametric's velocity demo (step 3): a point P on x = 3cos t, y = 2sin t (or x = 2sin t, y = sin 2t), its
// velocity arrow (half of (dx/dt, dy/dt)) and the tangent line, drawn to scale. Move t with the slider or by scrubbing
// the figure sideways; the arrow always lies on the tangent, which is vertical where dx/dt = 0.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '速度の矢印は、いつも接線の向き',
    aria: (c: string, t: string, s: string) => `曲線 ${c} の上の点 P、速度の矢印、接線の図。t = ${t}。${s}`,
    vertical: 'dx/dt = 0 なので傾きは求められません。dy/dt ≠ 0 なので接線は y 軸に平行です。',
    slope: (s: string) => `接線の傾き dy/dx = ${s}`,
    arrow: '矢印は速度 (dx/dt, dy/dt) の 0.5 倍。', hint: '図を横になぞっても t を動かせます。',
    less: 't を π/24 減らす', more: 't を π/24 増やす',
  },
  en: {
    title: 'The velocity arrow always points along the tangent line',
    aria: (c: string, t: string, s: string) => `The point P on the curve ${c}, its velocity arrow and the tangent line. t = ${t}. ${s}`,
    vertical: 'dx/dt = 0, so the slope cannot be found. dy/dt ≠ 0, so the tangent line is parallel to the y-axis.',
    slope: (s: string) => `Slope of the tangent line dy/dx = ${s}`,
    arrow: 'The arrow is 0.5 times the velocity (dx/dt, dy/dt). ', hint: 'You can also slide sideways across the figure to change t.',
    less: 'Decrease t by π/24', more: 'Increase t by π/24',
  },
  zh: {
    title: '速度箭头总是指向切线的方向',
    aria: (c: string, t: string, s: string) => `曲线 ${c} 上的点 P、速度箭头和切线的图。t = ${t}。${s}`,
    vertical: 'dx/dt = 0，所以求不出斜率。dy/dt ≠ 0，所以切线平行于 y 轴。',
    slope: (s: string) => `切线的斜率 dy/dx = ${s}`,
    arrow: '箭头是速度 (dx/dt, dy/dt) 的 0.5 倍。', hint: '在图上横向滑动也能改变 t。',
    less: '将 t 减少 π/24', more: '将 t 增加 π/24',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// A halo in the page's background colour, so a label stays legible where a line crosses it.
const HALO = { paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

// The shared stepper, but its buttons say "by π/24" (t moves in steps of π/24, kept as the integer k).
function PiStepper({ label, valueText, k, onChange, less, more }: {
  label: ReactNode; valueText: string; k: number; onChange: (k: number) => void; less: string; more: string;
}) {
  const id = useId();
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>{label} <output htmlFor={id}>{valueText}</output></label>
      <button type="button" className={f.button} aria-label={less} disabled={k <= 0} onClick={() => onChange(k - 1)}>−</button>
      <input id={id} type="range" min={0} max={K_MAX} step={1} value={k} aria-valuetext={`t = ${valueText}`} onChange={e => onChange(Number(e.target.value))} />
      <button type="button" className={f.button} aria-label={more} disabled={k >= K_MAX} onClick={() => onChange(k + 1)}>+</button>
    </div>
  );
}

function Velocity() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [k, setK] = useState(curve.k0);
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const pad = 6;
  const w = width, s = (w - 2 * pad) / (x1 - x0), h = Math.round((y1 - y0) * s + 2 * pad);
  const X = (x: number) => pad + (x - x0) * s;
  const Y = (y: number) => pad + (y1 - y) * s;
  const tt = tOf(k), px = curve.x(tt), py = curve.y(tt), vx = curve.dx(tt), vy = curve.dy(tt);
  const slope = slopeAt(curve, k);
  let path = '';
  for (let i = 0; i <= 240; i++) {
    const ti = 2 * Math.PI * i / 240;
    path += `${i ? 'L' : 'M'}${X(curve.x(ti)).toFixed(1)},${Y(curve.y(ti)).toFixed(1)}`;
  }
  // The tangent across the whole figure (clipped to its frame).
  const tangent = slope === null ? `M${X(px)},${Y(y0)}L${X(px)},${Y(y1)}`
    : `M${X(x0)},${Y(py + slope * (x0 - px))}L${X(x1)},${Y(py + slope * (x1 - px))}`;
  const ax = X(px + 0.5 * vx), ay = Y(py + 0.5 * vy);
  const tText = `${piText(k)} ≈ ${fmt(tt)}`;
  const state = slope === null ? t.vertical : t.slope(fmt(slope, 3));

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setK(clamp(d.k0 + Math.round((event.clientX - d.x) / 7), 0, K_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const pick = (i: number) => { setWhich(i); setK(CURVES[i].k0); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(curve.label, tText, state)}>
          <defs>
            <clipPath id={`${ids}c`}><rect x={pad} y={pad} width={w - 2 * pad} height={h - 2 * pad} /></clipPath>
            <marker id={`${ids}a`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0L10,5L0,10Z" style={{ fill: 'var(--error)' }} />
            </marker>
          </defs>
          <line x1={X(x0)} x2={X(x1)} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={Y(y0)} y2={Y(y1)} className={f.sMuted} />
          <path d={path} className={f.sMuted} strokeWidth={1.5} />
          <path d={tangent} clipPath={`url(#${ids}c)`} className={f.sAccent} strokeWidth={3} />
          <text x={X(x1) - 3} y={Y(0) + 15} textAnchor="end" className={f.tMuted} style={HALO}>x</text>
          <text x={X(0) + 6} y={Y(y1) + 12} className={f.tMuted} style={HALO}>y</text>
          <line x1={X(px)} y1={Y(py)} x2={ax} y2={ay} style={{ stroke: 'var(--error)', strokeWidth: 2.5 }} markerEnd={`url(#${ids}a)`} />
          <circle cx={X(px)} cy={Y(py)} r={6} className={f.fText} />
          <text x={X(px) + (px >= 0 ? -10 : 10)} y={Y(py) + (py >= 0 ? 18 : -10)} textAnchor={px >= 0 ? 'end' : 'start'} className={f.tText} style={HALO}>P</text>
        </svg>
      </div>
      <PiStepper label="t" valueText={piText(k)} k={k} onChange={v => setK(clamp(v, 0, K_MAX))} less={t.less} more={t.more} />
      <div className={f.row} role="group" aria-label="x(t), y(t)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>t = <b>{tText}</b>　P = ({fmt(px, 3)}, {fmt(py, 3)})</span>
        <span className={f.line}>dx/dt = <b>{fmt(vx, 3)}</b>　dy/dt = <b>{fmt(vy, 3)}</b></span>
        <span className={f.big}>{slope === null ? t.vertical : t.slope(fmt(slope, 3))}</span>
        <span className={f.line}>{t.arrow}{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'velocity': () => <Velocity />,
};
