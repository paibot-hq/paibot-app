import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dragAngle, fracText, piText, sector } from './sector-math';

// circle-solid/sector's demo. angle (step 1): a sector of a circle drawn at 120px whatever its radius (the radius only
// relabels it), its central angle from 5° to 360°: its share of the circle, its arc and its area as fractions of π. Drag
// the end of the arc, or scrub the figure sideways.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '中心角を変えて、円全体に対する割合を見る', angle: '中心角', radius: '半径', more: '半径を変える',
    figure: (a: number, r: number) => `半径 ${r} cm、中心角 ${a}° のおうぎ形`, grip: '弧の端（中心角）',
    share: (a: number, s: string) => `円全体の ${a}/360 = ${s}`,
    arc: (r: number, a: number, v: string) => `弧の長さ 2π × ${r} × ${a}/360 = ${v} cm`,
    area: (r: number, a: number, v: string) => `面積 π × ${r}² × ${a}/360 = ${v} cm²`,
    whole: (c: string, s: string) => `円全体：円周 ${c} cm、面積 ${s} cm²`,
    note: '半径を変えても図の大きさは変わらず、ラベルと数だけが変わります。',
  },
  en: {
    title: 'Change the central angle and see its share of the whole circle', angle: 'Central angle', radius: 'Radius', more: 'Change the radius',
    figure: (a: number, r: number) => `A sector with radius ${r} cm and central angle ${a}°`, grip: 'End of the arc (central angle)',
    share: (a: number, s: string) => `${a}/360 of the whole circle = ${s}`,
    arc: (r: number, a: number, v: string) => `Arc length 2π × ${r} × ${a}/360 = ${v} cm`,
    area: (r: number, a: number, v: string) => `Area π × ${r}² × ${a}/360 = ${v} cm²`,
    whole: (c: string, s: string) => `The whole circle: circumference ${c} cm, area ${s} cm²`,
    note: 'The radius changes the labels and numbers only, not the size of the drawing.',
  },
  zh: {
    title: '改变圆心角，看它占整个圆的比例', angle: '圆心角', radius: '半径', more: '改变半径',
    figure: (a: number, r: number) => `半径 ${r} cm、圆心角 ${a}° 的扇形`, grip: '弧的端点（圆心角）',
    share: (a: number, s: string) => `整个圆的 ${a}/360 = ${s}`,
    arc: (r: number, a: number, v: string) => `弧长 2π × ${r} × ${a}/360 = ${v} cm`,
    area: (r: number, a: number, v: string) => `面积 π × ${r}² × ${a}/360 = ${v} cm²`,
    whole: (c: string, s: string) => `整个圆: 周长 ${c} cm，面积 ${s} cm²`,
    note: '改变半径时，图的大小不变，只有标注和数值改变。',
  },
} as const;

// The figure's pointer: a grip (data-grip) follows the finger; elsewhere a sideways move of 6px or more (more sideways than
// up or down) scrubs. A tap changes nothing, and a vertical move is left to the page's scrolling.
function useFigurePointer(W: number, grip: (name: string, x: number, y: number) => void, scrub?: (dx: number, start: boolean) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef({ grip, scrub });
  on.current = { grip, scrub };
  const drag = useRef<{ mode: 'grip' | 'maybe' | 'scrub'; name: string; id: number; x: number; y: number } | null>(null);
  const scale = () => { const rect = ref.current!.getBoundingClientRect(); return { rect, k: W / (rect.width || W) }; };
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const capture = (event: ReactPointerEvent<SVGSVGElement>) => { try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ } };
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    ref,
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      if (event.button) return;
      const handle = (event.target as Element).closest?.('[data-grip]');
      if (handle) {
        drag.current = { mode: 'grip', name: handle.getAttribute('data-grip') ?? '', id: event.pointerId, x: event.clientX, y: event.clientY };
        capture(event);
        event.preventDefault();
      } else if (on.current.scrub) drag.current = { mode: 'maybe', name: '', id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      const { rect, k } = scale();
      if (d.mode === 'grip') { on.current.grip(d.name, (event.clientX - rect.left) * k, (event.clientY - rect.top) * k); return; }
      if (d.mode === 'maybe') {
        const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
        if (dx < 6 || dx <= dy) { if (dy > 10) drag.current = null; return; }
        d.mode = 'scrub';
        d.x = event.clientX;
        capture(event);
        on.current.scrub?.(0, true);
        return;
      }
      on.current.scrub?.((event.clientX - d.x) * k, false);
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

const W = 320, H = 300, CX = 160, CY = 150, R = 120;
const rad = (deg: number) => deg * Math.PI / 180;
const at = (r: number, deg: number) => [CX + r * Math.cos(rad(deg)), CY - r * Math.sin(rad(deg))] as const;
const clampAngle = (a: number) => Math.max(5, Math.min(360, Math.round(a / 5) * 5));

function SectorAngle() {
  const t = TEXT[lang(useLocale())];
  const [a, setA] = useState(45);
  const [r, setR] = useState(16);
  const base = useRef(a);
  const pointer = useFigurePointer(W, (_, x, y) => {
    let deg = Math.atan2(CY - y, x - CX) * 180 / Math.PI;
    if (deg < 0) deg += 360;
    // The side the arc's end came from decides near the start: it stops at 360° or 5° rather than wrapping round.
    setA(dragAngle(a, deg));
  }, (dx, start) => {
    if (start) base.current = a;
    else setA(clampAngle(base.current + dx * 0.75));
  });
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 0;
    if (!step) return;
    event.preventDefault();
    setA(clampAngle(a + step));
  };

  const s = sector(a, r), full = a === 360;
  const [ex, ey] = at(R, a), [sx, sy] = at(R, 0);
  const path = full ? '' : `M${CX} ${CY}L${sx} ${sy}A${R} ${R} 0 ${a > 180 ? 1 : 0} 0 ${ex.toFixed(1)} ${ey.toFixed(1)}Z`;
  const [lx, ly] = at(a < 30 ? 140 : 40, a / 2);
  const [rx, ry] = at(R / 2, 0);

  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(a, r)}>
          <circle cx={CX} cy={CY} r={R} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          {full ? <circle cx={CX} cy={CY} r={R} className={f.fSoft} /> : <path d={path} className={f.fSoft} />}
          {full ? <circle cx={CX} cy={CY} r={R} className={f.sAccent} strokeWidth={3} />
            : <path d={`M${sx} ${sy}A${R} ${R} 0 ${a > 180 ? 1 : 0} 0 ${ex.toFixed(1)} ${ey.toFixed(1)}`} className={f.sAccent} strokeWidth={3} />}
          <line x1={CX} y1={CY} x2={sx} y2={sy} className={f.sText} strokeWidth={2} />
          {!full && <line x1={CX} y1={CY} x2={ex} y2={ey} className={f.sText} strokeWidth={2} />}
          {!full && <text x={lx} y={ly + 4} textAnchor="middle" className={f.tAccent}>{a}°</text>}
          <text x={rx} y={ry + 18} textAnchor="middle" className={f.tText}>{r} cm</text>
          <circle cx={CX} cy={CY} r={3} className={f.fText} />
          <g data-grip="end" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={5} aria-valuemax={360}
            aria-valuenow={a} aria-valuetext={`${a}°`} onKeyDown={onKey}>
            <circle cx={ex} cy={ey} r={22} fill="transparent" />
            <circle cx={ex} cy={ey} r={8} className={f.fAccent} />
          </g>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {full ? <span className={f.big}>{t.whole(piText(s.arc), piText(s.area))}</span> : <>
          <span className={f.big}>{t.share(a, fracText(s.share))}</span>
          <span className={f.line}>{t.arc(r, a, piText(s.arc))}</span>
          <span className={f.line}>{t.area(r, a, piText(s.area))}</span>
        </>}
      </p>
      <DemoStepper label={t.angle} valueText={`${a}°`} min={5} max={360} step={5} value={a} onChange={x => setA(clampAngle(x))} />
      <details className={f.more}>
        <summary>{t.more}</summary>
        <DemoStepper label={t.radius} valueText={`${r} cm`} min={1} max={20} step={1} value={r} onChange={setR} />
        <p className={f.readout}>{t.note}</p>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'angle': () => <SectorAngle />,
};
