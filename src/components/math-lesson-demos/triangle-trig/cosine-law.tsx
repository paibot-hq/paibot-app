import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, MIN, SUM, angleOf, b, c2, kind, pointA, twoAbCos } from './cosine-law-math';

// triangle-trig/cosine-law's demo. angle (step 5, acute, right or obtuse): a = CB = 4 and b = CA = 3 fixed and the angle
// C changed (A dragged on its circle, or the stepper). c² = a² + b² − 2ab cos C term by term, and a bar of c² against
// the mark at a² + b² = 25: shorter when C is acute, equal when right, longer when obtuse.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '角 C を変えて、c² と a² + b² をくらべる', sep: '、', angle: '角 C', grip: '頂点 A（C を中心に回る）',
    kinds: { acute: 'c² < a² + b²（鋭角）', right: 'c² = a² + b²（直角）', obtuse: 'c² > a² + b²（鈍角）' },
    figure: (c: number) => `a = CB = 4、b = CA = 3、C = ${c}° の三角形 ABC`, bars: (v: string) => `c² = ${v} の棒と、a² + b² = 25 の目盛り`,
  },
  en: {
    title: 'Change the angle C and compare c² with a² + b²', sep: ', ', angle: 'Angle C', grip: 'Vertex A (turns about C)',
    kinds: { acute: 'c² < a² + b² (acute)', right: 'c² = a² + b² (right angle)', obtuse: 'c² > a² + b² (obtuse)' },
    figure: (c: number) => `Triangle ABC with a = CB = 4, b = CA = 3, C = ${c}°`, bars: (v: string) => `A bar for c² = ${v} and a mark at a² + b² = 25`,
  },
  zh: {
    title: '改变角 C，比较 c² 和 a² + b²', sep: '，', angle: '角 C', grip: '顶点 A（绕 C 转动）',
    kinds: { acute: 'c² < a² + b²（锐角）', right: 'c² = a² + b²（直角）', obtuse: 'c² > a² + b²（钝角）' },
    figure: (c: number) => `a = CB = 4、b = CA = 3、C = ${c}° 的三角形 ABC`, bars: (v: string) => `c² = ${v} 的条形和 a² + b² = 25 的刻度`,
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

const XL = -3.5, XR = 4.5, YB = -0.5, YT = 3.5, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
// The bar chart: 0 to 50 across.
const BW = 340, BH = 76, PAD = 14, BX = (v: number) => PAD + (v / 50) * (BW - 2 * PAD);

function Angle() {
  const t = TEXT[lang(useLocale())];
  const [c, setC] = useState(75);
  const change = (v: number) => setC(Math.max(MIN, Math.min(MAX, Math.round(v))));
  const pointer = useGrip(W, (_, x, y) => change(angleOf(x / U + XL, (H - y) / U + YB)));
  const onKey = (event: KeyboardEvent) => {
    // Right and Up add 1°, as on a slider (A then moves counterclockwise).
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    change(c + step);
  };

  const [ax, ay] = pointA(c), sq = c2(c), k = kind(c);
  const barClass = k === 'right' ? f.fOk : f.fAccent;
  // The angle's number: on the bisector, 33px from C, clear of the arc (r 18). When C is large, AB passes close to C,
  // so the number goes on the bisector just beyond AB (14px past where they meet, and never nearer C than 34px). When
  // C is under 45°, it goes below CB beside C (inside the thin angle it would lie on CA or the arc).
  const r = 18, rad = (c * Math.PI) / 180, small = c < 45;
  const dx = Math.cos(rad / 2), dy = Math.sin(rad / 2), ex = ax - 4, ey = ay;
  const toAB = (4 * ey) / (dx * ey - dy * ex) * U; // px from C to AB along the bisector
  const lr = c > 120 ? Math.max(toAB, 20) + 14 : 33;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(c)}>
          <path d={`M${X(-b)},${Y(0)} A${b * U},${b * U} 0 0 1 ${X(b)},${Y(0)}`} className={`${f.sLine} ${f.dash}`} strokeWidth={1.2} />
          <polygon points={`${X(0)},${Y(0)} ${X(4)},${Y(0)} ${X(ax)},${Y(ay)}`} className={f.fSoft} />
          <line x1={X(0)} y1={Y(0)} x2={X(4)} y2={Y(0)} className={f.sText} strokeWidth={2} />
          <line x1={X(0)} y1={Y(0)} x2={X(ax)} y2={Y(ay)} className={f.sText} strokeWidth={2} />
          <line x1={X(4)} y1={Y(0)} x2={X(ax)} y2={Y(ay)} className={f.sAccent} strokeWidth={4} strokeLinecap="round" />
          {c === 90
            ? <path d={`M${X(0) + 12},${Y(0)} v-12 h-12`} className={f.sOk} strokeWidth={1.5} fill="none" />
            : <path d={`M${X(0) + r},${Y(0)} A${r},${r} 0 0 0 ${X(0) + r * Math.cos(rad)},${Y(0) - r * Math.sin(rad)}`} className={f.sMuted} strokeWidth={1.5} />}
          <text x={small ? X(0) + 22 : X(0) + lr * Math.cos(rad / 2)} y={small ? Y(0) + 16 : Y(0) - lr * Math.sin(rad / 2) + 4} textAnchor="middle" className={f.tMuted}>{c}°</text>
          <text x={X(2)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>a = 4</text>
          <text x={X(ax / 2) - 10 * Math.sin(rad)} y={Y(ay / 2) - 10 * Math.cos(rad) + 4} textAnchor="end" className={f.tMuted}>b = 3</text>
          <text x={X((ax + 4) / 2) + 8} y={Y(ay / 2) - 10} className={f.tAccent}>c</text>
          <text x={X(0) - 6} y={Y(0) + 16} textAnchor="end" className={f.tText} fontWeight={700}>C</text>
          <text x={X(4) + 6} y={Y(0) + 16} className={f.tText} fontWeight={700}>B</text>
          <g data-grip="a" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={c}
            aria-valuetext={`C = ${c}°`} onKeyDown={onKey}>
            <circle cx={X(ax)} cy={Y(ay)} r={22} fill="transparent" />
            <circle cx={X(ax)} cy={Y(ay)} r={6} className={f.fText} />
          </g>
          <text x={X(ax) + (ax / b) * 14} y={Y(ay) - (ay / b) * 14 + 4} textAnchor="middle" className={f.tText} fontWeight={700}>A</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>a² + b² = <b>{SUM}</b>{t.sep}2ab cos C = 24 cos C = <b>{fmt(twoAbCos(c))}</b></span>
        <span className={f.line}>c² = 25 − 24 cos C = <b>{fmt(sq)}</b></span>
        <span className={f.big}>{t.kinds[k]}</span>
      </p>
      <div className={f.svgWrap}>
        <svg width={BW} height={BH} viewBox={`0 0 ${BW} ${BH}`} role="img" aria-label={t.bars(fmt(sq))}>
          <text x={BX(0)} y={14} className={k === 'right' ? f.tOk : f.tAccent}>c² = {fmt(sq)}</text>
          <rect x={BX(0)} y={24} width={BX(50) - BX(0)} height={18} rx={3} className={f.sLine} />
          <rect x={BX(0)} y={24} width={BX(sq) - BX(0)} height={18} rx={3} className={barClass} />
          <line x1={BX(25)} y1={20} x2={BX(25)} y2={48} className={f.sText} strokeWidth={2} />
          {[0, 25, 50].map(v => <text key={v} x={BX(v)} y={66} textAnchor={v === 0 ? 'start' : v === 50 ? 'end' : 'middle'} className={f.tMuted}>{v === 25 ? 'a² + b² = 25' : v}</text>)}
        </svg>
      </div>
      <DemoStepper label={t.angle} valueText={`${c}°`} min={MIN} max={MAX} step={1} value={c} onChange={change} />
      <div className={f.row}>
        {[30, 90, 150].map(v => <button key={v} type="button" className={f.button} aria-pressed={c === v} onClick={() => change(v)}>{v}°</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'angle': () => <Angle />,
};
