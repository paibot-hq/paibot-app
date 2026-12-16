import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { meetSide, pairAngles, qX, type AnglePair } from './parallel-math';

// angles/parallel's demo. tilt (step 5): ℓ (across, through P), n (through P, its direction set below) and m (through Q
// on n, tilted); the pair of angles chosen is marked at P and Q, and the reading says whether ℓ ∥ m. Scrubbing the
// figure sideways tilts m.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '直線 m を傾けて、角がそろうときを探す', tilt: 'm の傾き', pairGroup: '角の組', dir: 'n の向き', more: 'n の向きを変える',
    pairs: { corresponding: '同位角', alternate: '錯角', interior: '同側内角' },
    figure: '平行かどうかを調べる直線 ℓ、m と、交わる直線 n の図',
    values: (name: string, p: number, q: number) => `${name}：P は ${p}°、Q は ${q}°`,
    sum: (s: number) => `和は ${s}°`,
    equal: '等しい → ℓ ∥ m（平行）', sum180: '和が 180° → ℓ ∥ m（平行）',
    meet: (side: 'right' | 'left', interior: boolean) => `${interior ? '和が 180° でない' : '等しくない'} → ℓ と m は${side === 'right' ? '右' : '左'}のほうで交わる（平行でない）`,
    note: '傾きが正のとき m は右上がりです。',
  },
  en: {
    title: 'Tilt line m and find when the angles match', tilt: 'Tilt of m', pairGroup: 'Pair of angles', dir: 'Direction of n', more: 'Change the direction of n',
    pairs: { corresponding: 'Corresponding', alternate: 'Alternate interior', interior: 'Same-side interior' },
    figure: 'Lines ℓ and m, to be checked for parallel, and line n crossing them',
    values: (name: string, p: number, q: number) => `${name} angles: ${p}° at P, ${q}° at Q`,
    sum: (s: number) => `sum ${s}°`,
    equal: 'Equal → ℓ ∥ m (parallel)', sum180: 'Sum is 180° → ℓ ∥ m (parallel)',
    meet: (side: 'right' | 'left', interior: boolean) => `${interior ? 'Sum is not 180°' : 'Not equal'} → ℓ and m meet on the ${side} (not parallel)`,
    note: 'A positive tilt makes m rise to the right.',
  },
  zh: {
    title: '倾斜直线 m，找出角相同的时候', tilt: 'm 的倾斜', pairGroup: '角的组合', dir: 'n 的方向', more: '改变 n 的方向',
    pairs: { corresponding: '同位角', alternate: '内错角', interior: '同旁内角' },
    figure: '要判断是否平行的直线 ℓ、m，以及与它们相交的直线 n',
    values: (name: string, p: number, q: number) => `${name}: P 处 ${p}°，Q 处 ${q}°`,
    sum: (s: number) => `和是 ${s}°`,
    equal: '相等 → ℓ ∥ m（平行）', sum180: '和是 180° → ℓ ∥ m（平行）',
    meet: (side: 'right' | 'left', interior: boolean) => `${interior ? '和不是 180°' : '不相等'} → ℓ 与 m 在${side === 'right' ? '右' : '左'}边相交（不平行）`,
    note: '倾斜为正时，m 向右上升。',
  },
} as const;

// A grip (data-grip) follows the finger; elsewhere a sideways move of 6px or more (more sideways than up or down) scrubs.
// A tap changes nothing, and a vertical move is left to the page's scrolling.
function useFigurePointer(W: number, scrub: (dx: number, start: boolean) => void) {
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

const W = 340, H = 240, LY = 50, PX = 170, QY = 180;
const rad = (deg: number) => deg * Math.PI / 180;
const pt = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos(rad(deg)), cy - r * Math.sin(rad(deg))] as const;
// The arc of radius r from direction a0 to a1 (counterclockwise on the page) and where its size is written.
function Angle({ cx, cy, a0, a1, value, ok }: { cx: number; cy: number; a0: number; a1: number; value: number; ok: boolean }) {
  const [x0, y0] = pt(cx, cy, 22, a0), [x1, y1] = pt(cx, cy, 22, a1), [tx, ty] = pt(cx, cy, 36, (a0 + a1) / 2);
  return <g>
    <path d={`M${x0.toFixed(1)} ${y0.toFixed(1)}A22 22 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`} className={ok ? f.sOk : f.sAccent} strokeWidth={2.5} />
    <text x={tx} y={ty + 4} textAnchor="middle" className={ok ? f.tOk : f.tAccent}>{value}°</text>
  </g>;
}

function Tilt() {
  const t = TEXT[lang(useLocale())];
  const [tilt, setTilt] = useState(8);
  const [nDir, setNDir] = useState(60);
  const [pair, setPair] = useState<AnglePair>('corresponding');
  const base = useRef(0);
  const pointer = useFigurePointer(W, (dx, start) => {
    if (start) base.current = tilt;
    else setTilt(Math.max(-20, Math.min(20, Math.round(base.current + dx / 4))));
  });

  const qx = qX(PX, QY - LY, nDir);
  const side = meetSide(tilt), ok = side === 'parallel';
  const { p, q } = pairAngles(pair, nDir, tilt);
  const mAt = (x: number) => QY - (x - qx) * Math.tan(rad(tilt));
  const nAt = (y: number) => PX - (y - LY) * Math.cos(rad(nDir)) / Math.sin(rad(nDir));
  const arcs = pair === 'corresponding' ? [[PX, LY, 0, nDir, p], [qx, QY, tilt, nDir, q]]
    : pair === 'alternate' ? [[PX, LY, nDir - 180, 0, p], [qx, QY, nDir, tilt + 180, q]]
      : [[PX, LY, nDir - 180, 0, p], [qx, QY, tilt, nDir, q]];
  const status = ok ? (pair === 'interior' ? t.sum180 : t.equal) : t.meet(side as 'right' | 'left', pair === 'interior');

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.pairGroup}>
        {(['corresponding', 'alternate', 'interior'] as const).map(key => <button key={key} type="button" className={f.button}
          aria-pressed={pair === key} onClick={() => setPair(key)}>{t.pairs[key]}</button>)}
      </div>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure}>
          <line x1={0} y1={LY} x2={W} y2={LY} className={f.sText} strokeWidth={2} />
          <line x1={0} y1={mAt(0)} x2={W} y2={mAt(W)} className={ok ? f.sOk : f.sText} strokeWidth={2} />
          <line x1={nAt(10)} y1={10} x2={nAt(230)} y2={230} className={f.sMuted} strokeWidth={1.5} />
          {arcs.map(([cx, cy, a0, a1, value], i) => <Angle key={i} cx={cx} cy={cy} a0={a0} a1={a1} value={value} ok={ok} />)}
          <circle cx={PX} cy={LY} r={3.5} className={f.fText} />
          <circle cx={qx} cy={QY} r={3.5} className={f.fText} />
          <text x={PX - 14} y={LY - 8} textAnchor="end" className={f.tText}>P</text>
          <text x={qx - 14} y={QY + 18} textAnchor="end" className={f.tText}>Q</text>
          <text x={8} y={LY - 8} className={f.tMuted}>ℓ</text>
          <text x={8} y={mAt(0) - 8} className={f.tMuted}>m</text>
          <text x={nAt(14) + 8} y={18} className={f.tMuted}>n</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.values(t.pairs[pair], p, q)}{pair === 'interior' && `　${t.sum(p + q)}`}</span>
        <span className={f.status} data-tone={ok ? 'ok' : undefined} style={{ display: 'block' }}>{status}</span>
      </p>
      <DemoStepper label={t.tilt} valueText={`${tilt}°`} min={-20} max={20} step={1} value={tilt} onChange={setTilt} />
      <details className={f.more}>
        <summary>{t.more}</summary>
        <DemoStepper label={t.dir} valueText={`${nDir}°`} min={50} max={130} step={1} value={nDir} onChange={setNDir} />
        <p className={f.readout}>{t.note}</p>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'tilt': () => <Tilt />,
};
