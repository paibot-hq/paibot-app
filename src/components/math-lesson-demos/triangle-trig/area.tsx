import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, MIN, a, angleOf, area, b, exact, flip, height, pointA } from './area-math';

// triangle-trig/area's demo. angle (step 2, obtuse and right angles): a = CB = 5 and b = CA = 4 fixed, A moved on the
// upper half of the circle of radius 4 about C. The height AH = 4 sin C and the area S = 10 sin C; when C is obtuse, H is
// on BC extended and the angle at C in the right triangle AHC is 180° − C. "Make it 180° − C" moves A there and keeps
// the values from before beside the new ones. Presets 30°, 90° and the lesson's 135° (S = 5√2).

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '角 C を変えて、高さ AH と面積 S を見る', sep: '、', angle: '角 C', grip: '頂点 A（円の上を動く）', flip: '180° − C にする',
    height: '高さ', area: '面積', right: '直角：S = 10 が最大', same: '同じ位置です', before: '前', after: 'いま', colon: '：', supp: (n: number) => `（180° − C = ${n}°）`,
    figure: (c: number) => `CB = 5、CA = 4、C = ${c}° の三角形 ABC と高さ AH`,
  },
  en: {
    title: 'Change the angle C and watch the height AH and the area S', sep: ', ', angle: 'Angle C', grip: 'Vertex A (moves on the circle)', flip: 'Make it 180° − C',
    height: 'Height', area: 'Area', right: 'Right angle: S = 10 is the largest', same: 'It is the same position', before: 'Before', after: 'Now', colon: ': ', supp: (n: number) => ` (180° − C = ${n}°)`,
    figure: (c: number) => `Triangle ABC with CB = 5, CA = 4, C = ${c}°, and its height AH`,
  },
  zh: {
    title: '改变角 C，观察高 AH 和面积 S', sep: '，', angle: '角 C', grip: '顶点 A（在圆上移动）', flip: '变成 180° − C',
    height: '高', area: '面积', right: '直角: S = 10 最大', same: '位置相同', before: '之前', after: '现在', colon: ': ', supp: (n: number) => `（180° − C = ${n}°）`,
    figure: (c: number) => `CB = 5、CA = 4、C = ${c}° 的三角形 ABC 和高 AH`,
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

const XL = -4.6, XR = 6, YB = -1.3, YT = 4.8, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const ARC = 18;
// An arc of radius ARC about C from the direction `from` to `to` (degrees, counterclockwise).
const arc = (from: number, to: number) => {
  const p = (d: number) => `${X(0) + ARC * Math.cos((d * Math.PI) / 180)},${Y(0) - ARC * Math.sin((d * Math.PI) / 180)}`;
  return `M${p(from)} A${ARC},${ARC} 0 ${to - from > 180 ? 1 : 0} 0 ${p(to)}`;
};

type Values = { c: number; h: number; s: number };

function Angle() {
  const t = TEXT[lang(useLocale())];
  const [c, setC] = useState(50);
  const [before, setBefore] = useState<Values | null>(null);
  const change = (v: number) => { setBefore(null); setC(Math.max(MIN, Math.min(MAX, Math.round(v)))); };
  const pointer = useGrip(W, (_, x, y) => change(angleOf(x / U + XL, (H - y) / U + YB)));
  const onKey = (event: KeyboardEvent) => {
    // Right and Up add 1°, as on a slider (A then moves counterclockwise).
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    change(c + step);
  };
  const toFlip = () => { setBefore({ c, h: height(c), s: area(c) }); setC(flip(c)); };

  const [ax, ay] = pointA(c), obtuse = c > 90, rightAngle = c === 90;
  const ex = exact(c);
  const values = (v: Values) => `C = ${v.c}°${t.sep}AH = ${fmt(v.h)}${t.sep}S = ${fmt(v.s)}`;
  // b's label beside the middle of CA, on the side away from B; far enough out that its width clears the side.
  const nx = -Math.sin((c * Math.PI) / 180), ny = Math.cos((c * Math.PI) / 180), off = 6 + 16 * Math.abs(nx) + 6 * Math.abs(ny);
  const bx = X(ax / 2) + nx * off, by = Y(ay / 2) - ny * off + 4;
  // A's label outside the circle.
  const lx = X(ax) + (ax / b) * 14, ly = Y(ay) - (ay / b) * 14 + 4;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(c)}>
          <path d={`M${X(-b)},${Y(0)} A${b * U},${b * U} 0 0 1 ${X(b)},${Y(0)}`} className={`${f.sLine} ${f.dash}`} strokeWidth={1.2} />
          <polygon points={`${X(0)},${Y(0)} ${X(5)},${Y(0)} ${X(ax)},${Y(ay)}`} className={f.fSoft} />
          {obtuse && <line x1={X(0)} y1={Y(0)} x2={X(ax)} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          <line x1={X(ax)} y1={Y(ay)} x2={X(ax)} y2={Y(0)} className={`${f.sAccent} ${f.dash}`} strokeWidth={2} />
          {!rightAngle && <path d={`M${X(ax) + (obtuse ? 8 : -8)},${Y(0)} v-8 h${obtuse ? -8 : 8}`} className={f.sAccent} strokeWidth={1.2} fill="none" />}
          <polygon points={`${X(0)},${Y(0)} ${X(5)},${Y(0)} ${X(ax)},${Y(ay)}`} className={f.sText} strokeWidth={2} strokeLinejoin="round" />
          <path d={arc(0, c)} className={f.sMuted} strokeWidth={1.5} />
          {obtuse && <path d={arc(c, 180)} className={f.sOk} strokeWidth={2.5} />}
          {/* At 90° H is C itself: its dot and letter would sit on C's. */}
          {!rightAngle && <>
            <circle cx={X(ax)} cy={Y(0)} r={3} className={f.fAccent} />
            <text x={X(ax) + (obtuse ? -4 : 0)} y={Y(0) + 16} textAnchor={obtuse ? 'end' : 'middle'} className={f.tAccent}>H</text>
          </>}
          <text x={X(a / 2)} y={Y(0) + 34} textAnchor="middle" className={f.tMuted}>a = {a}</text>
          <text x={bx} y={by} textAnchor="middle" className={f.tMuted}>b = {b}</text>
          <text x={X(0) + (obtuse ? 10 : -6)} y={Y(0) + 16} textAnchor={obtuse ? 'start' : 'end'} className={f.tText} fontWeight={700}>C</text>
          <text x={X(5) + 6} y={Y(0) + 16} className={f.tText} fontWeight={700}>B</text>
          <g data-grip="a" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={c}
            aria-valuetext={`C = ${c}°`} onKeyDown={onKey}>
            <circle cx={X(ax)} cy={Y(ay)} r={22} fill="transparent" />
            <circle cx={X(ax)} cy={Y(ay)} r={6} className={f.fText} />
          </g>
          <text x={lx} y={ly} textAnchor="middle" className={f.tText} fontWeight={700}>A</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>C = <b>{c}°</b>{obtuse && t.supp(180 - c)}{t.sep}sin C = <b>{ex ? `${ex.sin}${ex.sin.length > 1 ? ` ≈ ${fmt(Math.sin((c * Math.PI) / 180), 3)}` : ''}` : fmt(Math.sin((c * Math.PI) / 180), 3)}</b></span>
        <span className={f.line}>{t.height} AH = 4 sin C = <b>{fmt(height(c))}</b></span>
        <span className={f.big}>{t.area} S = ½ × 5 × 4 × sin C = {ex && ex.area !== '5' && ex.area !== '10' ? `${ex.area} ≈ ` : ''}{fmt(area(c))}</span>
        {rightAngle && <span className={f.line}><b>{t.right}</b></span>}
        {before && <span className={f.line}>{before.c === c ? t.same : <>{t.before}{t.colon}{values(before)}<br />{t.after}{t.colon}{values({ c, h: height(c), s: area(c) })}</>}</span>}
      </p>
      <DemoStepper label={t.angle} valueText={`${c}°`} min={MIN} max={MAX} step={1} value={c} onChange={change} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={toFlip}>{t.flip}</button>
        {[30, 90, 135].map(v => <button key={v} type="button" className={f.button} aria-pressed={c === v} onClick={() => change(v)}>{v}°</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'angle': () => <Angle />,
};
