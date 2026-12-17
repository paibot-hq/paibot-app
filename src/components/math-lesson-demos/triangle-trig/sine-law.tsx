import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { C, SQ3, SQ6, rejected, sinA, solve } from './sine-law-math';

// triangle-trig/sine-law's demo. ssa (step 5, two sides and an angle not between them): a = BC = √6 and B = 45° fixed,
// and the circle of radius b about C meets the ray from B in 0, 1 or 2 points A. It starts at b = 2.8 (one triangle, with
// the second candidate 180° − A rejected); the lesson's b = 2 (A = 60° and 120°) is its quick check, so it has no preset
// and the stepper reaches it. Scrubbing the figure sideways changes b.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '辺 b を変えて、三角形がいくつできるかを見る', sep: '、', b: '辺 b = CA', about: (v: string) => `（約 ${v}）`,
    none: '三角形はできない（b < √3）', tangent: '円が半直線に接する：A = 90° の三角形が1つ', atB: '一方の交点が B に重なる：三角形は1つ',
    one: '三角形は1つ', two: '三角形は2つ', solid: '実線', dashed: '破線', colon: '：',
    reject: (o: string, sum: string) => `180° − A = ${o}° は B = 45° との和が ${sum}° で 180° をこえる`, twoA: 'A（2つ）',
    figure: (b: string) => `BC = √6、B = 45°、CA = ${b} の三角形 ABC`,
  },
  en: {
    title: 'Change the side b and see how many triangles there are', sep: ', ', b: 'Side b = CA', about: (v: string) => ` ≈ ${v}`,
    none: 'No triangle (b < √3)', tangent: 'The circle touches the ray: one triangle, with A = 90°', atB: 'One meeting point is B itself: one triangle',
    one: 'One triangle', two: 'Two triangles', solid: 'Solid', dashed: 'Dashed', colon: ': ',
    reject: (o: string, sum: string) => `180° − A = ${o}° is rejected: with B = 45° the sum is ${sum}°, more than 180°`, twoA: 'A (two)',
    figure: (b: string) => `Triangle ABC with BC = √6, B = 45°, CA = ${b}`,
  },
  zh: {
    title: '改变边 b，看能作出几个三角形', sep: '，', b: '边 b = CA', about: (v: string) => ` ≈ ${v}`,
    none: '不能构成三角形（b < √3）', tangent: '圆与射线相切: A = 90° 的三角形 1 个', atB: '一个交点与 B 重合: 三角形 1 个',
    one: '三角形 1 个', two: '三角形 2 个', solid: '实线', dashed: '虚线', colon: ': ',
    reject: (o: string, sum: string) => `180° − A = ${o}° 与 B = 45° 的和为 ${sum}°，超过 180°，舍去`, twoA: 'A（两个）',
    figure: (b: string) => `BC = √6、B = 45°、CA = ${b} 的三角形 ABC`,
  },
} as const;

// A sideways move of 6px or more (more sideways than up or down) scrubs; a tap changes nothing, and a vertical move is
// left to the page's scrolling.
function useScrub(W: number, scrub: (dx: number, start: boolean) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef(scrub);
  on.current = scrub;
  const drag = useRef<{ on: boolean; id: number; x: number; y: number } | null>(null);
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    ref,
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      if (!event.button) drag.current = { on: false, id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      if (!d.on) {
        const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
        if (dx < 6 || dx <= dy) { if (dy > 10) drag.current = null; return; }
        d.on = true;
        d.x = event.clientX;
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
        on.current(0, true);
        return;
      }
      const rect = ref.current!.getBoundingClientRect();
      on.current((event.clientX - d.x) * W / (rect.width || W), false);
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

const XL = -1, XR = 6.2, YB = -1, YT = 4.2, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const MIN = 1.2, MAX = 3.5;
type Exact = '√3' | '√6' | null;

function Ssa() {
  const t = TEXT[lang(useLocale())];
  const clip = `g6-ssa-${useId().replace(/:/g, '')}`;
  const [state, setState] = useState<{ b: number; exact: Exact }>({ b: 2.8, exact: null });
  const { b, exact } = state;
  const setB = (v: number) => setState({ b: Math.max(MIN, Math.min(MAX, Math.round(v * 100) / 100)), exact: null });
  const start = useRef(b);
  const pointer = useScrub(W, (dx, begin) => {
    if (begin) start.current = b;
    else setB(start.current + dx / 120);
  });

  const s = solve(b);
  const bText = exact ? `${exact}${t.about(fmt(b))}` : fmt(b);
  const tris = s.kind === 'none' ? [] : s.triangles;
  // With two triangles, the one with the acute A is drawn solid and the other dashed.
  const order = s.kind === 'two' ? [tris[1], tris[0]] : tris;
  const close = s.kind === 'two' && Math.hypot(X(tris[0].A[0]) - X(tris[1].A[0]), Y(tris[0].A[1]) - Y(tris[1].A[1])) < 24;
  const ray = 8;
  const message = { none: t.none, tangent: t.tangent, atB: t.atB, one: t.one, two: t.two }[s.kind];

  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(bText)}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sLine} />
          <line x1={X(0)} y1={Y(0)} x2={X(ray)} y2={Y(ray)} className={f.sMuted} strokeWidth={1.5} />
          <circle cx={X(C[0])} cy={Y(0)} r={b * U} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} clipPath={`url(#${clip})`} />
          {order.map((tri, i) => <g key={i}>
            {i === 0 && <polygon points={`${X(0)},${Y(0)} ${X(C[0])},${Y(0)} ${X(tri.A[0])},${Y(tri.A[1])}`} className={f.fSoft} />}
            <line x1={X(0)} y1={Y(0)} x2={X(tri.A[0])} y2={Y(tri.A[1])} className={f.sText} strokeWidth={2} />
            <line x1={X(C[0])} y1={Y(0)} x2={X(tri.A[0])} y2={Y(tri.A[1])} className={`${f.sAccent}${i ? ` ${f.dash}` : ''}`} strokeWidth={2.5} />
            <circle cx={X(tri.A[0])} cy={Y(tri.A[1])} r={5} className={f.fAccent} />
          </g>)}
          <line x1={X(0)} y1={Y(0)} x2={X(C[0])} y2={Y(0)} className={f.sText} strokeWidth={2.5} />
          <path d={`M${X(0) + 22},${Y(0)} A22,22 0 0 0 ${X(0) + 22 * Math.SQRT1_2},${Y(0) - 22 * Math.SQRT1_2}`} className={f.sMuted} strokeWidth={1.5} />
          <text x={X(0) + 30} y={Y(0) - 8} className={f.tMuted}>45°</text>
          <text x={X(0) - 6} y={Y(0) + 16} textAnchor="end" className={f.tText} fontWeight={700}>B</text>
          <text x={X(C[0]) + 6} y={Y(0) + 16} className={f.tText} fontWeight={700}>C</text>
          <text x={X(C[0] / 2)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>a = √6</text>
          {close
            ? <text x={X(tris[1].A[0]) - 12} y={Y(tris[1].A[1]) - 10} textAnchor="end" className={f.tAccent}>{t.twoA}</text>
            : order.map((tri, i) => {
              // On either side of the ray: the farther A below right, the nearer (or only) one above left, clear of the 45° mark.
              const below = s.kind === 'two' && i === 0;
              return <text key={i} x={X(tri.A[0]) + (below ? 12 : -12)} y={Y(tri.A[1]) + (below ? 16 : -8)} textAnchor={below ? 'start' : 'end'} className={f.tAccent}>A</text>;
            })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>sin A = a sin B / b = √3 / b = <b>{fmt(sinA(b), 3)}</b></span>
        <span className={f.big}>{message}</span>
        {order.map((tri, i) => <span key={i} className={f.line}>
          {s.kind === 'two' && `${i ? t.dashed : t.solid}${t.colon}`}A = <b>{fmt(tri.angleA, 1)}°</b>{t.sep}C = {fmt(tri.angleC, 1)}°
        </span>)}
        {s.kind === 'one' && (r => <span className={f.line}>{t.reject(fmt(r.other, 1), fmt(r.sum, 1))}</span>)(rejected(tris[0].angleA))}
      </p>
      <DemoStepper label={t.b} valueText={bText} min={MIN} max={MAX} step={0.01} value={b} onChange={setB} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={exact === '√3'} onClick={() => setState({ b: SQ3, exact: '√3' })}>b = √3</button>
        <button type="button" className={f.button} aria-pressed={exact === '√6'} onClick={() => setState({ b: SQ6, exact: '√6' })}>b = √6</button>
        <button type="button" className={f.button} aria-pressed={!exact && b === 3} onClick={() => setB(3)}>b = 3</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ssa': () => <Ssa />,
};
