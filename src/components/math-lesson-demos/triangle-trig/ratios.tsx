import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { EXACT, R, angleOf, dec3, shown, values } from './ratios-math';

// triangle-trig/ratios's demo. semicircle (step 6, 0° to 180°): P(2 cos θ, 2 sin θ) on the upper semicircle of radius 2,
// dragged along it or set with the stepper, and sin θ = y/2, cos θ = x/2, tan θ = y/x. When x < 0 (θ obtuse), x, cos θ
// and tan θ are shown in another colour; at 90°, tan θ is not determined.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: 'θ を 0° から 180° まで動かして、三角比の値を見る', sep: '、', angle: '角 θ', grip: '半円上の点 P',
    none: '決まらない（x = 0）', ratio: '三角比', value: '値',
    figure: (th: number) => `原点 O を中心とする半径 2 の半円と、θ = ${th}° の点 P`,
  },
  en: {
    title: 'Move θ from 0° to 180° and watch the trigonometric ratios', sep: ', ', angle: 'Angle θ', grip: 'Point P on the semicircle',
    none: 'not determined (x = 0)', ratio: 'Ratio', value: 'Value',
    figure: (th: number) => `The semicircle of radius 2 about the origin O and the point P at θ = ${th}°`,
  },
  zh: {
    title: '让 θ 从 0° 变到 180°，观察三角比的值', sep: '，', angle: '角 θ', grip: '半圆上的点 P',
    none: '无法确定（x = 0）', ratio: '三角比', value: '值',
    figure: (th: number) => `以原点 O 为圆心、半径为 2 的半圆，以及 θ = ${th}° 的点 P`,
  },
} as const;

// The figure's pointer: a grip (data-grip) follows the finger. A tap changes nothing, and elsewhere the page scrolls.
function useGrip(W: number, grip: (name: string, x: number, y: number) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef(grip);
  on.current = grip;
  const drag = useRef<{ name: string; id: number } | null>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    ref,
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      const handle = (event.target as Element).closest?.('[data-grip]');
      if (event.button || !handle) return;
      drag.current = { name: handle.getAttribute('data-grip') ?? '', id: event.pointerId };
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
      event.preventDefault();
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      const rect = ref.current!.getBoundingClientRect(), k = W / (rect.width || W);
      on.current(d.name, (event.clientX - rect.left) * k, (event.clientY - rect.top) * k);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    // A pointer that is not captured (a move that has not yet become a scrub, or a refused capture) ends at the edge.
    onPointerLeave(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id === event.pointerId && !event.currentTarget.hasPointerCapture?.(event.pointerId)) end(event);
    },
  };
}

const XL = -2.6, XR = 2.6, YB = -0.6, YT = 2.6, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const NEG: CSSProperties = { color: 'var(--error)', fontWeight: 700 };
const cell: CSSProperties = { padding: '.2rem .5rem', borderBottom: '1px solid var(--line)', textAlign: 'left' };

function Semicircle() {
  const t = TEXT[lang(useLocale())];
  const [th, setTh] = useState(50);
  const change = (v: number) => setTh(Math.max(0, Math.min(180, Math.round(v))));
  const pointer = useGrip(W, (_, x, y) => change(angleOf(x / U + XL, (H - y) / U + YB)));
  const onKey = (event: KeyboardEvent) => {
    // Right and Up add 1°, as on a slider (P then moves counterclockwise).
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    change(th + step);
  };

  const v = values(th), neg = v.x < -1e-9, left = th > 90;
  const showFoot = th !== 0 && th !== 180 && th !== 90;
  const rad = (th * Math.PI) / 180, r = 22;
  // The coordinates above P, to its left when θ > 90° and to its right otherwise, kept inside the figure (about 7.4px a
  // character at 13px bold).
  const width = `P(${dec3(v.x)}, ${dec3(v.y)})`.length * 7.4;
  const lx = Math.max(4, Math.min(W - 4 - width, left ? X(v.x) - 10 - width : X(v.x) + 10));
  // Each ratio, exact where the lesson writes it exactly, in the negative colour only when it is negative (tan 180° is 0).
  const ex = EXACT[th] ?? [null, null, null];
  const rows: [string, string, boolean][] = [
    ['sin θ = y / 2', shown(ex[0], v.sin), false],
    ['cos θ = x / 2', shown(ex[1], v.cos), v.cos < -1e-9],
    ['tan θ = y / x', v.tan === null ? t.none : shown(ex[2], v.tan), v.tan !== null && v.tan < -1e-9],
  ];

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(th)}>
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} />
          {[-2, -1, 1, 2].map(k => <g key={k}>
            <line x1={X(k)} y1={Y(0) - 3} x2={X(k)} y2={Y(0) + 3} className={f.sMuted} />
            <text x={X(k)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>{String(k).replace('-', '−')}</text>
          </g>)}
          {[1, 2].map(k => <g key={k}>
            <line x1={X(0) - 3} y1={Y(k)} x2={X(0) + 3} y2={Y(k)} className={f.sMuted} />
            <text x={X(0) - 6} y={Y(k) + 4} textAnchor="end" className={f.tMuted}>{k}</text>
          </g>)}
          <text x={X(0) - 6} y={Y(0) + 16} textAnchor="end" className={f.tMuted}>O</text>
          <text x={W - 4} y={Y(0) - 6} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 6} y={12} className={f.tMuted}>y</text>
          <path d={`M${X(R)},${Y(0)} A${R * U},${R * U} 0 0 0 ${X(-R)},${Y(0)}`} className={f.sText} strokeWidth={2} />
          {th > 0 && <path d={`M${X(0) + r},${Y(0)} A${r},${r} 0 0 0 ${X(0) + r * Math.cos(rad)},${Y(0) - r * Math.sin(rad)}`} className={f.sOk} strokeWidth={2} />}
          <text x={X(0) + 36 * Math.cos(rad / 2)} y={Y(0) - 36 * Math.sin(rad / 2) + 4} textAnchor="middle" className={f.tOk} style={{ stroke: 'var(--bg)', strokeWidth: 4, paintOrder: 'stroke' }}>θ</text>
          {showFoot && <line x1={X(v.x)} y1={Y(v.y)} x2={X(v.x)} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          {showFoot && <line x1={X(0)} y1={Y(0)} x2={X(v.x)} y2={Y(0)} className={neg ? f.sError : f.sAccent} strokeWidth={3} />}
          <line x1={X(0)} y1={Y(0)} x2={X(v.x)} y2={Y(v.y)} className={f.sAccent} strokeWidth={2.5} />
          <g data-grip="p" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={0} aria-valuemax={180} aria-valuenow={th}
            aria-valuetext={`θ = ${th}°`} onKeyDown={onKey}>
            <circle cx={X(v.x)} cy={Y(v.y)} r={22} fill="transparent" />
            <circle cx={X(v.x)} cy={Y(v.y)} r={6} className={f.fAccent} />
          </g>
          <text x={lx} y={Math.max(14, Y(v.y) - 14)} className={f.tAccent} style={{ stroke: 'var(--bg)', strokeWidth: 4, paintOrder: 'stroke' }}>
            P(<tspan className={neg ? f.tError : undefined}>{dec3(v.x)}</tspan>, {dec3(v.y)})
          </text>
        </svg>
      </div>
      {/* One live region for the readout and the table, so that a step is announced once. */}
      <div aria-live="polite">
        <p className={f.readout}>
          <span className={f.big}>θ = {th}°{t.sep}x = <span style={neg ? NEG : undefined}>{dec3(v.x)}</span>{t.sep}y = {dec3(v.y)}</span>
        </p>
        <table style={{ borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: '.95rem' }}>
          <thead><tr><th style={cell}>{t.ratio}</th><th style={cell}>{t.value}</th></tr></thead>
          <tbody>{rows.map(([name, value, hot]) => <tr key={name}><td style={cell}>{name}</td><td style={{ ...cell, ...(hot ? NEG : {}) }}>{value}</td></tr>)}</tbody>
        </table>
      </div>
      <DemoStepper label={t.angle} valueText={`${th}°`} min={0} max={180} step={1} value={th} onChange={change} />
      <div className={f.row}>
        {[30, 45, 120, 150].map(k => <button key={k} type="button" className={f.button} aria-pressed={th === k} onClick={() => change(k)}>{k}°</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'semicircle': () => <Semicircle />,
};
