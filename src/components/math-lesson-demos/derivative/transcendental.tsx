import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, between, piText } from './transcendental-math';

// derivative/transcendental's slope-trace demo (step 1): P on y = f(x) with its tangent (top), and below, a dot (x, f′(x))
// for every x that P has passed. Move P with the slider or by scrubbing the figure sideways, or collect them all at once
// ("傾きを集める", 3 s; at once with reduced motion); the dots make cos x for sin x.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '接線の傾きを集めて、導関数のグラフを作る',
    top: (fn: string, x: string, s: string) => `y = ${fn} のグラフと点 P、P での接線。x = ${x}、傾き ${s}`,
    bottom: (n: number) => `集めた傾きの点のグラフ（${n} 個）`,
    collect: '傾きを集める', clear: '点を消す', answer: '答えの曲線を重ねる', slope: '接線の傾き',
    slopes: '傾き', hint: '図を横になぞっても P を動かせます。通った x の傾きが下の図に点で残ります。',
    less: 'x を π/24 減らす', more: 'x を π/24 増やす',
  },
  en: {
    title: 'Collect the tangent\'s slopes to build the derivative\'s graph',
    top: (fn: string, x: string, s: string) => `The graph of y = ${fn} with the point P and the tangent line at P. x = ${x}, slope ${s}`,
    bottom: (n: number) => `The collected slope points (${n})`,
    collect: 'Collect the slopes', clear: 'Clear the points', answer: 'Overlay the answer curve', slope: 'Slope of the tangent line',
    slopes: 'slope', hint: 'You can also slide sideways across the figure to move P. The slope at each x it passes stays as a dot below.',
    less: 'Decrease x by π/24', more: 'Increase x by π/24',
  },
  zh: {
    title: '收集切线的斜率，画出导函数的图像',
    top: (fn: string, x: string, s: string) => `y = ${fn} 的图像、点 P 及 P 处的切线。x = ${x}，斜率 ${s}`,
    bottom: (n: number) => `收集到的斜率点（${n} 个）`,
    collect: '收集斜率', clear: '清除点', answer: '叠加答案曲线', slope: '切线的斜率',
    slopes: '斜率', hint: '在图上横向滑动也能移动 P。经过的每个 x 处的斜率会以点的形式留在下图中。',
    less: '将 x 减少 π/24', more: '将 x 增加 π/24',
  },
};

// A halo in the page's background colour, so a label stays legible where a line crosses it.
const HALO = { paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// The shared stepper, but its buttons say "by π/24" (x moves in steps of π/24 on sin and cos, kept as the integer k).
function PiStepper({ valueText, k, kMin, kMax, onChange, less, more }: {
  valueText: string; k: number; kMin: number; kMax: number; onChange: (k: number) => void; less: string; more: string;
}) {
  const id = useId();
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>x <output htmlFor={id}>{valueText}</output></label>
      <button type="button" className={f.button} aria-label={less} disabled={k <= kMin} onClick={() => onChange(k - 1)}>−</button>
      <input id={id} type="range" min={kMin} max={kMax} step={1} value={k} aria-valuetext={`x = ${valueText}`} onChange={e => onChange(Number(e.target.value))} />
      <button type="button" className={f.button} aria-label={more} disabled={k >= kMax} onClick={() => onChange(k + 1)}>+</button>
    </div>
  );
}

function SlopeTrace() {
  const t = T[useLang()];
  const reduced = useReducedMotion();
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [k, setKRaw] = useState(curve.k0);
  const [dots, setDots] = useState<ReadonlySet<number>>(() => new Set([curve.k0]));
  const [showAnswer, setShowAnswer] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h1 = 200, h2 = 160;
  const g = { l: 30, r: 8, t: 8, b: 8 };
  const x0 = curve.x(curve.kMin), x1 = curve.x(curve.kMax);
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y1 = (y: number) => h1 - g.b - (y - curve.yTop[0]) / (curve.yTop[1] - curve.yTop[0]) * (h1 - g.t - g.b);
  const Y2 = (y: number) => h2 - g.b - (y - curve.yBottom[0]) / (curve.yBottom[1] - curve.yBottom[0]) * (h2 - g.t - g.b);

  const now = useRef(k);
  now.current = k;
  const setK = (to: number) => {
    const next = clamp(to, curve.kMin, curve.kMax);
    // Read where P was now: the updater may run after the ref has moved on (two moves before one render).
    const from = now.current;
    setDots(old => { const out = new Set(old); for (const j of between(from, next)) out.add(j); return out; });
    now.current = next;
    setKRaw(next);
  };
  const pick = (i: number) => { setPlaying(false); setWhich(i); setKRaw(CURVES[i].k0); now.current = CURVES[i].k0; setDots(new Set([CURVES[i].k0])); };

  // "傾きを集める": from the left end to the right in 3 s (at once when the reader asked for less motion).
  useEffect(() => {
    if (!playing) return;
    const { kMin, kMax } = curve;
    if (reduced) {
      setDots(new Set(between(kMin, kMax)));
      setKRaw(kMax); now.current = kMax; setPlaying(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    setKRaw(kMin); now.current = kMin;
    const frame = (time: number) => {
      const target = Math.min(kMax, kMin + Math.round((time - start) / 3000 * (kMax - kMin)));
      setDots(old => { const out = new Set(old); for (const j of between(kMin, target)) out.add(j); return out; });
      setKRaw(target); now.current = target;
      if (target < kMax) raf = requestAnimationFrame(frame); else setPlaying(false);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, curve, reduced]);

  const x = curve.x(k), fx = curve.f(x), slope = curve.df(x);
  let top = '', answer = '';
  for (let i = 0; i <= 200; i++) {
    const xi = x0 + (x1 - x0) * i / 200;
    top += `${i ? 'L' : 'M'}${X(xi).toFixed(1)},${Y1(curve.f(xi)).toFixed(1)}`;
    answer += `${i ? 'L' : 'M'}${X(xi).toFixed(1)},${Y2(curve.df(xi)).toFixed(1)}`;
  }
  // The tangent: 90px centred at P (only the inner half near the left or right edge).
  const sx = (w - g.l - g.r) / (x1 - x0), sy = (h1 - g.t - g.b) / (curve.yTop[1] - curve.yTop[0]);
  const len = Math.hypot(sx, sy * slope), ux = 45 * sx / len, uy = -45 * sy * slope / len;
  const px = X(x), py = Y1(fx);
  const nearLeft = px - g.l < 45, nearRight = w - g.r - px < 45;
  const ends = nearLeft ? [[px, py], [px + ux, py + uy]] : nearRight ? [[px - ux, py - uy], [px, py]] : [[px - ux, py - uy], [px + ux, py + uy]];
  const xText = curve.trig ? piText(k) : fmt(x);

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      setPlaying(false);
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setK(d.k0 + Math.round((event.clientX - d.x) / ((w - g.l - g.r) / (curve.kMax - curve.kMin))));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const yTicks = curve.key === 'exp' ? [0, 2, 4, 6, 8] : curve.key === 'log' ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
  const yTicks2 = curve.key === 'exp' ? [0, 2, 4, 6, 8] : curve.key === 'log' ? [0, 1, 2, 3, 4, 5] : [-1, 0, 1];
  // x's ticks: π/2 apart on sin and cos (written as fractions of π), whole numbers on eˣ (−2 to 2) and log x (1 to 5).
  const xTicks: { x: number; text: string }[] = curve.trig ? [0, 12, 24, 36, 48].map(j => ({ x: curve.x(j), text: piText(j) }))
    : (curve.key === 'exp' ? [-2, -1, 1, 2] : [1, 2, 3, 4, 5]).map(n => ({ x: n, text: fmt(n, 0) }));

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={t.top(curve.label, xText, fmt(slope, 4))}>
          {yTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y1(v)} y2={Y1(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y1(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          {x0 < 0 && <line x1={X(0)} x2={X(0)} y1={g.t} y2={h1 - g.b} className={f.sMuted} />}
          {xTicks.map(({ x: v, text }) => <g key={text}>
            <line x1={X(v)} x2={X(v)} y1={Y1(0) - 3} y2={Y1(0) + 3} className={f.sMuted} />
            <text x={X(v)} y={Y1(0) + 15} textAnchor={X(v) - g.l < 8 ? 'start' : w - g.r - X(v) < 8 ? 'end' : 'middle'}
              className={f.tMuted} style={HALO}>{text}</text>
          </g>)}
          <text x={w - g.r - 2} y={g.t + 11} textAnchor="end" className={f.tText}>y = {curve.label}</text>
          <path d={top} className={f.sText} strokeWidth={2} />
          <line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} className={f.sAccent} strokeWidth={3.5} strokeLinecap="round" />
          <circle cx={px} cy={py} r={6} className={f.fText} />
          <text x={px + 8} y={py - 8} className={f.tText}>P</text>
        </svg>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.bottom(dots.size)}>
          {yTicks2.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y2(v)} y2={Y2(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y2(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <text x={w - g.r - 2} y={g.t + 11} textAnchor="end" className={f.tText}>{t.slopes}</text>
          {showAnswer && <>
            <path d={answer} className={`${f.sOk} ${f.dash}`} strokeWidth={2} />
            <text x={g.l + 4} y={h2 - g.b - 4} className={f.tOk}>y = {curve.answer}</text>
          </>}
          {[...dots].map(j => <circle key={j} cx={X(curve.x(j))} cy={Y2(curve.df(curve.x(j)))} r={3} className={f.fAccent} />)}
          <line x1={px} x2={px} y1={g.t} y2={h2 - g.b} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
        </svg>
      </div>
      {curve.trig
        ? <PiStepper valueText={xText} k={k} kMin={curve.kMin} kMax={curve.kMax} onChange={v => { setPlaying(false); setK(v); }} less={t.less} more={t.more} />
        : <DemoStepper label="x" valueText={xText} min={curve.kMin / 20} max={curve.kMax / 20} step={0.05} value={x}
          onChange={v => { setPlaying(false); setK(Math.round(v * 20)); }} />}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={playing} onClick={() => setPlaying(true)}>{t.collect}</button>
        <button type="button" className={f.button} onClick={() => { setPlaying(false); setDots(new Set()); }}>{t.clear}</button>
        <label className={f.button} style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
          <input type="checkbox" checked={showAnswer} onChange={event => setShowAnswer(event.target.checked)} />{t.answer}
        </label>
      </div>
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>x = <b>{xText}</b>　f(x) = <b>{fmt(fx, 4)}</b></span>
        <span className={f.big}>{t.slope} = {fmt(slope, 4)}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slope-trace': () => <SlopeTrace />,
};
