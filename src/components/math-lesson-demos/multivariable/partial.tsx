import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { R, SURFACES, contour, snap } from './partial-math';

// multivariable/partial's slice demo (step 2): the contour map of z = x²y (or 9 − x² − 2y², or x² − y²) with a point P and
// the line through it where one variable is held fixed; below, the cross-section curve z = f(x, b) (or f(a, y)) with its
// tangent at P, whose slope is the partial derivative. Drag P (0.5 steps) and switch which variable is held fixed.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '断面の曲線の接線の傾きが、偏微分',
    map: (s: string, p: string) => `${s} の等高線図と点 P${p}`,
    section: (c: string, m: string) => `切り口の曲線 ${c} のグラフと P での接線。傾き ${m}`,
    grip: '点 P', fixY: 'y を止める', fixX: 'x を止める', slope: 'この値が接線の傾き', flat: '傾き 0（接線は水平）',
    hint: '点 P をつかんで動かせます（0.5 刻み）。',
  },
  en: {
    title: 'The slope of the tangent to the cross-section curve is the partial derivative',
    map: (s: string, p: string) => `Contour map of ${s} with the point P${p}`,
    section: (c: string, m: string) => `The cross-section curve ${c} and its tangent at P. Slope ${m}`,
    grip: 'Point P', fixY: 'Hold y fixed', fixX: 'Hold x fixed', slope: 'this is the tangent\'s slope', flat: 'Slope 0 (the tangent is horizontal)',
    hint: 'Grab the point P to move it (in steps of 0.5).',
  },
  zh: {
    title: '截面曲线的切线斜率就是偏导数',
    map: (s: string, p: string) => `${s} 的等高线图和点 P${p}`,
    section: (c: string, m: string) => `截面曲线 ${c} 的图像及 P 处的切线。斜率 ${m}`,
    grip: '点 P', fixY: '固定 y', fixX: '固定 x', slope: '这个值就是切线的斜率', flat: '斜率为 0（切线水平）',
    hint: '可以抓住点 P 移动它（每次 0.5）。',
  },
};

const num = (v: number) => (Number.isInteger(v) ? fmt(v, 0) : fmt(v, 1));

function Slice() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const s = SURFACES[which];
  const [p, setP] = useState<[number, number]>([1, 1]);
  const [fixed, setFixed] = useState<'y' | 'x'>('y');
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.min(width, 420), pad = 10;
  const M = (v: number) => pad + (v + R) / (2 * R) * (size - 2 * pad); // map x
  const N = (v: number) => size - pad - (v + R) / (2 * R) * (size - 2 * pad); // map y
  const [a, b] = p;
  const z = s.f(a, b), fx = s.fx(a, b), fy = s.fy(a, b);
  const slope = fixed === 'y' ? fx : fy;
  const lines = useMemo(() => s.levels.map(level => ({ level, segs: contour(s.f, level) })), [s]);
  const cells = useMemo(() => {
    const n = 24, out: { i: number; j: number; v: number }[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = -R + (i + 0.5) * 2 * R / n, y = -R + (j + 0.5) * 2 * R / n;
      out.push({ i, j, v: (s.f(x, y) - s.z[0]) / (s.z[1] - s.z[0]) });
    }
    return out;
  }, [s]);
  const cell = (size - 2 * pad) / 24;

  // The cross-section: z = f(x, b) over x, or z = f(a, y) over y.
  const h2 = 200, g = { l: 30, r: 8, t: 8, b: 20 }, w2 = width;
  const SX = (u: number) => g.l + (u + R) / (2 * R) * (w2 - g.l - g.r);
  const SY = (v: number) => h2 - g.b - (v - s.z[0]) / (s.z[1] - s.z[0]) * (h2 - g.t - g.b);
  const along = fixed === 'y' ? a : b;
  const section = (u: number) => (fixed === 'y' ? s.f(u, b) : s.f(a, u));
  let path = '';
  for (let i = 0; i <= 120; i++) {
    const u = -R + 2 * R * i / 120;
    path += `${i ? 'L' : 'M'}${SX(u).toFixed(1)},${SY(section(u)).toFixed(1)}`;
  }
  const sx = (w2 - g.l - g.r) / (2 * R), sy = (h2 - g.t - g.b) / (s.z[1] - s.z[0]);
  const len = Math.hypot(sx, sy * slope), ux = 60 * sx / len, uy = -60 * sy * slope / len;
  const px = SX(along), py = SY(z);
  const curveName = fixed === 'y' ? `z = f(x, ${num(b)})` : `z = f(${num(a)}, y)`;
  const zTicks = s.key === 'x2y' ? [-27, 0, 27] : s.key === 'bowl' ? [-18, -9, 0, 9] : [-9, 0, 9];

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-grip]') || event.button) return;
    event.preventDefault();
    drag.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current !== event.pointerId) return;
    const rect = svgRef.current!.getBoundingClientRect(), k = size / (rect.width || size);
    const x = ((event.clientX - rect.left) * k - pad) / (size - 2 * pad) * 2 * R - R;
    const y = R - ((event.clientY - rect.top) * k - pad) / (size - 2 * pad) * 2 * R;
    setP([snap(x), snap(y)]);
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
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const step = d[event.key];
    if (!step) return;
    event.preventDefault();
    setP([snap(a + step[0] * 0.5), snap(b + step[1] * 0.5)]);
  };
  const row = (name: string, value: number, on: boolean) => <span className={f.line} style={on ? { color: 'var(--text)' } : undefined}>
    {on ? <b>{name} = {fmt(value)}　← {value === 0 ? t.flat : t.slope}</b> : <>{name} = {fmt(value)}</>}
  </span>;

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t.map(s.label, `(${num(a)}, ${num(b)})`)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <defs><clipPath id={ids}><rect x={pad} y={pad} width={size - 2 * pad} height={size - 2 * pad} /></clipPath></defs>
          {cells.map(c => <rect key={`${c.i},${c.j}`} x={pad + c.i * cell} y={size - pad - (c.j + 1) * cell} width={cell + 0.5} height={cell + 0.5}
            style={{ fill: 'var(--accent)', fillOpacity: 0.04 + 0.4 * c.v, stroke: 'none' }} />)}
          <g clipPath={`url(#${ids})`}>
            {lines.map(({ level, segs }) => <path key={level} d={segs.map(([x1, y1, x2, y2]) => `M${M(x1).toFixed(1)},${N(y1).toFixed(1)}L${M(x2).toFixed(1)},${N(y2).toFixed(1)}`).join('')}
              className={f.sMuted} strokeWidth={level === 0 ? 1.6 : 0.9} />)}
          </g>
          <rect x={pad} y={pad} width={size - 2 * pad} height={size - 2 * pad} className={f.sLine} />
          <line x1={M(0)} x2={M(0)} y1={pad} y2={size - pad} className={f.sLine} />
          <line x1={pad} x2={size - pad} y1={N(0)} y2={N(0)} className={f.sLine} />
          <text x={size - pad - 3} y={N(0) - 4} textAnchor="end" className={f.tMuted}>x</text>
          <text x={M(0) + 4} y={pad + 12} className={f.tMuted}>y</text>
          {fixed === 'y' ? <line x1={pad} x2={size - pad} y1={N(b)} y2={N(b)} className={f.sAccent} strokeWidth={2.5} />
            : <line x1={M(a)} x2={M(a)} y1={pad} y2={size - pad} className={f.sAccent} strokeWidth={2.5} />}
          <g data-grip="" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuetext={`P = (${num(a)}, ${num(b)})`}
            aria-valuenow={fixed === 'y' ? a : b} aria-valuemin={-R} aria-valuemax={R} onKeyDown={onKey} style={{ outline: 'none' }}>
            <circle cx={M(a)} cy={N(b)} r={22} fill="transparent" />
            <circle cx={M(a)} cy={N(b)} r={14} style={{ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />
            <text x={M(a)} y={N(b) + 4} textAnchor="middle" className={f.tText}>P</text>
          </g>
        </svg>
      </div>
      <div className={f.row} role="group" aria-label={`${t.fixY} / ${t.fixX}`}>
        <button type="button" className={f.button} aria-pressed={fixed === 'y'} onClick={() => setFixed('y')}>{t.fixY}</button>
        <button type="button" className={f.button} aria-pressed={fixed === 'x'} onClick={() => setFixed('x')}>{t.fixX}</button>
      </div>
      <div className={f.svgWrap}>
        <svg width={w2} height={h2} viewBox={`0 0 ${w2} ${h2}`} role="img" aria-label={t.section(curveName, fmt(slope))}>
          <defs><clipPath id={`${ids}s`}><rect x={g.l} y={g.t} width={w2 - g.l - g.r} height={h2 - g.t - g.b} /></clipPath></defs>
          {zTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w2 - g.r} y1={SY(v)} y2={SY(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 4} y={SY(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          {[-3, -2, -1, 0, 1, 2, 3].map(u => <text key={u} x={SX(u)} y={h2 - 5} textAnchor="middle" className={f.tMuted}>{fmt(u, 0)}</text>)}
          <text x={w2 - g.r} y={h2 - 5} textAnchor="end" className={f.tText}>{fixed === 'y' ? 'x' : 'y'}</text>
          <text x={g.l + 4} y={g.t + 12} className={f.tText}>{curveName}</text>
          <path d={path} className={f.sText} strokeWidth={2} />
          <line x1={px - ux} y1={py - uy} x2={px + ux} y2={py + uy} clipPath={`url(#${ids}s)`} className={f.sAccent} strokeWidth={3} strokeLinecap="round" />
          <circle cx={px} cy={py} r={6} className={f.fText} />
        </svg>
      </div>
      <div className={f.row} role="group" aria-label="f(x, y)">
        {SURFACES.map((sf, i) => <button key={sf.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => setWhich(i)}>{sf.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>P = (<b>{num(a)}</b>, <b>{num(b)}</b>)　f(a, b) = <b>{fmt(z)}</b></span>
        {row('∂f/∂x(a, b)', fx, fixed === 'y')}
        {row('∂f/∂y(a, b)', fy, fixed === 'x')}
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slice': () => <Slice />,
};
