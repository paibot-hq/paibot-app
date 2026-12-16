import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A_AT, inscribed, measured, mod, moveB, moveP, onArc } from './inscribed-angle-math';

// similarity/inscribed-angle's demo. drag-p (step 2): the circle O with A fixed and B dragged (central angle 30°–180°),
// and P dragged anywhere on the circle except near A and B; the inscribed angle ∠APB stays half the central angle of the
// arc that does not contain P. It starts at the lesson's 110° (inscribed angle 55°).

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '点 P を円周上で動かして、円周角と中心角をくらべる', central: '中心角', gripP: '点 P', gripB: '点 B（中心角を変える）',
    presets: ['中心角 60°', '中心角 180°（直径）', 'P を反対側の弧へ'],
    figure: (c: number, x: number) => `円 O と、中心角 ${c}°、円周角 ${x}° の図`,
    centralLine: (c: number) => `中心角 ∠AOB = ${c}°`, reflex: (c: number) => `P を含まない弧に対する中心角 = 360° − ${c}° = ${360 - c}°`,
    inscribedLine: (x: number) => `円周角 ∠APB = ${x}°`, diameter: 'AB は直径：円周角は 90°',
  },
  en: {
    title: 'Move P around the circle and compare the inscribed and central angles', central: 'Central angle', gripP: 'Point P', gripB: 'Point B (changes the central angle)',
    presets: ['Central angle 60°', 'Central angle 180° (diameter)', 'Move P to the other arc'],
    figure: (c: number, x: number) => `Circle O with central angle ${c}° and inscribed angle ${x}°`,
    centralLine: (c: number) => `Central angle ∠AOB = ${c}°`, reflex: (c: number) => `Central angle of the arc not containing P = 360° − ${c}° = ${360 - c}°`,
    inscribedLine: (x: number) => `Inscribed angle ∠APB = ${x}°`, diameter: 'AB is a diameter: the inscribed angle is 90°',
  },
  zh: {
    title: '让点 P 在圆上移动，比较圆周角和圆心角', central: '圆心角', gripP: '点 P', gripB: '点 B（改变圆心角）',
    presets: ['圆心角 60°', '圆心角 180°（直径）', '把 P 移到另一段弧'],
    figure: (c: number, x: number) => `圆 O，圆心角 ${c}°，圆周角 ${x}°`,
    centralLine: (c: number) => `圆心角 ∠AOB = ${c}°`, reflex: (c: number) => `不含 P 的弧所对的圆心角 = 360° − ${c}° = ${360 - c}°`,
    inscribedLine: (x: number) => `圆周角 ∠APB = ${x}°`, diameter: 'AB 是直径: 圆周角是 90°',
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

const W = 300, H = 300, CX = 150, CY = 150, R = 120;
const rad = (deg: number) => deg * Math.PI / 180;
const at = (r: number, deg: number) => [CX + r * Math.cos(rad(deg)), CY - r * Math.sin(rad(deg))] as const;
const dirTo = (from: readonly [number, number], to: readonly [number, number]) => Math.atan2(from[1] - to[1], to[0] - from[0]) * 180 / Math.PI;
// An arc mark of radius r px at (x, y) from direction a0 counterclockwise to a1.
const arcPath = (x: number, y: number, r: number, a0: number, a1: number) => {
  const span = mod(a1 - a0);
  return `M${x + r * Math.cos(rad(a0))} ${y - r * Math.sin(rad(a0))}A${r} ${r} 0 ${span > 180 ? 1 : 0} 0 ${x + r * Math.cos(rad(a0 + span))} ${y - r * Math.sin(rad(a0 + span))}`;
};

function DragP() {
  const t = TEXT[lang(useLocale())];
  const [c, setC] = useState(110);
  const [p, setP] = useState(90);
  const moveBTo = (deg: number) => { const next = moveB(c, deg, p); setC(next.c); setP(next.p); };
  const pointer = useGrip(W, (name, x, y) => {
    const deg = mod(Math.atan2(CY - y, x - CX) * 180 / Math.PI);
    if (name === 'p') setP(moveP(p, Math.round(deg), c));
    else moveBTo(deg);
  });
  const onKey = (name: 'p' | 'b') => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 2 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -2 : 0;
    if (!d) return;
    event.preventDefault();
    if (name === 'p') setP(moveP(p, p + d, c)); else moveBTo(A_AT + c + d);
  };

  const side = onArc(p, c), x = inscribed(p, c);
  const A = at(R, A_AT), B = at(R, A_AT + c), P = at(R, p);
  const closeTo = Math.min(Math.abs(mod(p - A_AT + 180) - 180), Math.abs(mod(p - A_AT - c + 180) - 180)) < 20;
  const label = (deg: number, extra = 0) => { const [lx, ly] = at(R + 14 + extra, deg); return { x: lx, y: ly + 5 }; };
  const pa = dirTo(P, A), pb = dirTo(P, B);
  // The inscribed angle's mark runs from the ray PA to PB or the other way, whichever is the angle (< 180°).
  const [m0, m1] = mod(pb - pa) < 180 ? [pa, pb] : [pb, pa];
  const reflexStart = side ? A_AT + c : A_AT, reflexEnd = side ? A_AT + 360 : A_AT + c;
  const diameter = c === 180;
  const oMid = (reflexStart + reflexEnd) / 2, pMid = m0 + mod(m1 - m0) / 2;
  // Let the shown numbers come from the drawing itself (they agree with the theorem).
  const shown = Math.round(measured(p, c));

  // A preset central angle; P, if it would be next to the new B, moves to the middle of the other arc.
  const setCentral = (v: number) => { setC(v); if (Math.abs(mod(p - A_AT - v + 180) - 180) < 4) setP(mod(A_AT + v + (360 - v) / 2)); };
  const pickOther = () => setP(mod(side ? A_AT + c + (360 - c) / 2 : A_AT + c / 2));
  const lA = label(A_AT), lB = label(A_AT + c), lP = label(p, closeTo ? 14 : 0);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(side ? 360 - c : c, shown)}>
          <circle cx={CX} cy={CY} r={R} className={f.sText} strokeWidth={1.5} />
          {diameter && <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} className={f.sOk} strokeWidth={3} />}
          <line x1={CX} y1={CY} x2={A[0]} y2={A[1]} className={f.sMuted} strokeWidth={1.2} />
          <line x1={CX} y1={CY} x2={B[0]} y2={B[1]} className={f.sMuted} strokeWidth={1.2} />
          <path d={arcPath(CX, CY, 24, reflexStart, reflexEnd)} className={f.sMuted} strokeWidth={2} />
          <line x1={P[0]} y1={P[1]} x2={A[0]} y2={A[1]} className={f.sAccent} strokeWidth={2} />
          <line x1={P[0]} y1={P[1]} x2={B[0]} y2={B[1]} className={f.sAccent} strokeWidth={2} />
          <path d={arcPath(P[0], P[1], 22, m0, m1)} className={f.sAccent} strokeWidth={2.5} />
          <circle cx={CX} cy={CY} r={3.5} className={f.fText} />
          <text x={CX - 18 * Math.cos(rad(oMid))} y={CY + 18 * Math.sin(rad(oMid)) + 5} textAnchor="middle" className={f.tMuted}>O</text>
          <text x={CX + 42 * Math.cos(rad(oMid))} y={CY - 42 * Math.sin(rad(oMid)) + 5} textAnchor="middle" className={f.tMuted}>{side ? 360 - c : c}°</text>
          <text x={P[0] + 40 * Math.cos(rad(pMid))} y={P[1] - 40 * Math.sin(rad(pMid)) + 5} textAnchor="middle" className={f.tAccent}>{shown}°</text>
          <circle cx={A[0]} cy={A[1]} r={4} className={f.fText} />
          <text x={lA.x} y={lA.y} textAnchor="middle" className={f.tText}>A</text>
          <g data-grip="b" className={f.grip} tabIndex={0} role="slider" aria-label={t.gripB} aria-valuemin={30} aria-valuemax={180} aria-valuenow={c} aria-valuetext={`${c}°`} onKeyDown={onKey('b')}>
            <circle cx={B[0]} cy={B[1]} r={20} fill="transparent" />
            <circle cx={B[0]} cy={B[1]} r={7} className={f.fText} />
          </g>
          <text x={lB.x} y={lB.y} textAnchor="middle" className={f.tText}>B</text>
          <g data-grip="p" className={f.grip} tabIndex={0} role="slider" aria-label={t.gripP} aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.round(p)} aria-valuetext={`∠APB = ${shown}°`} onKeyDown={onKey('p')}>
            <circle cx={P[0]} cy={P[1]} r={22} fill="transparent" />
            <circle cx={P[0]} cy={P[1]} r={8} className={f.fAccent} />
          </g>
          <text x={lP.x} y={lP.y} textAnchor="middle" className={f.tAccent}>P</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{side ? t.reflex(c) : t.centralLine(c)}</span>
        <span className={f.big}>{t.inscribedLine(shown)}</span>
        <span className={f.line}>{shown} × 2 = {2 * shown}</span>
        {diameter && <span className={f.line} style={{ color: 'var(--success)', fontWeight: 700 }}>{t.diameter}</span>}
      </p>
      <DemoStepper label={t.central} valueText={`${c}°`} min={30} max={180} step={2} value={c} onChange={v => moveBTo(A_AT + v)} />
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} aria-pressed={c === 60} onClick={() => setCentral(60)}>{t.presets[0]}</button>
        <button type="button" className={f.button} aria-pressed={c === 180} onClick={() => setCentral(180)}>{t.presets[1]}</button>
        <button type="button" className={f.button} onClick={pickOther}>{t.presets[2]}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'drag-p': () => <DragP />,
};
