import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A, B, C, ceva, clampT, matchE, menelaus, productText, ratio, snapCeva, type Pt } from './ceva-menelaus-math';

// triangle-properties/ceva-menelaus's demo. product (step 6, the converses): the fixed triangle A(1.5, 4), B(0, 0),
// C(6, 0). Ceva: F, D, E dragged along the sides, the lines AD, BE, CF and the product of the three ratios (one point
// exactly when it is 1; a dragged point snaps onto the exact position when it comes close, and the verdict is read from the
// product as shown, so "1.000" and "one point" always go together). Menelaus: the line ℓ through F and E, which meets the line BC at D outside the side, and the
// product, always 1.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');
type Mode = 'ceva' | 'menelaus';

const TEXT = {
  ja: {
    title: '点を辺に沿って動かし、3つの比の積を見る', sep: '、', modes: { ceva: 'チェバ', menelaus: 'メネラウス' },
    grip: (n: string, side: string) => `辺 ${side} 上の点 ${n}`, product: '積',
    one: '1点で交わる', notOne: '1点で交わらない', theorem: '定理', match: 'E を合わせる',
    far: (r: string) => `この F、D では E が端に近すぎます（CE/EA = ${r}）`,
    always: '一直線上の D、E、F：積はいつも 1', parallel: 'ℓ は BC に平行で D はない',
    out: (bd: string, dc: string) => `D は表示範囲の外（BD:DC = ${bd}:${dc}）`,
    figure: (m: string) => `三角形 ABC（${m}）`,
  },
  en: {
    title: 'Move the points along the sides and watch the product of the three ratios', sep: ', ', modes: { ceva: 'Ceva', menelaus: 'Menelaus' },
    grip: (n: string, side: string) => `Point ${n} on side ${side}`, product: 'Product',
    one: 'They meet at one point', notOne: 'They do not meet at one point', theorem: 'Theorem', match: 'Match E',
    far: (r: string) => `With this F and D, E would be too close to an end (CE/EA = ${r})`,
    always: 'D, E, F on one line: the product is always 1', parallel: 'ℓ is parallel to BC, so there is no D',
    out: (bd: string, dc: string) => `D is outside the view (BD:DC = ${bd}:${dc})`,
    figure: (m: string) => `Triangle ABC (${m})`,
  },
  zh: {
    title: '沿着边移动点，观察三个比的积', sep: '，', modes: { ceva: '塞瓦', menelaus: '梅涅劳斯' },
    grip: (n: string, side: string) => `边 ${side} 上的点 ${n}`, product: '积',
    one: '交于一点', notOne: '不交于一点', theorem: '定理', match: '调整 E',
    far: (r: string) => `对于这样的 F、D，E 离端点太近（CE/EA = ${r}）`,
    always: 'D、E、F 在一条直线上: 积总是 1', parallel: 'ℓ 与 BC 平行，没有 D',
    out: (bd: string, dc: string) => `D 在显示范围之外（BD:DC = ${bd}:${dc}）`,
    figure: (m: string) => `三角形 ABC（${m}）`,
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

const W = 340;
// Each mode's view: Ceva only needs the triangle; Menelaus also the line BC far enough out to show D.
function makeView(XL: number, XR: number, YB: number, YT: number) {
  const U = W / (XR - XL), H = Math.round((YT - YB) * U);
  const X = (x: number) => (x - XL) * U, Y = (y: number) => H - (y - YB) * U;
  return { XL, XR, YB, YT, U, H, X, Y, S: (p: Pt) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}` };
}
type View = ReturnType<typeof makeView>;
const VIEWS: Record<Mode, View> = { ceva: makeView(-1, 7, -0.9, 4.9), menelaus: makeView(-4, 14, -1.5, 5) };
const CENTER: Pt = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
// Each grip's side, from the end its parameter starts at, and the ratio its parameter gives.
const SIDES = { F: [A, B, 'AB', 'AF/FB'], D: [B, C, 'BC', 'BD/DC'], E: [C, A, 'CA', 'CE/EA'] } as const;
type Name = keyof typeof SIDES;

// The parameter of the point of the side nearest to the screen point (x, y).
function project(v: View, name: Name, x: number, y: number) {
  const [p, q] = SIDES[name];
  const px = x / v.U + v.XL, py = (v.H - y) / v.U + v.YB, dx = q[0] - p[0], dy = q[1] - p[1];
  return clampT(((px - p[0]) * dx + (py - p[1]) * dy) / (dx * dx + dy * dy));
}

// A label 12px outside the triangle, away from its centroid.
function outside(v: View, p: Pt, extra = 0): [number, number] {
  const dx = v.X(p[0]) - v.X(CENTER[0]), dy = v.Y(p[1]) - v.Y(CENTER[1]), len = Math.hypot(dx, dy) || 1;
  return [v.X(p[0]) + dx / len * (12 + extra), v.Y(p[1]) + dy / len * (12 + extra) + 4];
}

function Line({ v, p, q, className, width = 1.5, dashed }: { v: View; p: Pt; q: Pt; className: string; width?: number; dashed?: boolean }) {
  return <line x1={v.X(p[0])} y1={v.Y(p[1])} x2={v.X(q[0])} y2={v.Y(q[1])} className={`${className}${dashed ? ` ${f.dash}` : ''}`} strokeWidth={width} />;
}

function Product() {
  const t = TEXT[lang(useLocale())];
  const clip = `g6-ceva-${useId().replace(/:/g, '')}`;
  const [mode, setMode] = useState<Mode>('ceva');
  const [cv, setCv] = useState({ F: 0.5, D: 2 / 3, E: 0.5 });
  const [mn, setMn] = useState({ F: 0.5, E: 0.25 });
  const [far, setFar] = useState<number | null>(null);
  const v = VIEWS[mode], { X, Y, H } = v;
  // A drag snaps onto the exact position near it; a key press moves by 0.01 exactly (a snap there could hold the point).
  const set = (name: Name, value: number, snap: boolean) => {
    setFar(null);
    if (mode === 'ceva') setCv(prev => ({ ...prev, [name]: snap ? snapCeva(name, value, prev) : value }));
    else if (name !== 'D') setMn(prev => ({ ...prev, [name]: value }));
  };
  const pointer = useGrip(W, (name, x, y) => set(name as Name, project(v, name as Name, x, y), true));
  const value = (name: Name) => (mode === 'ceva' ? cv[name] : name === 'D' ? 0 : mn[name]);
  const onKey = (name: Name) => (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 0.01 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -0.01 : 0;
    if (!step) return;
    event.preventDefault();
    set(name, clampT(Math.round((value(name) + step) * 100) / 100), false);
  };
  const match = () => {
    const m = matchE(cv.F, cv.D);
    if ('e' in m) { setCv({ ...cv, E: m.e }); setFar(null); } else setFar(m.far);
  };

  const c = ceva(cv.F, cv.D, cv.E), m = menelaus(mn.F, mn.E);
  const grips: Name[] = mode === 'ceva' ? ['F', 'D', 'E'] : ['F', 'E'];
  const at = (name: Name): Pt => (mode === 'ceva' ? c[name] : name === 'F' ? m.F : m.E);
  const dIn = m.D && m.D[0] >= v.XL && m.D[0] <= v.XR;
  const dNearC = m.D && Math.abs(X(m.D[0]) - X(C[0])) < 18;
  const r2 = (x: number) => fmt(x);

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.theorem}>
        {(['ceva', 'menelaus'] as Mode[]).map(k => <button key={k} type="button" className={f.button} aria-pressed={mode === k} onClick={() => { setMode(k); setFar(null); }}>{t.modes[k]}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(t.modes[mode])}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          {mode === 'ceva' && !c.one && <polygon points={c.small.map(v.S).join(' ')} className={f.fSoft} style={{ fillOpacity: 0.35 }} />}
          <polygon points={[A, B, C].map(v.S).join(' ')} className={f.sText} strokeWidth={2} strokeLinejoin="round" />
          {mode === 'ceva' ? <>
            <Line v={v} p={A} q={c.D} className={f.sAccent} />
            <Line v={v} p={B} q={c.E} className={f.sAccent} />
            <Line v={v} p={C} q={c.F} className={f.sAccent} />
            {c.point && <circle cx={X(c.point[0])} cy={Y(c.point[1])} r={5} className={f.fOk} />}
          </> : <g clipPath={`url(#${clip})`}>
            <Line v={v} p={[v.XL - 1, 0]} q={[v.XR + 1, 0]} className={f.sMuted} width={1.2} dashed />
            {(() => {
              const dx = m.E[0] - m.F[0], dy = m.E[1] - m.F[1], k = 60 / Math.hypot(dx, dy);
              return <Line v={v} p={[m.F[0] - dx * k, m.F[1] - dy * k]} q={[m.E[0] + dx * k, m.E[1] + dy * k]} className={f.sAccent} width={2} />;
            })()}
            {dIn && <circle cx={X(m.D![0])} cy={Y(0)} r={5} className={f.fOk} />}
          </g>}
          {(['A', 'B', 'C'] as const).map((n, i) => { const p = [A, B, C][i], [x, y] = outside(v, p); return <text key={n} x={x} y={y} textAnchor="middle" className={f.tText} fontWeight={700}>{n}</text>; })}
          {mode === 'menelaus' && dIn && <text x={X(m.D![0])} y={Y(0) + 16 + (dNearC ? 14 : 0)} textAnchor="middle" className={f.tOk}>D</text>}
          {grips.map(name => {
            const p = at(name), [lx, ly] = outside(v, p, 4), tv = value(name);
            const [, , side, ratioName] = SIDES[name];
            return <g key={name}>
              <g data-grip={name} className={f.grip} tabIndex={0} role="slider" aria-label={t.grip(name, side)}
                aria-valuemin={5} aria-valuemax={95} aria-valuenow={Math.round(tv * 100)} aria-valuetext={`${ratioName} = ${fmt(ratio(tv))}`} onKeyDown={onKey(name)}>
                <circle cx={X(p[0])} cy={Y(p[1])} r={22} fill="transparent" />
                <circle cx={X(p[0])} cy={Y(p[1])} r={6} className={f.fAccent} />
              </g>
              <text x={lx} y={ly} textAnchor="middle" className={f.tAccent}>{name}</text>
            </g>;
          })}
        </svg>
      </div>
      {mode === 'ceva' ? <p className={f.readout} aria-live="polite">
        <span className={f.line}>AF/FB = <b>{r2(c.ratios[0])}</b>{t.sep}BD/DC = <b>{r2(c.ratios[1])}</b>{t.sep}CE/EA = <b>{r2(c.ratios[2])}</b></span>
        <span className={f.big}>{t.product} = {productText(c.product)}{t.sep}{c.one ? t.one : t.notOne}</span>
        {far !== null && <span className={f.warnLine}>{t.far(fmt(far))}</span>}
      </p> : <p className={f.readout} aria-live="polite">
        {m.D ? <>
          <span className={f.line}>AF/FB = <b>{r2(mn.F / (1 - mn.F))}</b>{t.sep}BD/DC = <b>{r2(m.bd / m.dc)}</b>{t.sep}CE/EA = <b>{r2(mn.E / (1 - mn.E))}</b></span>
          <span className={f.big}>{t.product} = {productText(m.product)}</span>
          <span className={f.line}>{dIn ? t.always : t.out(fmt(m.bd), fmt(m.dc))}</span>
        </> : <span className={f.big}>{t.parallel}</span>}
      </p>}
      {mode === 'ceva' && <div className={f.row}><button type="button" className={f.button} onClick={match}>{t.match}</button></div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'product': () => <Product />,
};
