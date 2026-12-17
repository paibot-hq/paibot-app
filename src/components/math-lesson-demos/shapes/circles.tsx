import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { RADIUS, START, angleAt, chord, isDiameter, lengthText, opposite, samePoint, turnBy } from './circles-math';

// shapes/circles's demo. chord (step 1): a circle of radius 5 cm with two points P and Q on it (drag them; 15° steps).
// PQ is never longer than the way through the centre, 5 + 5 = 10 cm, and is exactly 10 cm only when it is a diameter.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '円のまわりの2点を結ぶ直線は、直径がいちばん長い',
    length: (x: string) => `PQ の長さ：${x} cm`,
    same: 'P と Q が同じ点です（直線がひけません）',
    through: 'O を通る道 P→O→Q：5＋5＝10 cm',
    shorter: 'PQ は直径（10 cm）より短い',
    diameter: 'PQ は中心を通るので直径です（10 cm）',
    make: '直径にする',
    hint: 'P と Q（丸）をドラッグして、円のまわりを動かします。',
    point: (n: string) => `点 ${n}`,
    fig: (x: string, d: boolean) => `半径 5 cm の円。円のまわりの点 P と Q を結ぶ直線の長さは ${x} cm${d ? '（直径）' : ''}。`,
  },
  en: {
    title: 'Of all lines joining 2 points on a circle, the diameter is longest',
    length: (x: string) => `Length of PQ: ${x} cm`,
    same: 'P and Q are the same point (no line can be drawn)',
    through: 'The way through O, P→O→Q: 5 + 5 = 10 cm',
    shorter: 'PQ is shorter than the diameter (10 cm)',
    diameter: 'PQ passes through the center, so it is a diameter (10 cm)',
    make: 'Make it a diameter',
    hint: 'Drag P and Q (the circles) around the circle.',
    point: (n: string) => `Point ${n}`,
    fig: (x: string, d: boolean) => `A circle with radius 5 cm. The line joining points P and Q on the circle is ${x} cm long${d ? ' (a diameter)' : ''}.`,
  },
  zh: {
    title: '连接圆上 2 个点的线段中，直径最长',
    length: (x: string) => `PQ 的长是 ${x} cm`,
    same: 'P 和 Q 是同一个点（画不出线段）',
    through: '经过 O 的路 P→O→Q 是 5 + 5 = 10 cm',
    shorter: 'PQ 比直径（10 cm）短',
    diameter: 'PQ 经过圆心，所以是直径（10 cm）',
    make: '变成直径',
    hint: '拖动 P 和 Q（圆点），让它们在圆上移动。',
    point: (n: string) => `点 ${n}`,
    fig: (x: string, d: boolean) => `半径 5 cm 的圆。连接圆上的点 P 和 Q 的线段长 ${x} cm${d ? '（直径）' : ''}。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const S = 300, C = 150, R = RADIUS * 24;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const rad = (d: number) => (d * Math.PI) / 180;
const on = (a: number, r = R) => [C + r * Math.cos(rad(a)), C - r * Math.sin(rad(a))] as const;

// "5 cm" at the middle of the radius to angle a, 12px off the line on the side away from `away` (another point).
function radiusLabel(a: number, away: readonly [number, number] | null, side = 1) {
  const [mx, my] = on(a, R / 2);
  let nx = -Math.sin(rad(a)), ny = -Math.cos(rad(a)); // perpendicular to the radius (on the page)
  if (away ? (away[0] - mx) * nx + (away[1] - my) * ny > 0 : side < 0) { nx = -nx; ny = -ny; }
  return [mx + 12 * nx, my + 12 * ny + 4] as const;
}

function Chord() {
  const lang = useLang(), t = T[lang];
  const [pts, setPts] = useState<[number, number]>([START.p, START.q]);
  const [p, q] = pts;
  const set = (i: number, a: number) => setPts(s => (i === 0 ? [a, s[1]] : [s[0], a]));

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; id: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-k]');
    if (!grip || event.button) return;
    event.preventDefault();
    drag.current = { i: Number(grip.getAttribute('data-k')), id: event.pointerId };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) * S) / (rect.width || S), sy = ((event.clientY - rect.top) * S) / (rect.height || S);
    if (Math.hypot(sx - C, sy - C) > 8) set(d.i, angleAt(sx - C, C - sy));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-k]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (i: number) => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    set(i, turnBy(pts[i], d));
  };

  const same = samePoint(p, q), dia = isDiameter(p, q), len = lengthText(chord(p, q));
  const P = on(p), Q = on(q);
  const labelP = radiusLabel(p, dia || same ? null : Q, 1), labelQ = radiusLabel(q, dia ? null : P, dia ? -1 : 1);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="group" aria-label={t.fig(len, dia)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          <circle cx={C} cy={C} r={R} className={f.sText} strokeWidth={2} />
          {!dia && <>
            <line x1={C} y1={C} x2={P[0]} y2={P[1]} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.8} />
            {!same && <line x1={C} y1={C} x2={Q[0]} y2={Q[1]} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.8} />}
          </>}
          {!same && <line x1={P[0]} y1={P[1]} x2={Q[0]} y2={Q[1]} className={dia ? f.sOk : f.sAccent} strokeWidth={4} strokeLinecap="round" />}
          <text x={labelP[0]} y={labelP[1]} textAnchor="middle" className={f.tMuted} style={halo}>5 cm</text>
          {!same && <text x={labelQ[0]} y={labelQ[1]} textAnchor="middle" className={f.tMuted} style={halo}>5 cm</text>}
          <circle cx={C} cy={C} r={3.5} className={f.fText} />
          <text x={C + 8} y={C + 17} className={f.tText} style={halo}>O</text>
          </g>
          {[['P', p], ['Q', q]].map(([name, a], i) => {
            const [x, y] = on(a as number), [lx, ly] = on(a as number, R + 16);
            return <g key={name}>
              {!(same && i === 1) && <text aria-hidden="true" x={lx} y={ly + 5} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{same ? 'P, Q' : name}</text>}
              <circle cx={x} cy={y} r={7} aria-hidden="true" style={{ fill: 'var(--surface-strong)', stroke: 'var(--accent)', strokeWidth: 3 }} />
              <circle cx={x} cy={y} r={22} fill="transparent" data-k={i} className={f.grip} tabIndex={0} role="slider"
                aria-label={t.point(name as string)} aria-valuemin={0} aria-valuemax={345} aria-valuenow={a as number} aria-valuetext={`${a}°`} onKeyDown={onKey(i)} />
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{same ? t.same : t.length(len)}</span>
        <span className={f.line}>{t.through}</span>
        {!same && <span className={f.line} style={{ color: dia ? 'var(--success)' : undefined, fontWeight: 700 }}>{dia ? t.diameter : t.shorter}</span>}
      </p>
      <p className={f.readout}>{t.hint}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={dia} onClick={() => set(1, opposite(p))}>{t.make}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'chord': () => <Chord />,
};
