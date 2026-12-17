import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { ANGLE, BISECTOR, PERPENDICULAR, SEGMENT, bisectorPoints, heading, type Pt } from './construction-math';

// geometric-reasoning/construction's demos. radius (step 2): AB = 6 and circles of the same radius r about A and B; for
// r > 3 they meet at P and Q and the line PQ is the perpendicular bisector, for r = 3 they touch at M, below that they miss.
// Scrubbing the figure sideways changes r. steps (step 3): the three constructions (perpendicular bisector, angle bisector,
// perpendicular from a point), drawn one step at a time with "Back" and "Next".

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    radius: '半径 r を変えて、2つの円の交点を見る', r: '半径 r', sep: '、',
    radiusFigure: (r: string) => `線分 AB と、A、B を中心とする半径 ${r} の2つの円`,
    two: '2点で交わる：直線 PQ が垂直二等分線', one: '1点で接する：直線が1本に決まらない', none: '交わらない（r が AB の半分より小さい）',
    count: (n: number) => `交点の数：${n}`, half: (r: string) => `AB = 6、AB の半分 = 3、r = ${r}`,
    steps: '作図の手順を1つずつ見る', tabGroup: '作図', tabs: ['垂直二等分線', '角の二等分線', '垂線'], back: 'もどる', next: '次へ', step: (k: number) => `手順 ${k} / 3`,
    texts: [
      ['線分 AB', 'A を中心に半径 2.5 の円をかく', 'B を中心に同じ半径の円をかき、交点 P、Q をとる', '直線 PQ を引く'],
      ['∠XOY', 'O を中心に円をかき、辺との交点 A、B をとる', 'A、B を中心に同じ半径の円をかき、角の内部の交点 P をとる', '半直線 OP を引く'],
      ['直線 ℓ と、ℓ 上にない点 P', 'P を中心に円をかき、ℓ との交点 A、B をとる', 'A、B を中心に同じ半径の円をかき、ℓ について P と反対側の交点 Q をとる', '直線 PQ を引く'],
    ],
  },
  en: {
    radius: 'Change the radius r and watch where the two circles meet', r: 'Radius r', sep: ', ',
    radiusFigure: (r: string) => `Segment AB and two circles of radius ${r} centered at A and B`,
    two: 'They meet at two points: line PQ is the perpendicular bisector', one: 'They touch at one point: no single line is fixed', none: 'They do not meet (r is less than half of AB)',
    count: (n: number) => `Intersection points: ${n}`, half: (r: string) => `AB = 6, half of AB = 3, r = ${r}`,
    steps: 'Follow a construction one step at a time', tabGroup: 'Construction', tabs: ['Perpendicular bisector', 'Angle bisector', 'Perpendicular'], back: 'Back', next: 'Next', step: (k: number) => `Step ${k} / 3`,
    texts: [
      ['Segment AB', 'Draw a circle of radius 2.5 centered at A', 'Draw a circle with the same radius centered at B, and label its intersections P and Q', 'Draw line PQ'],
      ['∠XOY', 'Draw a circle centered at O, and label as A and B its intersections with the sides', 'Draw circles with the same radius centered at A and B, and label as P their intersection inside the angle', 'Draw ray OP'],
      ['Line ℓ and a point P not on ℓ', 'Draw a circle centered at P, and label as A and B its intersections with ℓ', 'Draw circles with the same radius centered at A and B, and label as Q their intersection on the other side of ℓ from P', 'Draw line PQ'],
    ],
  },
  zh: {
    radius: '改变半径 r，看两个圆的交点', r: '半径 r', sep: '，',
    radiusFigure: (r: string) => `线段 AB，以及分别以 A、B 为圆心、半径为 ${r} 的两个圆`,
    two: '交于两点: 直线 PQ 是垂直平分线', one: '相切于一点: 不能确定唯一的一条直线', none: '不相交（r 小于 AB 的一半）',
    count: (n: number) => `交点个数: ${n}`, half: (r: string) => `AB = 6，AB 的一半 = 3，r = ${r}`,
    steps: '一步一步地看作图的步骤', tabGroup: '作图', tabs: ['垂直平分线', '角平分线', '垂线'], back: '上一步', next: '下一步', step: (k: number) => `步骤 ${k} / 3`,
    texts: [
      ['线段 AB', '以 A 为圆心画半径为 2.5 的圆', '以 B 为圆心画半径相同的圆，交点记为 P、Q', '画直线 PQ'],
      ['∠XOY', '以 O 为圆心画圆，与两边的交点记为 A、B', '分别以 A、B 为圆心画半径相同的圆，角的内部的交点记为 P', '画射线 OP'],
      ['直线 ℓ 和不在 ℓ 上的点 P', '以 P 为圆心画圆，与 ℓ 的交点记为 A、B', '分别以 A、B 为圆心画半径相同的圆，取关于 ℓ 与 P 在异侧的交点 Q', '画直线 PQ'],
    ],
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

// A view of the plane: x from xl to xr fills W pixels, y from yb to yt at the same scale.
function view(xl: number, xr: number, yb: number, yt: number, W = 340) {
  const U = W / (xr - xl), H = Math.round((yt - yb) * U);
  const X = (x: number) => (x - xl) * U, Y = (y: number) => H - (y - yb) * U;
  return { W, H, U, X, Y, at: (p: Pt) => [X(p[0]), Y(p[1])] as const };
}
type View = ReturnType<typeof view>;
const rad = (deg: number) => deg * Math.PI / 180;

// Drawing pieces in plane coordinates.
function Dot({ v, p, name, dx = 0, dy = -14, anchor = 'middle', tone = 'text' }: { v: View; p: Pt; name?: string; dx?: number; dy?: number; anchor?: 'start' | 'middle' | 'end'; tone?: 'text' | 'accent' }) {
  const [x, y] = v.at(p);
  return <g>
    <circle cx={x} cy={y} r={4} className={tone === 'accent' ? f.fAccent : f.fText} />
    {name && <text x={x + dx} y={y + dy + 4} textAnchor={anchor} className={tone === 'accent' ? f.tAccent : f.tText}>{name}</text>}
  </g>;
}
function Seg({ v, p, q, cls, width = 1.5 }: { v: View; p: Pt; q: Pt; cls: string; width?: number }) {
  const [x1, y1] = v.at(p), [x2, y2] = v.at(q);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} className={cls} strokeWidth={width} />;
}
// The arc of the circle (c, r) from a0 to a1 degrees (counterclockwise).
function Arc({ v, c, r, a0, a1, cls }: { v: View; c: Pt; r: number; a0: number; a1: number; cls: string }) {
  const [x0, y0] = v.at([c[0] + r * Math.cos(rad(a0)), c[1] + r * Math.sin(rad(a0))]), [x1, y1] = v.at([c[0] + r * Math.cos(rad(a1)), c[1] + r * Math.sin(rad(a1))]);
  return <path d={`M${x0.toFixed(1)} ${y0.toFixed(1)}A${(r * v.U).toFixed(1)} ${(r * v.U).toFixed(1)} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`} className={cls} strokeWidth={1.5} />;
}
// n short strokes across the middle of pq (equal lengths).
function Ticks({ v, p, q, n }: { v: View; p: Pt; q: Pt; n: number }) {
  const [x1, y1] = v.at(p), [x2, y2] = v.at(q), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  return <g>{Array.from({ length: n }, (_, i) => { const o = (i - (n - 1) / 2) * 4; return <line key={i} x1={mx + ux * o - uy * 6} y1={my + uy * o + ux * 6}
    x2={mx + ux * o + uy * 6} y2={my + uy * o - ux * 6} className={f.sText} strokeWidth={1.5} />; })}</g>;
}
// The right-angle mark at p between the directions d1 and d2 (degrees).
function RightAngle({ v, p, d1, d2 }: { v: View; p: Pt; d1: number; d2: number }) {
  const [x, y] = v.at(p), s = 10, a = [Math.cos(rad(d1)) * s, -Math.sin(rad(d1)) * s], b = [Math.cos(rad(d2)) * s, -Math.sin(rad(d2)) * s];
  return <path d={`M${x + a[0]} ${y + a[1]}L${x + a[0] + b[0]} ${y + a[1] + b[1]}L${x + b[0]} ${y + b[1]}`} className={f.sText} strokeWidth={1.5} />;
}
// An angle mark of radius px pixels at p from a0 to a1 degrees.
function AngleMark({ v, p, a0, a1, px, double }: { v: View; p: Pt; a0: number; a1: number; px: number; double?: boolean }) {
  const [x, y] = v.at(p);
  const arc = (r: number) => `M${x + r * Math.cos(rad(a0))} ${y - r * Math.sin(rad(a0))}A${r} ${r} 0 0 0 ${x + r * Math.cos(rad(a1))} ${y - r * Math.sin(rad(a1))}`;
  return <g>
    <path d={arc(px)} className={f.sAccent} strokeWidth={1.8} />
    {double && <path d={arc(px + 4)} className={f.sAccent} strokeWidth={1.8} />}
  </g>;
}

// y to ±6.6, so that at r = 6 (P, Q at y ≈ ±5.2) the labels P, Q and PA = PB = 6 stay inside the figure.
const RV = view(-9, 9, -6.6, 6.6);

function Radius() {
  const t = TEXT[lang(useLocale())];
  const [r, setR] = useState(4);
  const base = useRef(r);
  const setRadius = (x: number) => setR(Math.max(2, Math.min(6, Math.round(x * 2) / 2)));
  const pointer = useScrub(RV.W, (dx, start) => {
    if (start) base.current = r;
    else setRadius(base.current + dx / 30);
  });
  const [A, B] = SEGMENT, M: Pt = [0, 0], hits = bisectorPoints(r), v = RV;
  const n = hits.length, rText = Number.isInteger(r) ? String(r) : r.toFixed(1);
  return (
    <DemoCard title={t.radius}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={v.W} height={v.H} viewBox={`0 0 ${v.W} ${v.H}`} role="img" aria-label={t.radiusFigure(rText)}>
          <circle cx={v.X(A[0])} cy={v.Y(0)} r={r * v.U} className={f.sMuted} strokeWidth={1.2} />
          <circle cx={v.X(B[0])} cy={v.Y(0)} r={r * v.U} className={f.sMuted} strokeWidth={1.2} />
          <Seg v={v} p={A} q={B} cls={f.sText} width={2.5} />
          {n === 2 && <>
            <line x1={v.X(0)} y1={0} x2={v.X(0)} y2={v.H} className={f.sOk} strokeWidth={3} />
            <Seg v={v} p={hits[0]} q={A} cls={`${f.sAccent} ${f.dash}`} />
            <Seg v={v} p={hits[0]} q={B} cls={`${f.sAccent} ${f.dash}`} />
            <RightAngle v={v} p={M} d1={0} d2={90} />
            <Ticks v={v} p={A} q={M} n={1} />
            <Ticks v={v} p={M} q={B} n={1} />
            <Dot v={v} p={hits[0]} name="P" dx={-12} dy={-12} anchor="end" />
            <Dot v={v} p={hits[1]} name="Q" dx={-12} dy={16} anchor="end" />
            <text x={v.X(0) + 10} y={v.Y(hits[0][1]) - 8} className={f.tAccent} style={{ stroke: 'var(--bg)', strokeWidth: 4, paintOrder: 'stroke' }}>PA = PB = {rText}</text>
          </>}
          {n === 1 && <Dot v={v} p={M} name="M" dy={-14} tone="accent" />}
          <Dot v={v} p={A} name="A" dy={18} />
          <Dot v={v} p={B} name="B" dy={18} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.status} data-tone={n === 2 ? 'ok' : n === 0 ? 'warn' : undefined} style={{ display: 'block' }}>{n === 2 ? t.two : n === 1 ? t.one : t.none}</span>
        <span className={f.line}>{t.half(rText)}{t.sep}{t.count(n)}</span>
      </p>
      <DemoStepper label={t.r} valueText={rText} min={2} max={6} step={0.5} value={r} onChange={setRadius} />
      <div className={f.row}>
        {[2.5, 3, 5].map(x => <button key={x} type="button" className={f.button} aria-pressed={r === x} onClick={() => setR(x)}>r = {x}</button>)}
      </div>
    </DemoCard>
  );
}

const SV = view(-4.5, 4.5, -3.5, 3.5);

// The drawing of each construction up to step k.
function drawing(tab: number, k: number): ReactNode {
  const v = SV;
  if (tab === 0) {
    const { A, B, radius, P, Q, M } = BISECTOR;
    return <>
      {k >= 1 && <circle cx={v.X(A[0])} cy={v.Y(A[1])} r={radius * v.U} className={f.sMuted} strokeWidth={1.2} />}
      {k >= 2 && <>
        <circle cx={v.X(B[0])} cy={v.Y(B[1])} r={radius * v.U} className={f.sMuted} strokeWidth={1.2} />
        {[[P, A], [P, B], [Q, A], [Q, B]].map(([p, q], i) => <g key={i}><Seg v={v} p={p} q={q} cls={`${f.sAccent} ${f.dash}`} width={1} /><Ticks v={v} p={p} q={q} n={2} /></g>)}
      </>}
      {k >= 3 && <>
        <line x1={v.X(0)} y1={0} x2={v.X(0)} y2={v.H} className={f.sOk} strokeWidth={3} />
        <RightAngle v={v} p={M} d1={0} d2={90} />
        <Ticks v={v} p={A} q={M} n={1} />
        <Ticks v={v} p={M} q={B} n={1} />
        <Dot v={v} p={M} name="M" dx={12} dy={16} anchor="start" />
      </>}
      <Seg v={v} p={A} q={B} cls={f.sText} width={2.5} />
      <Dot v={v} p={A} name="A" dx={-10} dy={16} anchor="end" />
      <Dot v={v} p={B} name="B" dx={10} dy={16} anchor="start" />
      {k >= 2 && <><Dot v={v} p={P} name="P" dx={12} dy={-10} anchor="start" /><Dot v={v} p={Q} name="Q" dx={12} dy={18} anchor="start" /></>}
    </>;
  }
  if (tab === 1) {
    const { O, A, B, P, radius, arc } = ANGLE;
    const yEnd: Pt = [O[0] + (3.5 - O[1]) / Math.tan(rad(60)), 3.5];
    const pEnd: Pt = [4.5, O[1] + (4.5 - O[0]) * Math.tan(rad(30))];
    const hA = heading(A, P), hB = heading(B, P);
    return <>
      <Seg v={v} p={O} q={[4.5, O[1]]} cls={f.sText} width={2} />
      <Seg v={v} p={O} q={yEnd} cls={f.sText} width={2} />
      {k >= 1 && <>
        <Arc v={v} c={O} r={radius} a0={-10} a1={70} cls={f.sMuted} />
        <Ticks v={v} p={O} q={A} n={1} />
        <Ticks v={v} p={O} q={B} n={1} />
      </>}
      {k >= 2 && <>
        <Arc v={v} c={A} r={arc} a0={hA - 25} a1={hA + 25} cls={f.sMuted} />
        <Arc v={v} c={B} r={arc} a0={hB - 25} a1={hB + 25} cls={f.sMuted} />
        <Seg v={v} p={A} q={P} cls={`${f.sAccent} ${f.dash}`} width={1} />
        <Seg v={v} p={B} q={P} cls={`${f.sAccent} ${f.dash}`} width={1} />
        <Ticks v={v} p={A} q={P} n={2} />
        <Ticks v={v} p={B} q={P} n={2} />
      </>}
      {k >= 3 && <>
        <Seg v={v} p={O} q={pEnd} cls={f.sOk} width={3} />
        <AngleMark v={v} p={O} a0={0} a1={30} px={30} />
        <AngleMark v={v} p={O} a0={30} a1={60} px={36} />
        <text x={v.X(O[0]) + 44} y={v.Y(O[1]) - 4} className={f.tAccent} style={{ fontSize: 12 }}>30°</text>
        <text x={v.X(O[0]) + 26} y={v.Y(O[1]) - 40} className={f.tAccent} style={{ fontSize: 12 }}>30°</text>
      </>}
      <Dot v={v} p={O} name="O" dx={-10} dy={14} anchor="end" />
      <text x={v.W - 6} y={v.Y(O[1]) + 18} textAnchor="end" className={f.tMuted}>X</text>
      <text x={v.X(yEnd[0]) + 10} y={14} className={f.tMuted}>Y</text>
      {k >= 1 && <><Dot v={v} p={A} name="A" dx={0} dy={18} /><Dot v={v} p={B} name="B" dx={-12} dy={-4} anchor="end" /></>}
      {k >= 2 && <Dot v={v} p={P} name="P" dx={4} dy={-16} anchor="start" />}
    </>;
  }
  const { line, P, A, B, radius, arc, Q, H } = PERPENDICULAR;
  return <>
    <line x1={0} y1={v.Y(line)} x2={v.W} y2={v.Y(line)} className={f.sText} strokeWidth={2} />
    <text x={8} y={v.Y(line) - 8} className={f.tMuted}>ℓ</text>
    {k >= 1 && <>
      <Arc v={v} c={P} r={radius} a0={220} a1={320} cls={f.sMuted} />
      <Seg v={v} p={P} q={A} cls={`${f.sAccent} ${f.dash}`} width={1} />
      <Seg v={v} p={P} q={B} cls={`${f.sAccent} ${f.dash}`} width={1} />
      <Ticks v={v} p={P} q={A} n={1} />
      <Ticks v={v} p={P} q={B} n={1} />
    </>}
    {k >= 2 && <>
      <Arc v={v} c={A} r={arc} a0={heading(A, Q) - 25} a1={heading(A, Q) + 25} cls={f.sMuted} />
      <Arc v={v} c={B} r={arc} a0={heading(B, Q) - 25} a1={heading(B, Q) + 25} cls={f.sMuted} />
      <Seg v={v} p={A} q={Q} cls={`${f.sAccent} ${f.dash}`} width={1} />
      <Seg v={v} p={B} q={Q} cls={`${f.sAccent} ${f.dash}`} width={1} />
      <Ticks v={v} p={A} q={Q} n={2} />
      <Ticks v={v} p={B} q={Q} n={2} />
    </>}
    {k >= 3 && <>
      <line x1={v.X(0)} y1={0} x2={v.X(0)} y2={v.H} className={f.sOk} strokeWidth={3} />
      <RightAngle v={v} p={H} d1={0} d2={90} />
      <Dot v={v} p={H} name="H" dx={14} dy={16} anchor="start" />
    </>}
    <Dot v={v} p={P} name="P" dx={12} dy={-8} anchor="start" />
    {k >= 1 && <><Dot v={v} p={A} name="A" dx={-6} dy={-12} anchor="end" /><Dot v={v} p={B} name="B" dx={6} dy={-12} anchor="start" /></>}
    {k >= 2 && <Dot v={v} p={Q} name="Q" dx={12} dy={8} anchor="start" />}
  </>;
}

function Steps() {
  const t = TEXT[lang(useLocale())];
  const [tab, setTab] = useState(1);
  const [k, setK] = useState(0);
  return (
    <DemoCard title={t.steps}>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.tabGroup}>
        {t.tabs.map((label, i) => <button key={label} type="button" className={f.button} aria-pressed={tab === i} onClick={() => { setTab(i); setK(0); }}>{label}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width={SV.W} height={SV.H} viewBox={`0 0 ${SV.W} ${SV.H}`} role="img" aria-label={`${t.tabs[tab]}${t.sep}${t.step(k)}`}>
          {drawing(tab, k)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite"><b>{t.step(k)}</b>　{t.texts[tab][k]}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={k === 0} onClick={() => setK(k - 1)}>{t.back}</button>
        <button type="button" className={f.button} disabled={k === 3} onClick={() => setK(k + 1)}>{t.next}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'radius': () => <Radius />,
  'steps': () => <Steps />,
};
