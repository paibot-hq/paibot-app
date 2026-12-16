import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { VERTICES, argMax, cut, maxValue, values } from './region-math';

// coordinate-geometry/region's demo. objective (step 6): the region x ≥ 0, y ≥ 0, x + y ≤ 5, x + 3y ≤ 9 and the line
// ax + by = k slid by k: where it meets the region (thick), the values at the four vertices, and the largest k that still
// meets it. It starts at the lesson's 2x + 3y with k = 6 (maximum 12 at (3, 2)). Scrubbing the figure sideways changes k.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '直線 ax + by = k を平行に動かして、最大・最小を探す', toMax: '最大のところへ', table: (e: string) => `頂点での ${e} の値`, sep: '、',
    figure: (eq: string) => `領域と直線 ${eq} の図`,
    min: '最小値 0（原点）', max: (v: number, p: string) => `最大値 ${v}（${p}）`, edge: (v: number) => `この辺の上の点すべてで最大（最大値 ${v}）`,
    none: '領域と共有点がない', meets: '領域と共有点がある', at: '共有点',
  },
  en: {
    title: 'Slide the line ax + by = k to find the maximum and minimum', toMax: 'Go to the maximum', table: (e: string) => `Values of ${e} at the vertices`, sep: ', ',
    figure: (eq: string) => `The region and the line ${eq}`,
    min: 'Minimum 0 (the origin)', max: (v: number, p: string) => `Maximum ${v} (at ${p})`, edge: (v: number) => `Maximum at every point of this side (maximum ${v})`,
    none: 'No common point with the region', meets: 'Has common points with the region', at: 'Common point',
  },
  zh: {
    title: '平移直线 ax + by = k，找最大值和最小值', toMax: '移到最大处', table: (e: string) => `各顶点处 ${e} 的值`, sep: '，',
    figure: (eq: string) => `区域与直线 ${eq}`,
    min: '最小值 0（原点）', max: (v: number, p: string) => `最大值 ${v}（${p}）`, edge: (v: number) => `这条边上的所有点都取最大（最大值 ${v}）`,
    none: '与区域没有公共点', meets: '与区域有公共点', at: '公共点',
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

const XL = -1, XR = 7, YB = -1, YT = 5, W = 340, U = W / (XR - XL), H = Math.round((YT - YB) * U);
const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
const ptText = ([x, y]: readonly [number, number]) => `(${fmt(x, Number.isInteger(x) ? 0 : 2)}, ${fmt(y, Number.isInteger(y) ? 0 : 2)})`;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
// The vertex labels, outside the quadrilateral.
const LABEL_AT: Record<string, [number, number, 'start' | 'middle' | 'end']> = { '0,0': [-8, 16, 'end'], '5,0': [6, 16, 'start'], '3,2': [10, -6, 'start'], '0,3': [-8, -6, 'end'] };

function Objective() {
  const t = TEXT[lang(useLocale())];
  const [a, setA] = useState(2);
  const [b, setB] = useState(3);
  const [k, setK] = useState(6);
  const clip = `g6-reg-${useId().replace(/:/g, '')}`;
  const top = maxValue(a, b), kMax = top + 2;
  const setLevel = (x: number) => setK(Math.max(0, Math.min(kMax, Math.round(x * 10) / 10)));
  const base = useRef(k);
  const pointer = useScrub(W, (dx, start) => {
    if (start) base.current = k;
    else setLevel(base.current + dx / 40);
  });
  const setCoef = (na: number, nb: number) => { setA(na); setB(nb); setK(Math.min(k, maxValue(na, nb) + 2)); };

  const where = cut(a, b, k), vals = values(a, b), best = argMax(a, b);
  const atMax = near(k, top), atMin = near(k, 0), reached = k >= top - 1e-6;
  const eq = `${a === 1 ? '' : a}x + ${b === 1 ? '' : b}y = ${fmt(k, 1)}`;
  let status: string, ok = false;
  if (!where.length) status = t.none;
  else if (atMin) { status = t.min; ok = true; }
  else if (atMax) { status = best.length > 1 ? t.edge(top) : t.max(top, ptText(best[0])); ok = true; }
  else status = t.meets;
  const y0 = (k - a * XL) / b, y1 = (k - a * XR) / b;

  return (
    <DemoCard title={t.title}>
      {(['a', 'b'] as const).map(name => <div key={name} className={f.row} role="group" aria-label={name}>
        <span style={{ alignSelf: 'center', minWidth: '1.6em', fontWeight: 700 }}>{name}</span>
        {[1, 2, 3, 4].map(v => <button key={v} type="button" className={f.button} aria-pressed={(name === 'a' ? a : b) === v}
          onClick={() => (name === 'a' ? setCoef(v, b) : setCoef(a, v))}>{v}</button>)}
      </div>)}
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(eq)}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          <polygon points={VERTICES.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} className={f.fSoft} />
          {Array.from({ length: XR - XL + 1 }, (_, i) => XL + i).map(v => <line key={`x${v}`} x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.6} />)}
          {Array.from({ length: YT - YB + 1 }, (_, i) => YB + i).map(v => <line key={`y${v}`} x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.6} />)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} />
          <polygon points={VERTICES.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} className={f.sAccent} strokeWidth={1.5} />
          <line x1={X(XL)} y1={Y(y0)} x2={X(XR)} y2={Y(y1)} className={where.length ? f.sText : `${f.sMuted} ${f.dash}`} strokeWidth={1.5} clipPath={`url(#${clip})`} />
          {where.length === 2 && <line x1={X(where[0][0])} y1={Y(where[0][1])} x2={X(where[1][0])} y2={Y(where[1][1])} className={f.sOk} strokeWidth={6} strokeLinecap="round" />}
          {where.length === 1 && <>
            <circle cx={X(where[0][0])} cy={Y(where[0][1])} r={6} className={f.fOk} />
            <text x={X(where[0][0]) + 10} y={Y(where[0][1]) - 20} className={f.tOk}>{ptText(where[0])}</text>
          </>}
          {VERTICES.map(([x, y]) => { const [dx, dy, anchor] = LABEL_AT[`${x},${y}`]; return <g key={`${x},${y}`}>
            <circle cx={X(x)} cy={Y(y)} r={3} className={f.fText} />
            <text x={X(x) + dx} y={Y(y) + dy} textAnchor={anchor} className={f.tMuted}>({x}, {y})</text>
          </g>; })}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.big}>k = {fmt(k, 1)}</span>
        <span className={f.status} data-tone={ok ? 'ok' : !where.length ? 'warn' : undefined} style={{ display: 'block' }}>{status}</span>
        <span className={f.line}>{t.table(`${a === 1 ? '' : a}x + ${b === 1 ? '' : b}y`)}</span>
        <span style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 .8rem' }}>
          {/* The largest value is marked only once the line has been slid up to it (or past it), so the table does not give the
              maximum away before the sliding the step is about. */}
          {VERTICES.map(([x, y], i) => { const hit = reached && near(vals[i], top); return <span key={i} style={{ fontWeight: hit ? 700 : undefined, color: hit ? 'var(--success)' : undefined }}>
            ({x}, {y}){t.sep === '、' ? '：' : ': '}{vals[i]}</span>; })}
        </span>
      </div>
      <DemoStepper label="k" valueText={fmt(k, 1)} min={0} max={kMax} step={0.1} value={k} onChange={setLevel} />
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} aria-pressed={atMax} onClick={() => setK(top)}>{t.toMax}</button>
        {([[2, 3], [1, 1], [3, 1]] as const).map(([na, nb]) => <button key={`${na}${nb}`} type="button" className={f.button}
          aria-pressed={a === na && b === nb} onClick={() => setCoef(na, nb)}>a = {na}{t.sep}b = {nb}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'objective': () => <Objective />,
};
