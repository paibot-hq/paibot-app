import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MOVES, P_RANGE, aBounds, apply, bBounds, coord, fixTranslation, fixed, flag, rule, type Move, type Pt } from './moves-math';

// transformations/moves's demo. play (step 5): the flag F (T, T + (2, 0), T + (0, 1)) with T dragged on the lattice
// (−4 to 4), and its image under one of six moves, with the helper lines of that move: the arrow of the translation,
// the right angle where TT′ meets the axis, or OT, OT′ and the turn's arc. It starts at the lesson's T(3, 1) turned 90°
// counterclockwise, T′(−1, 3).

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '点 T を動かし、移動の種類を切りかえて座標の変わり方を見る', grip: '点 T', moves: '移動の種類',
    names: { translate: '平行移動', flipX: 'x 軸について対称', flipY: 'y 軸について対称', ccw: '原点のまわり 90°（反時計回り）', cw: '原点のまわり 90°（時計回り）', half: '原点のまわり 180°' },
    figure: (move: string, from: string, to: string) => `旗 F と、「${move}」で移した像 F′。T${from} → T′${to}`,
    rule: '規則', colon: '：', plus: '＋', origin: '原点は動かない', axis: '軸の上の点は動かない', zero: 'a = b = 0 なので動かない',
    less: (n: string) => `${n} を 1 減らす`, more: (n: string) => `${n} を 1 増やす`,
  },
  en: {
    title: 'Move point T and switch the move to see how the coordinates change', grip: 'Point T', moves: 'Kind of move',
    names: { translate: 'Translation', flipX: 'Reflect in the x-axis', flipY: 'Reflect in the y-axis', ccw: '90° counterclockwise about the origin', cw: '90° clockwise about the origin', half: '180° about the origin' },
    figure: (move: string, from: string, to: string) => `The flag F and its image F′ under: ${move}. T${from} → T′${to}`,
    rule: 'Rule', colon: ': ', plus: '+', origin: 'The origin does not move', axis: 'A point on the axis does not move', zero: 'With a = b = 0 nothing moves',
    less: (n: string) => `Decrease ${n} by 1`, more: (n: string) => `Increase ${n} by 1`,
  },
  zh: {
    title: '移动点 T，切换移动的种类，看坐标如何变化', grip: '点 T', moves: '移动的种类',
    names: { translate: '平移', flipX: '关于 x 轴对称', flipY: '关于 y 轴对称', ccw: '绕原点逆时针旋转 90°', cw: '绕原点顺时针旋转 90°', half: '绕原点旋转 180°' },
    figure: (move: string, from: string, to: string) => `旗 F 和经过「${move}」得到的像 F′。T${from} → T′${to}`,
    rule: '规则', colon: ': ', plus: '+', origin: '原点不动', axis: '轴上的点不动', zero: 'a = b = 0，所以不动',
    less: (n: string) => `${n} 减 1`, more: (n: string) => `${n} 加 1`,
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

const W = 330, H = 330, LO = -6, HI = 6, U = W / (HI - LO);
const X = (x: number) => (x - LO) * U, Y = (y: number) => H - (y - LO) * U;
const S = (p: Pt): Pt => [X(p[0]), Y(p[1])];
const pts = (ps: Pt[]) => ps.map(p => S(p).map(v => v.toFixed(1)).join(',')).join(' ');
const snap = (v: number) => Math.max(-P_RANGE, Math.min(P_RANGE, Math.round(v)));
// A ring of the page's background round a label, so that a helper line under it does not cross the letters.
const HALO = { stroke: 'var(--bg)', strokeWidth: 4, paintOrder: 'stroke' } as const;
const ARROWS: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

// A label beside a flag's dot, on the side away from the flag.
function labelAt(ps: Pt[]): Pt {
  const [px, py] = S(ps[0]);
  const cx = ps.reduce((s, p) => s + X(p[0]), 0) / 3, cy = ps.reduce((s, p) => s + Y(p[1]), 0) / 3;
  const dx = px - cx, dy = py - cy, len = Math.hypot(dx, dy) || 1;
  return [px + dx / len * 16, py + dy / len * 16 + 4];
}

// An arrowhead at the screen point `at`, pointing along the screen direction (dx, dy).
function Head({ at, dx, dy, className }: { at: Pt; dx: number; dy: number; className: string }) {
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const [x, y] = at;
  return <polygon points={`${x},${y} ${x - ux * 9 - uy * 4.5},${y - uy * 9 + ux * 4.5} ${x - ux * 9 + uy * 4.5},${y - uy * 9 - ux * 4.5}`} className={className} />;
}

// The move's helper lines between T and T′.
function Helper({ move, p, q }: { move: Move; p: Pt; q: Pt }) {
  const [px, py] = S(p), [qx, qy] = S(q);
  if (p[0] === q[0] && p[1] === q[1]) return null;
  if (move === 'translate') {
    return <g>
      <line x1={px} y1={py} x2={qx} y2={qy} className={f.sOk} strokeWidth={2} />
      <Head at={[qx, qy]} dx={qx - px} dy={qy - py} className={f.fOk} />
    </g>;
  }
  if (move === 'flipX' || move === 'flipY') {
    const foot = S(move === 'flipX' ? [p[0], 0] : [0, p[1]]);
    const along: Pt = move === 'flipX' ? [8, 0] : [0, -8];
    const toward: Pt = move === 'flipX' ? [0, p[1] > 0 ? -8 : 8] : [p[0] > 0 ? 8 : -8, 0];
    const [fx, fy] = foot;
    return <g>
      <line x1={px} y1={py} x2={qx} y2={qy} className={`${f.sOk} ${f.dash}`} strokeWidth={1.8} />
      <path d={`M${fx + toward[0]},${fy + toward[1]} L${fx + toward[0] + along[0]},${fy + toward[1] + along[1]} L${fx + along[0]},${fy + along[1]}`} className={f.sOk} strokeWidth={1.5} />
    </g>;
  }
  // A turn about O: OT, OT′ and the arc in the direction of the turn.
  const [ox, oy] = S([0, 0]);
  const r = Math.max(14, Math.min(36, Math.hypot(px - ox, py - oy) * 0.45));
  const start = Math.atan2(p[1], p[0]), turn = move === 'ccw' ? Math.PI / 2 : move === 'cw' ? -Math.PI / 2 : Math.PI;
  const end = start + turn, ccw = turn > 0;
  const a: Pt = [ox + r * Math.cos(start), oy - r * Math.sin(start)], b: Pt = [ox + r * Math.cos(end), oy - r * Math.sin(end)];
  const tangent: Pt = ccw ? [-Math.sin(end), -Math.cos(end)] : [Math.sin(end), Math.cos(end)];
  return <g>
    <line x1={ox} y1={oy} x2={px} y2={py} className={`${f.sOk} ${f.dash}`} strokeWidth={1.8} />
    <line x1={ox} y1={oy} x2={qx} y2={qy} className={`${f.sOk} ${f.dash}`} strokeWidth={1.8} />
    <path d={`M${a[0]},${a[1]} A${r},${r} 0 0 ${ccw ? 0 : 1} ${b[0]},${b[1]}`} className={f.sOk} strokeWidth={2} />
    <Head at={b} dx={tangent[0]} dy={tangent[1]} className={f.fOk} />
  </g>;
}

// − and + for a or b; a press that would push the image out of the view is not offered.
function Step({ name, value, bounds, set, t }: { name: string; value: number; bounds: [number, number]; set: (v: number) => void; t: (typeof TEXT)[Lang] }) {
  return (
    <div className={f.stepper} role="group" aria-label={name}>
      <label>{name} <output>{String(value).replace('-', '−')}</output></label>
      <button type="button" className={f.button} aria-label={t.less(name)} disabled={value <= bounds[0]} onClick={() => set(value - 1)}>−</button>
      <span />
      <button type="button" className={f.button} aria-label={t.more(name)} disabled={value >= bounds[1]} onClick={() => set(value + 1)}>{t.plus}</button>
    </div>
  );
}

function Play() {
  const t = TEXT[lang(useLocale())];
  const [p, setP] = useState<Pt>([3, 1]);
  const [move, setMove] = useState<Move>('ccw');
  const [ab, setAb] = useState<[number, number]>([-2, 1]);
  const moveTo = (next: Pt) => { setP(next); setAb(prev => fixTranslation(next, prev[0], prev[1])); };
  const pointer = useGrip(W, (_, x, y) => moveTo([snap(x / U + LO), snap((H - y) / U + LO)]));
  const onKey = (event: KeyboardEvent) => {
    const d = ARROWS[event.key];
    if (!d) return;
    event.preventDefault();
    moveTo([snap(p[0] + d[0]), snap(p[1] + d[1])]);
  };

  const [a, b] = ab;
  const F = flag(p), G = F.map(v => apply(move, v, a, b)), q = G[0];
  const still = fixed(move, p, a, b);
  const lp = labelAt(F), lq = labelAt(G);
  const same = Math.hypot(lp[0] - lq[0], lp[1] - lq[1]) < 16;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(t.names[move], coord(p), coord(q))}>
          {Array.from({ length: HI - LO + 1 }, (_, i) => LO + i).map(v => <g key={v}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.6} />
            <line x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.6} />
          </g>)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={move === 'flipX' ? f.sAccent : f.sMuted} strokeWidth={move === 'flipX' ? 2 : 1} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={move === 'flipY' ? f.sAccent : f.sMuted} strokeWidth={move === 'flipY' ? 2 : 1} />
          <text x={X(0) - 4} y={Y(0) + 13} textAnchor="end" className={f.tMuted}>O</text>
          {[-5, 5].map(v => <g key={v}>
            <text x={X(v)} y={Y(0) + 13} textAnchor="middle" className={f.tMuted}>{String(v).replace('-', '−')}</text>
            <text x={X(0) - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{String(v).replace('-', '−')}</text>
          </g>)}
          <text x={W - 4} y={Y(0) - 6} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 6} y={12} className={f.tMuted}>y</text>
          <Helper move={move} p={p} q={q} />
          <polygon points={pts(G)} className={f.fSoft} style={{ fillOpacity: 0.3 }} />
          <polygon points={pts(G)} className={f.sAccent} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={X(q[0])} cy={Y(q[1])} r={4.5} className={f.fAccent} />
          <polygon points={pts(F)} className={f.sText} strokeWidth={2} strokeLinejoin="round" />
          <g data-grip="t" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={-P_RANGE} aria-valuemax={P_RANGE} aria-valuenow={p[0]} aria-valuetext={`T${coord(p)}`} onKeyDown={onKey}>
            <circle cx={X(p[0])} cy={Y(p[1])} r={22} fill="transparent" />
            <circle cx={X(p[0])} cy={Y(p[1])} r={6} className={f.fText} />
          </g>
          <text x={lp[0]} y={lp[1]} textAnchor="middle" className={f.tText} fontWeight={700} style={HALO}>T</text>
          {!still && <text x={lq[0] + (same ? 14 : 0)} y={lq[1] + (same ? 14 : 0)} textAnchor="middle" className={f.tAccent} style={HALO}>T′</text>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>T{coord(p)} → T′{coord(q)}</span>
        <span className={f.line}>{t.rule}{t.colon}<b>{rule(move, a, b)}</b></span>
        {still && <span className={f.line}><b>{t[still]}</b></span>}
      </p>
      <div role="group" aria-label={t.moves} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        {MOVES.map(m => <button key={m} type="button" className={f.button} aria-pressed={move === m} onClick={() => setMove(m)}>{t.names[m]}</button>)}
      </div>
      {move === 'translate' && <div className={f.pair}>
        <Step name="a" value={a} bounds={aBounds(p[0])} set={v => setAb([v, b])} t={t} />
        <Step name="b" value={b} bounds={bBounds(p[1])} set={v => setAb([a, v])} t={t} />
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'play': () => <Play />,
};
