import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { TANGENT_K, foot, slide } from './circle-math';

// coordinate-geometry/circle's demo. line-slide (step 6): the circle x² + y² = 25 and the line y = x + k slid by k; the
// perpendicular from the centre (d = |k|/√2), the two intersection points and the chord 2√(25 − d²). It starts at the
// lesson's example k = 1 (points (3, 4) and (−4, −3), chord 7√2). The slider's 0.1 steps never hit the tangent k = ±5√2
// exactly, so "tangent" is shown only from its button. Scrubbing the figure sideways changes k.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '直線を平行に動かして、弦の長さと位置関係を見る', example: '冒頭の例（k = 1）', tangent: '接するところへ',
    figure: (line: string) => `円 x² + y² = 25 と直線 ${line} の図`,
    two: '2点で交わる', touch: '接する（d = r）', none: '共有点はない',
    sep: '、', colon: '：', chord: (d2: string, v: string) => `弦の長さ 2√(25 − d²) = 2√(${d2}) = ${v}`, gap: (v: string) => `d − r = ${v}`, point: '交点', tangentPoint: '接点',
  },
  en: {
    title: 'Slide the line and watch the chord and how they meet', example: 'The opening example (k = 1)', tangent: 'Make it tangent',
    figure: (line: string) => `The circle x² + y² = 25 and the line ${line}`,
    two: 'Meets at two points', touch: 'Tangent (d = r)', none: 'No common point',
    sep: ', ', colon: ': ', chord: (d2: string, v: string) => `Chord length 2√(25 − d²) = 2√(${d2}) = ${v}`, gap: (v: string) => `d − r = ${v}`, point: 'Intersection points', tangentPoint: 'Point of tangency',
  },
  zh: {
    title: '平移直线，看弦长和位置关系', example: '开头的例子（k = 1）', tangent: '移到相切处',
    figure: (line: string) => `圆 x² + y² = 25 与直线 ${line}`,
    two: '交于两点', touch: '相切（d = r）', none: '没有公共点',
    sep: '，', colon: ': ', chord: (d2: string, v: string) => `弦长 2√(25 − d²) = 2√(${d2}) = ${v}`, gap: (v: string) => `d − r = ${v}`, point: '交点', tangentPoint: '切点',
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

const W = 340, H = 340, LO = -9, HI = 9, U = W / (HI - LO);
const X = (x: number) => (x - LO) * U, Y = (y: number) => H - (y - LO) * U;
// k as the slider shows it ("3", "−2.5"), and the line written out: "y = x − 3", "y = x + 5√2", "y = x".
const kText = (k: number) => (Number.isInteger(k) ? String(k) : fmt(k, 1)).replace('-', '−');
const lineText = (k: number, abs: string) => (Math.abs(k) < 1e-9 ? 'y = x' : `y = x ${k < 0 ? '−' : '+'} ${abs}`);

function Grid() {
  const ticks = Array.from({ length: HI - LO + 1 }, (_, i) => LO + i);
  return <g>
    {ticks.map(v => <g key={v}>
      <line x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.6} />
      <line x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.6} />
    </g>)}
    <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} strokeWidth={1} />
    <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} strokeWidth={1} />
    {/* ±5 sit just outside the circle of radius 5, not on it. */}
    {[-5, 5].map(v => <g key={v}>
      <text x={X(v) + (v > 0 ? 4 : -4)} y={Y(0) + 13} textAnchor={v > 0 ? 'start' : 'end'} className={f.tMuted}>{String(v).replace("-", "−")}</text>
      <text x={X(0) - 4} y={Y(v) + (v > 0 ? -5 : 14)} textAnchor="end" className={f.tMuted}>{String(v).replace("-", "−")}</text>
    </g>)}
    <text x={W - 4} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
    <text x={X(0) + 5} y={11} className={f.tMuted}>y</text>
  </g>;
}

function LineSlide() {
  const t = TEXT[lang(useLocale())];
  const [k, setK] = useState(1);
  const base = useRef(k);
  const set = (x: number) => setK(Math.max(-10, Math.min(10, Math.round(x * 10) / 10)));
  const pointer = useScrub(W, (dx, start) => {
    if (start) base.current = k;
    else set(base.current + dx / 30);
  });

  const s = slide(k), [hx, hy] = foot(k), ok = s.kind !== 'none';
  const relation = s.kind === 'two' ? t.two : s.kind === 'tangent' ? t.touch : t.none;
  const pts = s.points.map(([x, y]) => [X(x), Y(y)] as const);
  const close = pts.length === 2 && Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) < 30;
  const tangentK = Math.abs(Math.abs(k) - TANGENT_K) < 1e-9;
  const shown = tangentK ? `${k < 0 ? '−' : ''}5√2` : kText(k), line = lineText(k, tangentK ? '5√2' : kText(Math.abs(k)));

  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(line)}>
          <Grid />
          <circle cx={X(0)} cy={Y(0)} r={5 * U} className={f.sText} strokeWidth={2} />
          <line x1={X(LO)} y1={Y(LO + k)} x2={X(HI)} y2={Y(HI + k)} className={ok ? f.sAccent : `${f.sMuted}`} strokeWidth={2} />
          {Math.abs(k) > 1e-9 && <line x1={X(0)} y1={Y(0)} x2={X(hx)} y2={Y(hy)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          {s.kind === 'two' && <line x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} className={f.sOk} strokeWidth={5} strokeLinecap="round" />}
          {pts.map(([x, y], i) => <g key={i}>
            <circle cx={x} cy={y} r={5} className={s.kind === 'tangent' ? f.fAccent : f.fOk} />
            {/* The point of tangency's label goes outside the circle, off the line (upper left when k > 0, lower right when k < 0). */}
            <text x={s.kind === 'tangent' ? x + (k > 0 ? -10 : 10) : x > W - 110 ? x - 8 : x + 8} y={s.kind === 'tangent' ? y + (k > 0 ? -10 : 20) : y - 6 + (close && i === 1 ? 16 : 0)}
              textAnchor={s.kind === 'tangent' ? (k > 0 ? 'end' : 'start') : x > W - 110 ? 'end' : 'start'} className={f.tText} style={{ fontSize: 12 }}>({fmt(s.points[i][0])}, {fmt(s.points[i][1])})</text>
          </g>)}
          <circle cx={X(0)} cy={Y(0)} r={3} className={f.fText} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{relation}</span>
        <span className={f.line}>d = |k|/√2 = {fmt(s.d)}{t.sep}r = 5</span>
        {s.kind === 'two' && <span className={f.line}>{t.chord(fmt(25 - s.d * s.d), fmt(s.chord!))}</span>}
        {s.kind === 'two' && <span className={f.line}>{t.point}{t.colon}({fmt(s.points[0][0])}, {fmt(s.points[0][1])}){t.sep}({fmt(s.points[1][0])}, {fmt(s.points[1][1])})</span>}
        {s.kind === 'tangent' && <span className={f.line}>{t.tangentPoint}{t.colon}({fmt(s.points[0][0])}, {fmt(s.points[0][1])})</span>}
        {s.kind === 'none' && <span className={f.line}>{t.gap(fmt(s.d - 5))}</span>}
      </p>
      <DemoStepper label="k" valueText={shown} min={-10} max={10} step={0.1} value={Math.round(k * 10) / 10} onChange={set} />
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} aria-pressed={k === 1} onClick={() => setK(1)}>{t.example}</button>
        <button type="button" className={f.button} aria-pressed={s.kind === 'tangent'} onClick={() => setK(k >= 0 ? TANGENT_K : -TANGENT_K)}>{t.tangent}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'line-slide': () => <LineSlide />,
};
