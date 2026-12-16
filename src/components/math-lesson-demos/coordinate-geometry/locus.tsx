import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { apollonius, pointAt } from './locus-math';

// coordinate-geometry/locus's demo. apollonius (step 3): the lesson's A(0, 0), B(3, 0) and the points P with PA/PB = k:
// the circle of Apollonius (diameter from the internal to the external division point), or for k = 1 the perpendicular
// bisector x = 1.5. P is dragged along it (or set by θ); PA, PB and their ratio are read under the figure. It starts at the
// lesson's k = 2: (x − 4)² + y² = 4, P = (4, 2). Scrubbing the figure sideways away from P changes k.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '比 k を変えて、PA : PB = k : 1 の点の軌跡を見る', k: '比 k = PA/PB', theta: 'P の位置 θ', y: 'P の y 座標', grip: '点 P', sep: '、',
    figure: (k: string) => `A(0, 0)、B(3, 0) からの距離の比が ${k} : 1 の点の軌跡`,
    circle: (cx: string, r: string) => `円：中心 (${cx}, 0)、半径 ${r}`, points: (i: string, o: string) => `内分点 (${i}, 0)、外分点 (${o}, 0)`,
    line: 'k = 1 では円にならず、垂直二等分線 x = 1.5', mid: '内分点（中点）(1.5, 0)',
    cut: (cx: string, r: string) => `円の一部は表示範囲の外（中心 (${cx}, 0)、半径 ${r}）`, pOut: (k: string) => `P は表示範囲の外（PA/PB = ${k} のまま）`,
  },
  en: {
    title: 'Change the ratio k and see the locus of points with PA : PB = k : 1', k: 'Ratio k = PA/PB', theta: 'Position of P, θ', y: 'y-coordinate of P', grip: 'Point P', sep: ', ',
    figure: (k: string) => `The locus of points whose distances from A(0, 0) and B(3, 0) are in the ratio ${k} : 1`,
    circle: (cx: string, r: string) => `Circle: center (${cx}, 0), radius ${r}`, points: (i: string, o: string) => `Internal division point (${i}, 0), external division point (${o}, 0)`,
    line: 'For k = 1 it is not a circle but the perpendicular bisector x = 1.5', mid: 'Internal division point (midpoint) (1.5, 0)',
    cut: (cx: string, r: string) => `Part of the circle is outside the view (center (${cx}, 0), radius ${r})`, pOut: (k: string) => `P is outside the view (PA/PB is still ${k})`,
  },
  zh: {
    title: '改变比 k，看满足 PA : PB = k : 1 的点的轨迹', k: '比 k = PA/PB', theta: 'P 的位置 θ', y: 'P 的 y 坐标', grip: '点 P', sep: '，',
    figure: (k: string) => `到 A(0, 0)、B(3, 0) 的距离之比为 ${k} : 1 的点的轨迹`,
    circle: (cx: string, r: string) => `圆: 圆心 (${cx}, 0)，半径 ${r}`, points: (i: string, o: string) => `内分点 (${i}, 0)，外分点 (${o}, 0)`,
    line: 'k = 1 时不是圆，而是垂直平分线 x = 1.5', mid: '内分点（中点）(1.5, 0)',
    cut: (cx: string, r: string) => `圆的一部分在显示范围之外（圆心 (${cx}, 0)，半径 ${r}）`, pOut: (k: string) => `P 在显示范围之外（PA/PB 仍是 ${k}）`,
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

const B = 3, XL = -4.5, XR = 10.5, YB = -6, YT = 6, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const num = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)).replace('-', '−') : fmt(x));
const inView = ([x, y]: readonly [number, number]) => x >= XL && x <= XR && y >= YB && y <= YT;

function Apollonius() {
  const t = TEXT[lang(useLocale())];
  const [k, setK] = useState(2);
  const [theta, setTheta] = useState(90);
  const [py, setPy] = useState(2);
  const clip = `g6-apo-${useId().replace(/:/g, '')}`;
  const base = useRef(k);
  const setRatio = (x: number) => setK(Math.max(0.5, Math.min(3, Math.round(x * 20) / 20)));
  const s = apollonius(k, B);
  const pointer = useFigurePointer(W, (_, x, y) => {
    const ux = x / U + XL, uy = (H - y) / U + YB;
    if (s.kind === 'line') setPy(Math.max(-5.25, Math.min(5.25, Math.round(uy * 4) / 4)));
    else { let deg = Math.round(Math.atan2(uy, ux - s.cx) * 180 / Math.PI); if (deg < 0) deg += 360; setTheta(deg % 360); }
  }, (dx, start) => {
    if (start) base.current = k;
    else setRatio(base.current + dx / 160);
  });
  const onKey = (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    if (s.kind === 'line') setPy(Math.max(-5.25, Math.min(5.25, py + d * 0.25)));
    else setTheta((theta + d * 2 + 360) % 360);
  };

  const P: [number, number] = s.kind === 'line' ? [s.x, py] : pointAt(s.cx, s.r, theta);
  const pIn = inView(P), pa = Math.hypot(P[0], P[1]), pb = Math.hypot(P[0] - B, P[1]);
  const fits = s.kind === 'line' || (s.cx - s.r >= XL && s.cx + s.r <= XR && s.r <= YT);
  const near = Math.min(Math.hypot(X(P[0]) - X(0), Y(P[1]) - Y(0)), Math.hypot(X(P[0]) - X(B), Y(P[1]) - Y(0))) < 20;
  const kText = fmt(k);
  const gx = Math.max(8, Math.min(W - 8, X(P[0]))), gy = Math.max(8, Math.min(H - 8, Y(P[1])));

  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(kText)}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          {Array.from({ length: XR - XL }, (_, i) => Math.ceil(XL) + i).map(v => <line key={`x${v}`} x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.6} />)}
          {Array.from({ length: YT - YB + 1 }, (_, i) => YB + i).map(v => <line key={`y${v}`} x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.6} />)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} />
          {/* Numbers every 2, so that the centre, the radius and the division points can be read off the grid. */}
          {[-4, -2, 2, 4, 6, 8, 10].map(v => <text key={`tx${v}`} x={X(v)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>{String(v).replace('-', '−')}</text>)}
          {[-4, -2, 2, 4].map(v => <text key={`ty${v}`} x={X(0) - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{String(v).replace('-', '−')}</text>)}
          <text x={W - 4} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 5} y={11} className={f.tMuted}>y</text>
          {s.kind === 'circle'
            ? <circle cx={X(s.cx)} cy={Y(0)} r={s.r * U} className={f.sAccent} strokeWidth={2.5} clipPath={`url(#${clip})`} />
            : <line x1={X(s.x)} y1={0} x2={X(s.x)} y2={H} className={f.sAccent} strokeWidth={2.5} />}
          {pIn && <>
            <line x1={X(0)} y1={Y(0)} x2={X(P[0])} y2={Y(P[1])} className={f.sText} strokeWidth={1.5} />
            <line x1={X(B)} y1={Y(0)} x2={X(P[0])} y2={Y(P[1])} className={f.sOk} strokeWidth={1.5} />
          </>}
          {[s.inner, ...(s.kind === 'circle' ? [s.outer] : [])].filter(x => x >= XL && x <= XR).map((x, i) => <circle key={i} cx={X(x)} cy={Y(0)} r={4.5}
            style={{ fill: 'var(--bg)', stroke: 'var(--accent)', strokeWidth: 2 }} />)}
          <circle cx={X(0)} cy={Y(0)} r={4} className={f.fText} />
          <circle cx={X(B)} cy={Y(0)} r={4} className={f.fText} />
          <text x={X(0) - 8} y={Y(0) + 16} textAnchor="end" className={f.tText}>A</text>
          <text x={X(B) + 6} y={Y(0) + 16} className={f.tText}>B</text>
          {/* The grip stays mounted (and keeps the keyboard focus) when P leaves the view: it waits at the edge, hollow. */}
          <g data-grip="p" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip}
            aria-valuemin={s.kind === 'line' ? -5.25 : 0} aria-valuemax={s.kind === 'line' ? 5.25 : 359} aria-valuenow={s.kind === 'line' ? py : theta}
            aria-valuetext={`P(${fmt(P[0])}, ${fmt(P[1])})`} onKeyDown={onKey}>
            <circle cx={gx} cy={gy} r={22} fill="transparent" />
            <circle cx={gx} cy={gy} r={7} className={pIn ? f.fText : f.sText} strokeWidth={2} />
          </g>
          {pIn && <text x={X(P[0]) + 10} y={Y(P[1]) - 10 - (near ? 14 : 0)} className={f.tText} fontWeight={700}>P</text>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {pIn ? <span className={f.big}>PA = {fmt(pa)}{t.sep}PB = {fmt(pb)}{t.sep}PA/PB = {fmt(pa / pb)}</span>
          : <span className={f.big}>{t.pOut(kText)}</span>}
        {s.kind === 'circle' ? <>
          <span className={f.line}>{t.circle(num(s.cx), num(s.r))}</span>
          <span className={f.line}>{t.points(num(s.inner), num(s.outer))}</span>
          {!fits && <span className={f.warnLine}>{t.cut(num(s.cx), num(s.r))}</span>}
        </> : <>
          <span className={f.line}>{t.line}</span>
          <span className={f.line}>{t.mid}</span>
        </>}
      </p>
      <DemoStepper label={t.k} valueText={kText} min={0.5} max={3} step={0.05} value={k} onChange={setRatio} />
      {s.kind === 'circle'
        ? <DemoStepper label={t.theta} valueText={`${theta}°`} min={0} max={359} step={1} value={theta} onChange={x => setTheta(((Math.round(x) % 360) + 360) % 360)} />
        : <DemoStepper label={t.y} valueText={fmt(py)} min={-5.25} max={5.25} step={0.25} value={py} onChange={setPy} />}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'apollonius': () => <Apollonius />,
};
