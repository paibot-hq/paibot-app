import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A_Y, C_ANGLE, H, MAX_TURN, MIN_TURN, P, START_TURN, STEP, W, X0, angleAt, angleAtP, dragTurn, isParallel, meeting } from './perpendicular-parallel-math';

// shapes/perpendicular-parallel's demo. transversal (step 2): line a (horizontal) and line c (60° to it) are fixed; turn
// line b about P (drag its knob, 5° steps). When b meets c at the same angle as a does (60°), a and b are parallel, and the
// width between them is 3 cm everywhere; otherwise they meet somewhere.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '同じ角度で交われば、2本の直線は平行',
    names: ['ア', 'イ', 'ウ'],
    angles: (b: number) => [`アとウの角：60°`, `イとウの角：${b}°`],
    same: '同じ角度なので、アとイは平行です。',
    diff: '角度がちがうので、アとイは平行ではありません。',
    meet: 'この先で交わる',
    make: '平行にする',
    hint: '丸いつまみをドラッグして、直線イを回します。',
    knob: '直線イの向き',
    fig: (b: number, par: boolean) => `直線ア、イ、ウ。アとウは 60°、イとウは ${b}° で交わっています。${par ? 'アとイは平行です。' : ''}`,
  },
  en: {
    title: 'Lines that cross another line at the same angle are parallel',
    names: ['a', 'b', 'c'],
    angles: (b: number) => [`Angle between a and c: 60°`, `Angle between b and c: ${b}°`],
    same: 'The angles are the same, so a and b are parallel.',
    diff: 'The angles are different, so a and b are not parallel.',
    meet: 'they meet out here',
    make: 'Make them parallel',
    hint: 'Drag the round knob to turn line b.',
    knob: 'Direction of line b',
    fig: (b: number, par: boolean) => `Lines a, b and c. a meets c at 60°, b meets c at ${b}°.${par ? ' a and b are parallel.' : ''}`,
  },
  zh: {
    title: '和同一条直线相交成相同的角，两条直线就平行',
    names: ['a', 'b', 'c'],
    angles: (b: number) => [`a 和 c 所成的角是 60°`, `b 和 c 所成的角是 ${b}°`],
    same: '角度相同，所以 a 和 b 平行。',
    diff: '角度不同，所以 a 和 b 不平行。',
    meet: '在这边远处相交',
    make: '变成平行',
    hint: '拖动圆形把手，旋转直线 b。',
    knob: '直线 b 的方向',
    fig: (b: number, par: boolean) => `直线 a、b、c。a 和 c 相交成 60°，b 和 c 相交成 ${b}°。${par ? 'a 和 b 平行。' : ''}`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const rad = (d: number) => (d * Math.PI) / 180;
const dirOf = (deg: number) => [Math.cos(rad(deg)), -Math.sin(rad(deg))] as const;
// The line through p in direction deg, from one side of the figure to the other.
const across = (p: readonly [number, number], deg: number) => {
  const [dx, dy] = dirOf(deg), far = 600;
  return { x1: p[0] - dx * far, y1: p[1] - dy * far, x2: p[0] + dx * far, y2: p[1] + dy * far };
};
// An angle mark at p from direction d1 to d2 (counter-clockwise, degrees), and its size 18px outside the arc.
function AngleMark({ p, d1, d2, tone }: { p: readonly [number, number]; d1: number; d2: number; tone: string }) {
  const r = 22, a = dirOf(d1), b = dirOf(d2), mid = dirOf((d1 + d2) / 2);
  return <g>
    <path d={`M${p[0] + r * a[0]},${p[1] + r * a[1]} A${r},${r} 0 0 0 ${p[0] + r * b[0]},${p[1] + r * b[1]}`} style={{ fill: 'none', stroke: tone, strokeWidth: 2.5 }} />
    <text x={p[0] + (r + 18) * mid[0]} y={p[1] + (r + 18) * mid[1] + 4} textAnchor="middle" style={{ ...halo, fill: tone, fontSize: 13, fontWeight: 700 }}>{Math.round(d2 - d1)}°</text>
  </g>;
}

function Transversal() {
  const lang = useLang(), t = T[lang];
  const [turn, setTurn] = useState(START_TURN);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; start: number; grab: number } | null>(null);
  // The pointer's angle seen from P.
  const angleUnder = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) * W) / (rect.width || W), sy = ((event.clientY - rect.top) * H) / (rect.height || H);
    return angleAt(sx - P[0], P[1] - sy);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-k]') || event.button) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, start: turn, grab: angleUnder(event) };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    setTurn(dragTurn(d.start, d.grab, angleUnder(event)));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-k]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const d = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? STEP : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? -STEP : 0;
    if (!d) return;
    event.preventDefault();
    setTurn(x => Math.min(MAX_TURN, Math.max(MIN_TURN, x + d)));
  };

  const par = isParallel(turn), atP = angleAtP(turn), meet = meeting(turn);
  const knob = [P[0] + 90 * Math.cos(rad(turn)), P[1] - 90 * Math.sin(rad(turn))] as const;
  const bY = (x: number) => P[1] - (x - P[0]) * Math.tan(rad(turn)); // b's height at page x
  const tone = par ? 'var(--success)' : 'var(--accent)';
  const cTop = [X0[0] + (A_Y - 8) / Math.tan(rad(C_ANGLE)), 8] as const;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(atP, par)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          <defs><clipPath id="g5-transversal"><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          <g clipPath="url(#g5-transversal)">
            <line x1={0} x2={W} y1={A_Y} y2={A_Y} className={f.sText} strokeWidth={2.5} />
            <line {...across(X0, C_ANGLE)} className={f.sMuted} strokeWidth={2} />
            <line {...across(P, turn)} style={{ stroke: tone, strokeWidth: 2.5 }} />
          </g>
          {par && [50, 240, 300].map(x => <g key={x}>
            <line x1={x} x2={x} y1={A_Y} y2={P[1]} className={`${f.sOk} ${f.dash}`} strokeWidth={1.6} />
            <text x={x - 5} y={(A_Y + P[1]) / 2 + 4} textAnchor="end" className={f.tOk} style={{ ...halo, fontSize: 12 }}>3 cm</text>
          </g>)}
          {meet && (meet.inside
            ? <circle cx={meet.x} cy={A_Y} r={5} style={{ fill: 'var(--error)' }} />
            : (() => {
              const left = meet.side === 'left', x = left ? 6 : W - 6, y = (A_Y + bY(x)) / 2;
              return <g>
                <path d={left ? `M${x + 16},${y - 7} L${x},${y} L${x + 16},${y + 7}` : `M${x - 16},${y - 7} L${x},${y} L${x - 16},${y + 7}`} style={{ fill: 'none', stroke: 'var(--error)', strokeWidth: 2.5 }} />
                <text x={left ? x + 20 : x - 20} y={y + 4} textAnchor={left ? 'start' : 'end'} className={f.tError} style={{ ...halo, fontSize: 12 }}>{t.meet}</text>
              </g>;
            })())}
          <AngleMark p={X0} d1={0} d2={C_ANGLE} tone="var(--text)" />
          <AngleMark p={P} d1={turn} d2={C_ANGLE} tone={tone} />
          <text x={W - 6} y={A_Y + 18} textAnchor="end" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{t.names[0]}</text>
          <text x={W - 6} y={bY(W - 6) + (turn > 0 ? 18 : -8)} textAnchor="end" style={{ ...halo, fill: tone, fontSize: 14, fontWeight: 700 }}>{t.names[1]}</text>
          <text x={cTop[0] + 8} y={cTop[1] + 12} className={f.tMuted} style={{ ...halo, fontSize: 14, fontWeight: 700 }}>{t.names[2]}</text>
          <circle cx={P[0]} cy={P[1]} r={3.5} className={f.fText} />
          <text x={P[0] - 8} y={P[1] - 8} textAnchor="end" className={f.tText} style={halo}>P</text>
          </g>
          <circle cx={knob[0]} cy={knob[1]} r={8} aria-hidden="true" style={{ fill: 'var(--surface-strong)', stroke: tone, strokeWidth: 3 }} />
          <circle cx={knob[0]} cy={knob[1]} r={22} fill="transparent" data-k="" className={f.grip} tabIndex={0} role="slider" aria-label={t.knob}
            aria-valuemin={MIN_TURN} aria-valuemax={MAX_TURN} aria-valuenow={turn} aria-valuetext={`${turn}°`} onKeyDown={onKey} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {t.angles(atP).map(line => <span key={line} className={f.line}><b>{line}</b></span>)}
        <span className={f.big} style={{ color: par ? 'var(--success)' : undefined }}>{par ? t.same : t.diff}</span>
      </p>
      <p className={f.readout}>{t.hint}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={par} onClick={() => setTurn(0)}>{t.make}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'transversal': () => <Transversal />,
};
