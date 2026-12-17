import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { c2Text, cText, compare, outerSquare, triangle, type Pt } from './sides-math';

// pythagoras/sides' demo. squares (step 1): the triangle with CB = a (up), CA = b (across) and ∠C, and the square on each
// side with its area; a² + b² against c². It starts at the lesson's park, a = 6, b = 8, ∠C = 90° (c = 10). Drag A or B to
// change b or a (the scale holds still while dragging, and fits the figure again on release); ∠C is folded away.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '2辺の長さを変えて、3つの正方形の面積をくらべる', a: 'a（CB）', b: 'b（CA）', c: '∠C', more: '∠C を変える',
    figure: (a: number, b: number, c: number) => `CB = ${a}、CA = ${b}、∠C = ${c}° の三角形と、3辺の上の正方形`, gripA: '頂点 A（b を変える）', gripB: '頂点 B（a を変える）',
    equal: (exact: string, about: string | null) => `等しい：c = ${exact}${about ? `（約 ${about}）` : ''}`,
    greater: 'a² + b² > c²（直角三角形ではない）', less: 'a² + b² < c²（直角三角形ではない）',
  },
  en: {
    title: 'Change the two sides and compare the areas of the three squares', a: 'a (CB)', b: 'b (CA)', c: '∠C', more: 'Change ∠C',
    figure: (a: number, b: number, c: number) => `A triangle with CB = ${a}, CA = ${b}, ∠C = ${c}°, and the squares on its three sides`, gripA: 'Vertex A (changes b)', gripB: 'Vertex B (changes a)',
    equal: (exact: string, about: string | null) => `Equal: c = ${exact}${about ? ` (about ${about})` : ''}`,
    greater: 'a² + b² > c² (not a right triangle)', less: 'a² + b² < c² (not a right triangle)',
  },
  zh: {
    title: '改变两条边的长，比较三个正方形的面积', a: 'a（CB）', b: 'b（CA）', c: '∠C', more: '改变 ∠C',
    figure: (a: number, b: number, c: number) => `CB = ${a}、CA = ${b}、∠C = ${c}° 的三角形，以及三条边上的正方形`, gripA: '顶点 A（改变 b）', gripB: '顶点 B（改变 a）',
    equal: (exact: string, about: string | null) => `相等: c = ${exact}${about ? `（约 ${about}）` : ''}`,
    greater: 'a² + b² > c²（不是直角三角形）', less: 'a² + b² < c²（不是直角三角形）',
  },
} as const;

// The figure's pointer: a grip (data-grip) follows the finger, and `end` is told when it is let go. A tap changes nothing,
// and elsewhere the page scrolls.
function useGrip(W: number, grip: (name: string, x: number, y: number) => void, end: () => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef({ grip, end });
  on.current = { grip, end };
  const drag = useRef<{ name: string; id: number } | null>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const release = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
    on.current.end();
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
      on.current.grip(d.name, (event.clientX - rect.left) * k, (event.clientY - rect.top) * k);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    // A pointer that is not captured (a move that has not yet become a scrub, or a refused capture) ends at the edge.
    onPointerLeave(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id === event.pointerId && !event.currentTarget.hasPointerCapture?.(event.pointerId)) release(event);
    },
  };
}

const W = 340, H = 300, PAD = 14;
interface Fit { s: number; ox: number; oy: number }
const clampSide = (v: number) => Math.max(1, Math.min(10, Math.round(v)));

function Squares() {
  const t = TEXT[lang(useLocale())];
  const [a, setA] = useState(6);
  const [b, setB] = useState(8);
  const [deg, setDeg] = useState(90);
  const frozen = useRef<Fit | null>(null);
  const [, refit] = useState(0);

  const { A, B, C, c2 } = triangle(a, b, deg);
  const squares = [
    { key: 'a', sq: outerSquare(C, B, A), area: String(a * a) },
    { key: 'b', sq: outerSquare(A, C, B), area: String(b * b) },
    { key: 'c', sq: outerSquare(B, A, C), area: c2Text(c2, deg) },
  ];
  // The scale and offset that fit the triangle and its squares into W × H (held while a vertex is dragged).
  const all = squares.flatMap(s => s.sq.corners);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const fitNow: Fit = (() => {
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min((W - 2 * PAD) / (maxX - minX), (H - 2 * PAD) / (maxY - minY));
    return { s, ox: (W - s * (maxX + minX)) / 2, oy: (H + s * (maxY + minY)) / 2 };
  })();
  const fit = frozen.current ?? fitNow;
  const X = (x: number) => fit.ox + x * fit.s, Y = (y: number) => fit.oy - y * fit.s;
  const at = (p: Pt) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;

  const pointer = useGrip(W, (name, px, py) => {
    if (!frozen.current) frozen.current = fit;
    const g = frozen.current, x = (px - g.ox) / g.s, y = (g.oy - py) / g.s;
    if (name === 'A') setB(clampSide(x));
    else { const u = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)]; setA(clampSide(x * u[0] + y * u[1])); }
  }, () => { frozen.current = null; refit(n => n + 1); });
  const onKey = (name: 'A' | 'B') => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    if (name === 'A') setB(clampSide(b + d)); else setA(clampSide(a + d));
  };

  const sum = a * a + b * b, rel = compare(deg);
  const ct = cText(sum);
  const verdict = rel === 'equal' ? t.equal(ct.exact, ct.about) : rel === 'greater' ? t.greater : t.less;
  // Each side's name (a and b with their lengths, c without: its length is what the squares are for), under the area in
  // its square; left out when the square is too small to hold both lines.
  const NAMES: Record<string, string> = { a: `a = ${a}`, b: `b = ${b}`, c: 'c' };
  // The right-angle mark: 12px, or 0.4 of the shorter side when that is less (a = 1).
  const mark = Math.min(12, Math.min(a, b) * fit.s * 0.4);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(a, b, deg)}>
          {squares.map(({ key, sq, area }) => {
            const side = Math.hypot(sq.corners[1][0] - sq.corners[0][0], sq.corners[1][1] - sq.corners[0][1]) * fit.s;
            const cx = sq.corners.reduce((s, p) => s + X(p[0]), 0) / 4, cy = sq.corners.reduce((s, p) => s + Y(p[1]), 0) / 4;
            const out = side < 28, lx = out ? cx + sq.unit[0] * (side / 2 + 16) : cx, ly = out ? cy - sq.unit[1] * (side / 2 + 16) : cy;
            const isC = key === 'c', named = side >= 56;
            return <g key={key}>
              <polygon points={sq.corners.map(at).join(' ')} style={{ fill: isC ? 'var(--success)' : 'var(--accent)', fillOpacity: 0.14, stroke: isC ? 'var(--success)' : 'var(--accent)', strokeWidth: 1.5 }} />
              <text x={lx} y={named ? ly - 2 : ly + 5} textAnchor="middle" className={isC ? f.tOk : f.tAccent}>{area}</text>
              {named && <text x={lx} y={ly + 15} textAnchor="middle" className={f.tMuted}>{NAMES[key]}</text>}
            </g>;
          })}
          <polygon points={[A, B, C].map(at).join(' ')} className={f.sText} strokeWidth={2.5} />
          {deg === 90
            ? <path d={`M${X(C[0]) + mark} ${Y(C[1])}L${X(C[0]) + mark} ${Y(C[1]) - mark}L${X(C[0])} ${Y(C[1]) - mark}`} className={f.sText} strokeWidth={1.5} />
            : <text x={X(C[0]) + 14} y={Y(C[1]) - 8} className={f.tText} style={{ fontSize: 12 }}>{deg}°</text>}
          <text x={X(C[0]) - 8} y={Y(C[1]) + 16} textAnchor="end" className={f.tText}>C</text>
          {([['A', A], ['B', B]] as const).map(([name, p]) => <g key={name} data-grip={name} className={f.grip} tabIndex={0} role="slider"
            aria-label={name === 'A' ? t.gripA : t.gripB} aria-valuemin={1} aria-valuemax={10} aria-valuenow={name === 'A' ? b : a} aria-valuetext={name === 'A' ? `b = ${b}` : `a = ${a}`} onKeyDown={onKey(name)}>
            <circle cx={X(p[0])} cy={Y(p[1])} r={22} fill="transparent" />
            <circle cx={X(p[0])} cy={Y(p[1])} r={7} className={f.fText} />
          </g>)}
          <text x={X(A[0]) + 4} y={Y(A[1]) + 18} className={f.tText}>A</text>
          <text x={X(B[0]) - 10} y={Y(B[1]) - 4} textAnchor="end" className={f.tText}>B</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>a² + b² = {a * a} + {b * b} = <b>{sum}</b></span>
        <span className={f.line}>c² = <b>{deg === 90 ? c2Text(c2, deg) : c2.toFixed(2)}</b></span>
        <span className={f.status} data-tone={rel === 'equal' ? 'ok' : undefined} style={{ display: 'block' }}>{verdict}</span>
      </p>
      <DemoStepper label={t.a} valueText={String(a)} min={1} max={10} step={1} value={a} onChange={setA} />
      <DemoStepper label={t.b} valueText={String(b)} min={1} max={10} step={1} value={b} onChange={setB} />
      <details className={f.more}>
        <summary>{t.more}</summary>
        <DemoStepper label={t.c} valueText={`${deg}°`} min={60} max={120} step={1} value={deg} onChange={setDeg} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'squares': () => <Squares />,
};
