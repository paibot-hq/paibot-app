import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { BASE, KMAX, VIEW, scaled, short } from './similarity-math';

// similarity/similarity's demo. scale (step 5): the triangle ABC (grey) and its enlargement AB′C′ by k about A, shaded on
// the grid so that its area can be counted in squares; the sides grow k times, the area k² times. k runs to 3, the lesson's
// example (×3 → area ×9). Scrubbing the figure sideways changes k.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '倍率 k を変えて、辺の長さと面積の倍率をくらべる', k: '倍率 k', sep: '、',
    figure: (k: string) => `三角形 ABC と、A を中心に ${k} 倍した三角形 AB′C′`,
    ratio: (k: string) => `相似比 1 : ${k}`, congruent: '合同（相似比 1 : 1）',
    sides: (b: string, h: string) => `AB′ = 4 × k = ${b}、高さ 3 × k = ${h}`,
    area: (k: string, s: string) => `面積 6 × ${k}² = ${s}（方眼 ${s} ます分）`, areaRatio: (r: string) => `面積の比 1 : ${r}`,
  },
  en: {
    title: 'Change the scale factor k and compare how the sides and the area grow', k: 'Scale factor k', sep: ', ',
    figure: (k: string) => `Triangle ABC and triangle AB′C′, enlarged ${k} times about A`,
    ratio: (k: string) => `Similarity ratio 1 : ${k}`, congruent: 'Congruent (similarity ratio 1 : 1)',
    sides: (b: string, h: string) => `AB′ = 4 × k = ${b}, height 3 × k = ${h}`,
    area: (k: string, s: string) => `Area 6 × ${k}² = ${s} (${s} grid squares)`, areaRatio: (r: string) => `Ratio of areas 1 : ${r}`,
  },
  zh: {
    title: '改变倍数 k，比较边长和面积的倍数', k: '倍数 k', sep: '，',
    figure: (k: string) => `三角形 ABC，以及以 A 为中心放大 ${k} 倍的三角形 AB′C′`,
    ratio: (k: string) => `相似比 1 : ${k}`, congruent: '全等（相似比 1 : 1）',
    sides: (b: string, h: string) => `AB′ = 4 × k = ${b}，高 3 × k = ${h}`,
    area: (k: string, s: string) => `面积 6 × ${k}² = ${s}（方格 ${s} 格）`, areaRatio: (r: string) => `面积比 1 : ${r}`,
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

const { XL, XR, YB, YT } = VIEW, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const pts = (...ps: [number, number][]) => ps.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');


function Scale() {
  const t = TEXT[lang(useLocale())];
  const [k, setK] = useState(1.5);
  const base = useRef(k);
  const setScale = (x: number) => setK(Math.max(0.5, Math.min(KMAX, Math.round(x * 10) / 10)));
  const pointer = useScrub(W, (dx, start) => {
    if (start) base.current = k;
    else setScale(base.current + dx / 60);
  });

  const s = scaled(k), one = Math.abs(k - 1) < 1e-9, kText = short(k);
  // Labels: when k < 1 the primed labels go to the left (anchor end) and B, C to the right, and the other way round when
  // k > 1, so that they never meet even when k is 0.9 or 1.1. Below the base there is no room, so all sit above it.
  const small = k < 1;
  // Near the right edge B′'s label goes to the left of its point, and near the top C′'s goes to the right of its point
  // (outside the triangle, whose side C′B′ falls to the right).
  const bEdge = X(s.B[0]) > W - 24, cTop = Y(s.C[1]) < 22;
  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(kText)}>
          <polygon points={pts([0, 0], s.B, s.C)} className={f.fSoft} style={{ fillOpacity: 0.22 }} />
          {Array.from({ length: 13 }, (_, i) => i).map(v => <line key={`x${v}`} x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.8} />)}
          {Array.from({ length: 10 }, (_, i) => i).map(v => <line key={`y${v}`} x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.8} />)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} />
          <polygon points={pts([0, 0], BASE.B, BASE.C)} className={f.sMuted} strokeWidth={2} />
          <polygon points={pts([0, 0], s.B, s.C)} className={f.sAccent} strokeWidth={2.5} />
          <circle cx={X(0)} cy={Y(0)} r={4} className={f.fText} />
          <text x={X(0) + 6} y={Y(0) - 6} className={f.tText}>A</text>
          <text x={X(BASE.B[0]) + (small ? 6 : -6)} y={Y(0) - 8} textAnchor={small ? 'start' : 'end'} className={f.tMuted}>B</text>
          <text x={X(BASE.C[0]) + (small || one ? 8 : -8)} y={Y(BASE.C[1]) - 6} textAnchor={small || one ? 'start' : 'end'} className={f.tMuted}>C</text>
          {!one && <>
            <text x={X(s.B[0]) + (small || bEdge ? -6 : 6)} y={Y(0) - 8} textAnchor={small || bEdge ? 'end' : 'start'} className={f.tAccent}>B′</text>
            <text x={X(s.C[0]) + (small ? -8 : cTop ? 10 : 8)} y={Y(s.C[1]) + (cTop ? 5 : -6)} textAnchor={small ? 'end' : 'start'} className={f.tAccent}>C′</text>
          </>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{one ? t.congruent : t.ratio(kText)}{t.sep}{t.areaRatio(short(s.areaRatio))}</span>
        <span className={f.line}>{t.sides(short(s.base), short(s.height))}</span>
        <span className={f.line}>{t.area(kText, short(s.area))}</span>
      </p>
      <DemoStepper label={t.k} valueText={kText} min={0.5} max={KMAX} step={0.1} value={k} onChange={setScale} />
      <div className={f.row}>
        {[0.5, 1, 2, 3].map(v => <button key={v} type="button" className={f.button} aria-pressed={Math.abs(k - v) < 1e-9} onClick={() => setK(v)}>× {v}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'scale': () => <Scale />,
};
