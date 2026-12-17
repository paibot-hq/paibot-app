import { useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, slopeState, type SlopeState } from './extrema-math';

// derivative/extrema's slope-sign demo (step 1): P on y = f(x) with its tangent (green going up, red going down, grey when
// flat) over the graph of f′ (shaded green above the axis, red below). Drag P (or scrub the top figure sideways), or use
// the slider; at f′ = 0 the readout says whether it is a maximum, a minimum or neither.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '接線の傾きの符号と、グラフの上り坂・下り坂',
    top: (x: string, s: string) => `y = f(x) のグラフと点 P、P での接線。x = ${x}、${s}`,
    bottom: 'y = f′(x) のグラフ。x 軸より上は緑、下は赤',
    grip: '点 P の x', x: 'x',
    state: { up: '増加中（f′(x) > 0）', down: '減少中（f′(x) < 0）', flat: '接線が水平（f′(x) = 0）' } satisfies Record<SlopeState, string>,
    max: '極大：前後で f′ が + → −', min: '極小：前後で f′ が − → +', none: '接線は水平だが、前後で f′ はどちらも + なので極値ではない',
    hint: '点 P をつかんで（または図を横になぞって）動かせます。',
  },
  en: {
    title: 'The sign of the tangent\'s slope and the uphill and downhill stretches',
    top: (x: string, s: string) => `The graph of y = f(x) with the point P and the tangent line at P. x = ${x}, ${s}`,
    bottom: 'The graph of y = f′(x): green above the x-axis, red below',
    grip: 'x of the point P', x: 'x',
    state: { up: 'Increasing (f′(x) > 0)', down: 'Decreasing (f′(x) < 0)', flat: 'Tangent line is horizontal (f′(x) = 0)' } satisfies Record<SlopeState, string>,
    max: 'Local maximum: f′ goes + → − across it', min: 'Local minimum: f′ goes − → + across it', none: 'The tangent is horizontal, but f′ is + on both sides, so this is not an extremum',
    hint: 'Grab the point P (or slide sideways across the figure) to move it.',
  },
  zh: {
    title: '切线斜率的符号与图像的上坡、下坡',
    top: (x: string, s: string) => `y = f(x) 的图像、点 P 及 P 处的切线。x = ${x}，${s}`,
    bottom: 'y = f′(x) 的图像，x 轴上方为绿色，下方为红色',
    grip: '点 P 的 x', x: 'x',
    state: { up: '递增中（f′(x) > 0）', down: '递减中（f′(x) < 0）', flat: '切线水平（f′(x) = 0）' } satisfies Record<SlopeState, string>,
    max: '极大，两侧 f′ 由 + 变 −', min: '极小，两侧 f′ 由 − 变 +', none: '切线水平，但两侧 f′ 都是 +，所以不是极值',
    hint: '可以抓住点 P（或在图上横向滑动）来移动它。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const TONE: Record<SlopeState, string> = { up: 'var(--success)', down: 'var(--error)', flat: 'var(--muted)' };

function SlopeSign() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [k, setK] = useState(curve.k0);
  const clipUp = useId(), clipDown = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h1 = 220, h2 = 140;
  const g = { l: 28, r: 8, t: 8, b: 8 };
  const [x0, x1] = curve.xView;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y1 = (y: number) => h1 - g.b - (y - curve.yTop[0]) / (curve.yTop[1] - curve.yTop[0]) * (h1 - g.t - g.b);
  const Y2 = (y: number) => h2 - g.b - (y - curve.yBottom[0]) / (curve.yBottom[1] - curve.yBottom[0]) * (h2 - g.t - g.b);
  const x = k / 20, fx = curve.f(x), dfx = curve.df(x), state = slopeState(curve, k);
  const flat = curve.flat[k];

  // The curves over the whole range of P (x from kMin/20 to kMax/20).
  let top = '', bottom = '';
  const a = curve.kMin / 20, b = curve.kMax / 20;
  for (let i = 0; i <= 160; i++) {
    const xi = a + (b - a) * i / 160;
    top += `${i ? 'L' : 'M'}${X(xi).toFixed(1)},${Y1(curve.f(xi)).toFixed(1)}`;
    bottom += `${i ? 'L' : 'M'}${X(xi).toFixed(1)},${Y2(curve.df(xi)).toFixed(1)}`;
  }
  const area = `${bottom}L${X(b)},${Y2(0)}L${X(a)},${Y2(0)}Z`;
  // The tangent: 90px on screen, centred at P, along the screen vector (sx, −sy·f′).
  const sx = (w - g.l - g.r) / (x1 - x0), sy = (h1 - g.t - g.b) / (curve.yTop[1] - curve.yTop[0]);
  const len = Math.hypot(sx, sy * dfx), ux = 45 * sx / len, uy = -45 * sy * dfx / len;
  const px = X(x), py = Y1(fx);
  // P's name sits 17px off the tangent, on its upper side (the lower one near the top), never past the frame.
  const nx = -uy / 45, ny = ux / 45, up = ny < 0 ? 1 : -1, side = py - 26 < g.t ? -up : up;
  const label = { x: clamp(px + side * 17 * nx, g.l + 6, w - g.r - 6), y: clamp(py + side * 17 * ny + 4, g.t + 10, h1 - g.b - 2) };
  // x's whole numbers on both axes (0 left out: it is where the y-axis crosses), so x = 2 and 4 can be read off.
  const ticks: number[] = [];
  for (let n = Math.ceil(x0); n <= Math.floor(x1); n++) if (n !== 0) ticks.push(n);

  // Moving P: k follows the finger's sideways travel (one step per 1/20 in x) once it has gone 6px, mostly sideways.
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
    setK(clamp(d.k0 + Math.round((event.clientX - d.x) / (sx / 20)), curve.kMin, curve.kMax));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const onKey = (event: ReactKeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setK(clamp(k + step, curve.kMin, curve.kMax));
  };
  const pick = (i: number) => { setWhich(i); setK(CURVES[i].k0); };
  const xText = fmt(x), note = flat ? t[flat] : null;

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="group" aria-label={t.top(xText, t.state[state])}>
          <line x1={g.l} x2={w - g.r} y1={Y1(0)} y2={Y1(0)} className={f.sMuted} />
          {x0 < 0 && <line x1={X(0)} x2={X(0)} y1={g.t} y2={h1 - g.b} className={f.sMuted} />}
          <text x={w - g.r - 2} y={Y1(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={g.l + 2} y={g.t + 11} className={f.tMuted}>y = f(x)</text>
          <path d={top} className={f.sText} strokeWidth={2} />
          <line x1={px - ux} y1={py - uy} x2={px + ux} y2={py + uy} style={{ stroke: TONE[state], strokeWidth: 3.5, strokeLinecap: 'round' }} />
          <g tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={curve.kMin / 20} aria-valuemax={curve.kMax / 20}
            aria-valuenow={x} aria-valuetext={`x = ${xText}`} onKeyDown={onKey} style={{ outline: 'none', cursor: 'ew-resize' }}>
            <circle cx={px} cy={py} r={16} fill="transparent" />
            <circle cx={px} cy={py} r={6} className={f.fText} />
          </g>
          {ticks.map(n => <g key={n}>
            <line x1={X(n)} x2={X(n)} y1={Y1(0) - 3} y2={Y1(0) + 3} className={f.sMuted} />
            <text x={X(n)} y={Y1(0) + 15} textAnchor="middle" className={f.tMuted}>{fmt(n, 0)}</text>
          </g>)}
          <text x={label.x} y={label.y} textAnchor="middle" className={f.tText}>P</text>
        </svg>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.bottom}>
          <defs>
            <clipPath id={clipUp}><rect x={0} y={0} width={w} height={Y2(0)} /></clipPath>
            <clipPath id={clipDown}><rect x={0} y={Y2(0)} width={w} height={h2} /></clipPath>
          </defs>
          <path d={area} clipPath={`url(#${clipUp})`} style={{ fill: 'var(--success)', fillOpacity: 0.16, stroke: 'none' }} />
          <path d={area} clipPath={`url(#${clipDown})`} style={{ fill: 'var(--error)', fillOpacity: 0.16, stroke: 'none' }} />
          <line x1={g.l} x2={w - g.r} y1={Y2(0)} y2={Y2(0)} className={f.sMuted} />
          {ticks.map(n => <g key={n}>
            <line x1={X(n)} x2={X(n)} y1={Y2(0) - 3} y2={Y2(0) + 3} className={f.sMuted} />
            <text x={X(n)} y={Y2(0) + 15} textAnchor="middle" className={f.tMuted}>{fmt(n, 0)}</text>
          </g>)}
          <text x={g.l + 2} y={g.t + 11} className={f.tMuted}>y = f′(x)</text>
          <path d={bottom} className={f.sText} strokeWidth={2} />
          <line x1={px} x2={px} y1={g.t} y2={h2 - g.b} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />
          <circle cx={px} cy={Y2(dfx)} r={5} style={{ fill: TONE[state], stroke: 'none' }} />
        </svg>
      </div>
      <DemoStepper label={t.x} valueText={xText} min={curve.kMin / 20} max={curve.kMax / 20} step={0.05} value={x}
        onChange={v => setK(clamp(Math.round(v * 20), curve.kMin, curve.kMax))} />
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>x = <b>{xText}</b>　f(x) = <b>{fmt(fx)}</b>　f′(x) = <b>{fmt(dfx)}</b></span>
        <span className={f.big} style={{ color: TONE[state] }}>{t.state[state]}</span>
        {note && <span className={f.line}><b>{note}</b></span>}
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slope-sign': () => <SlopeSign />,
};
