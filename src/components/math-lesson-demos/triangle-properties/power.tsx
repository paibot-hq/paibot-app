import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { IN, OUT, R, TANGENTS, cut, power, stepPhi, type Pt } from './power-math';

// triangle-properties/power's demo. rotate (step 4, the tangent): the circle of radius 4.5 about O and the line ℓ
// through P, turned about P by dragging it or with the stepper. P outside at (7.5, 0) gives the lesson's PA = 3,
// PB = 12 when ℓ passes through O, and the tangent PT = 6 (PT² = 36); PA × PB stays 36 as ℓ turns. P can also be put
// inside at (1.5, 0), where the product is 18.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '直線 ℓ を P のまわりに回して、PA × PB を見る', sep: '、', phi: 'ℓ の向き φ', grip: '直線 ℓ（P のまわりに回す）',
    out: 'P が円の外', in: 'P が円の中', tangent: '接線にする', none: 'ℓ は円と交わらない',
    figure: (where: string, phi: string) => `中心 O の円と、点 P（${where}）を通る直線 ℓ（φ = ${phi}°）`,
  },
  en: {
    title: 'Turn the line ℓ about P and watch PA × PB', sep: ', ', phi: 'Direction of ℓ, φ', grip: 'Line ℓ (turn it about P)',
    out: 'P outside the circle', in: 'P inside the circle', tangent: 'Make it a tangent', none: 'ℓ does not meet the circle',
    figure: (where: string, phi: string) => `The circle with center O and the line ℓ through P (${where}), φ = ${phi}°`,
  },
  zh: {
    title: '绕 P 转动直线 ℓ，观察 PA × PB', sep: '，', phi: 'ℓ 的方向 φ', grip: '直线 ℓ（绕 P 转动）',
    out: 'P 在圆外', in: 'P 在圆内', tangent: '变成切线', none: 'ℓ 与圆不相交',
    figure: (where: string, phi: string) => `圆心为 O 的圆，以及经过点 P（${where}）的直线 ℓ（φ = ${phi}°）`,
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

const XL = -6, XR = 9, YB = -6, YT = 6, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const num = (x: number) => fmt(x).replace(/\.00$/, '');
const sq = (x: number) => num(x * x);

function Rotate() {
  const t = TEXT[lang(useLocale())];
  const [outside, setOutside] = useState(true);
  const [phi, setPhi] = useState(20);
  const P = outside ? OUT : IN;
  const pointer = useGrip(W, (_, x, y) => {
    const dx = x / U + XL - P[0], dy = (H - y) / U + YB - P[1];
    if (Math.hypot(dx, dy) < 0.4) return;
    let a = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
    a = ((a % 180) + 180) % 180;
    setPhi(a);
  });
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setPhi(stepPhi(phi, step));
  };
  const toTangent = () => setPhi(Math.abs(phi - TANGENTS[0]) <= Math.abs(phi - TANGENTS[1]) ? TANGENTS[0] : TANGENTS[1]);

  const c = cut(P, phi), rad = (phi * Math.PI) / 180, u: Pt = [Math.cos(rad), Math.sin(rad)];
  const far = 30, l1: Pt = [P[0] - u[0] * far, P[1] - u[1] * far], l2: Pt = [P[0] + u[0] * far, P[1] + u[1] * far];
  // The round handle 1.1 from P, so that at φ = 0° it stays inside the figure (x = 8.6 of 9).
  const handle: Pt = [P[0] + u[0] * 1.1, P[1] + u[1] * 1.1];
  const phiText = Number.isInteger(phi) ? String(phi) : fmt(phi);
  // Labels A and B: beside the point, away from O; when they come within 20px, or when away from O is along ℓ, on
  // either side of ℓ.
  const normal: Pt = [-u[1], u[0]];
  const label = (p: Pt, side: number, close: boolean): Pt => {
    const len = Math.hypot(p[0], p[1]) || 1;
    // Away from O, unless that is nearly along ℓ (ℓ through or near O), where the letter would sit on the line.
    const along = Math.abs((p[0] * u[1] - p[1] * u[0]) / len) < 0.17; // within 10°
    if (close || along) return [X(p[0]) + normal[0] * 16 * side, Y(p[1]) - normal[1] * 16 * side + 4];
    return [X(p[0]) + (p[0] / len) * 14, Y(p[1]) - (p[1] / len) * 14 + 4];
  };
  const close = c.kind === 'two' && Math.hypot(X(c.A[0]) - X(c.B[0]), Y(c.A[1]) - Y(c.B[1])) < 20;
  const po2 = P[0] * P[0] + P[1] * P[1];
  const compare = outside ? `PO² − r² = ${num(po2)} − ${sq(R)} = ${num(power(P))}` : `r² − PO² = ${sq(R)} − ${num(po2)} = ${num(power(P))}`;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(outside ? t.out : t.in, phiText)}>
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sLine} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sLine} />
          <circle cx={X(0)} cy={Y(0)} r={R * U} className={f.sText} strokeWidth={2} />
          <circle cx={X(0)} cy={Y(0)} r={3.5} className={f.fText} />
          <text x={X(0) - 6} y={Y(0) + 16} textAnchor="end" className={f.tText}>O</text>
          {/* The whole line can be dragged; only the round handle takes focus (a focus ring round the 30-unit line would
              fall far outside the figure). */}
          <g data-grip="l" className={f.grip}>
            <line x1={X(l1[0])} y1={Y(l1[1])} x2={X(l2[0])} y2={Y(l2[1])} stroke="transparent" strokeWidth={28} />
            <line x1={X(l1[0])} y1={Y(l1[1])} x2={X(l2[0])} y2={Y(l2[1])} className={f.sMuted} strokeWidth={1.5} />
          </g>
          <g data-grip="l" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={0} aria-valuemax={179}
            aria-valuenow={Math.round(phi)} aria-valuetext={`φ = ${phiText}°`} onKeyDown={onKey}>
            <circle cx={X(handle[0])} cy={Y(handle[1])} r={22} fill="transparent" />
            <circle cx={X(handle[0])} cy={Y(handle[1])} r={6} className={f.fMuted} />
          </g>
          <text x={X(handle[0]) + normal[0] * 14} y={Y(handle[1]) - normal[1] * 14 + 4} textAnchor="middle" className={f.tMuted}>ℓ</text>
          {c.kind === 'two' && <>
            <line x1={X(P[0])} y1={Y(P[1])} x2={X(c.B[0])} y2={Y(c.B[1])} className={f.sOk} strokeWidth={outside ? 6 : 3} strokeOpacity={outside ? 0.55 : 1} strokeLinecap="round" />
            <line x1={X(P[0])} y1={Y(P[1])} x2={X(c.A[0])} y2={Y(c.A[1])} className={f.sAccent} strokeWidth={3} strokeLinecap="round" />
            {([[c.A, 'A', 1, f.tAccent, f.fAccent], [c.B, 'B', -1, f.tOk, f.fOk]] as const).map(([p, n, side, tc, fc]) => {
              const [x, y] = label(p, side, close);
              return <g key={n}><circle cx={X(p[0])} cy={Y(p[1])} r={4.5} className={fc} /><text x={x} y={y} textAnchor="middle" className={tc}>{n}</text></g>;
            })}
          </>}
          {c.kind === 'tangent' && <>
            <line x1={X(0)} y1={Y(0)} x2={X(c.T[0])} y2={Y(c.T[1])} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
            <line x1={X(P[0])} y1={Y(P[1])} x2={X(c.T[0])} y2={Y(c.T[1])} className={f.sAccent} strokeWidth={3} strokeLinecap="round" />
            <circle cx={X(c.T[0])} cy={Y(c.T[1])} r={4.5} className={f.fAccent} />
            <text x={X(c.T[0]) + (c.T[0] / R) * 14} y={Y(c.T[1]) - (c.T[1] / R) * 14 + 4} textAnchor="middle" className={f.tAccent}>T</text>
          </>}
          <circle cx={X(P[0])} cy={Y(P[1])} r={5} className={f.fText} />
          <text x={X(P[0]) + (outside ? 0 : 8)} y={Y(P[1]) + 18} textAnchor="middle" className={f.tText} fontWeight={700}>P</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {c.kind === 'two' && <>
          <span className={f.line}>PA = <b>{fmt(c.PA)}</b>{t.sep}PB = <b>{fmt(c.PB)}</b></span>
          <span className={f.big}>PA × PB = {fmt(c.product)}</span>
        </>}
        {c.kind === 'tangent' && <span className={f.big}>PT = {num(c.PT)}{t.sep}PT² = {sq(c.PT)}</span>}
        {c.kind === 'none' && <span className={f.big}>{t.none}</span>}
        <span className={f.line}>r = {String(R)}{t.sep}PO = {String(Math.hypot(P[0], P[1]))}</span>
        <span className={f.line}>{compare}</span>
      </p>
      <DemoStepper label={t.phi} valueText={`${phiText}°`} min={0} max={179} step={1} value={phi} onChange={(v, from) => setPhi(from === 'range' ? v : v === phi ? phi : stepPhi(phi, v > phi ? 1 : -1))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={outside} onClick={() => setOutside(true)}>{t.out}</button>
        <button type="button" className={f.button} aria-pressed={!outside} onClick={() => setOutside(false)}>{t.in}</button>
        {outside && <button type="button" className={f.button} onClick={toTangent}>{t.tangent}</button>}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'rotate': () => <Rotate />,
};
