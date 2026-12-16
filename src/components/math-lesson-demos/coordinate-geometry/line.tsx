import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clipLine, distanceText, foot } from './line-math';

// coordinate-geometry/line's demo. distance (step 5): the line ax + by + c = 0 and the point P (dragged on the lattice,
// −8 to 8), the perpendicular PH and the distance |ax₀ + by₀ + c| / √(a² + b²), exactly and to two decimal places. It
// starts at the lesson's 3x + 4y − 24 = 0 and P(1, 2) (13/5, H(2.56, 4.08)).

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: '点 P を動かして、直線までの距離を見る', grip: '点 P', more: '係数 a、b、c を変える', sep: '、',
    presets: ['冒頭の例', 'x = 3（y 軸に平行）', '原点を通る'],
    figure: (eq: string, x: number, y: number) => `直線 ${eq} と点 P(${x}, ${y}) の図`,
    distance: '距離', noLine: 'a と b が両方 0 だと直線になりません', onLine: 'P は直線の上（距離 0）',
    hOut: 'H は表示範囲の外', lineOut: '直線は表示範囲の外',
  },
  en: {
    title: 'Move point P and watch its distance to the line', grip: 'Point P', more: 'Change the coefficients a, b, c', sep: ', ',
    presets: ['Opening example', 'x = 3 (parallel to the y-axis)', 'Through the origin'],
    figure: (eq: string, x: number, y: number) => `The line ${eq} and the point P(${x}, ${y})`,
    distance: 'Distance', noLine: 'With a and b both 0 there is no line', onLine: 'P is on the line (distance 0)',
    hOut: 'H is outside the view', lineOut: 'The line is outside the view',
  },
  zh: {
    title: '移动点 P，看它到直线的距离', grip: '点 P', more: '改变系数 a、b、c', sep: '，',
    presets: ['开头的例子', 'x = 3（平行于 y 轴）', '经过原点'],
    figure: (eq: string, x: number, y: number) => `直线 ${eq} 与点 P(${x}, ${y})`,
    distance: '距离', noLine: 'a 和 b 都是 0 时不是直线', onLine: 'P 在直线上（距离 0）',
    hOut: 'H 在显示范围之外', lineOut: '直线在显示范围之外',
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

// The lattice runs from −8 to 8; the view keeps a margin of 0.8 round it, so that P's dot and label stay inside at the edges.
const W = 340, H = 340, LO = -8, HI = 8, VLO = -8.8, VHI = 8.8, U = W / (VHI - VLO);
const X = (x: number) => (x - VLO) * U, Y = (y: number) => H - (y - VLO) * U;
const minus = (s: string | number) => String(s).replace(/-/g, '−');
const clampP = (v: number) => Math.max(LO, Math.min(HI, Math.round(v)));

// "3x + 4y − 24 = 0", "x − 3 = 0".
function eqText(a: number, b: number, c: number) {
  const terms: string[] = [];
  const term = (k: number, v: string) => {
    if (!k) return;
    const size = Math.abs(k) === 1 && v ? v : `${Math.abs(k)}${v}`;
    terms.push(terms.length ? `${k < 0 ? '−' : '+'} ${size}` : `${k < 0 ? '−' : ''}${size}`);
  };
  term(a, 'x'); term(b, 'y'); term(c, '');
  return `${terms.join(' ') || '0'} = 0`;
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const PRESETS = [
  { a: 3, b: 4, c: -24, p: [1, 2] },
  { a: 1, b: 0, c: -3, p: [-2, 5] },
  { a: 1, b: -1, c: 0, p: [4, 0] },
] as const;

function Distance() {
  const t = TEXT[lang(useLocale())];
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const [c, setC] = useState(-24);
  const [p, setP] = useState<[number, number]>([1, 2]);
  const clip = `g6-dist-${useId().replace(/:/g, '')}`;
  const pointer = useGrip(W, (_, x, y) => setP([clampP(x / U + VLO), clampP((H - y) / U + VLO)]));
  const onKey = (event: KeyboardEvent) => {
    const d = ARROWS[event.key];
    if (!d) return;
    event.preventDefault();
    setP([clampP(p[0] + d[0]), clampP(p[1] + d[1])]);
  };

  const [x0, y0] = p, noLine = a === 0 && b === 0;
  const value = a * x0 + b * y0 + c, den2 = a * a + b * b;
  const seg = noLine ? null : clipLine(a, b, c, VLO, VHI);
  const [hx, hy] = noLine ? [x0, y0] : foot(a, b, c, x0, y0);
  const onIt = !noLine && value === 0;
  const hIn = hx >= VLO - 1e-9 && hx <= VHI + 1e-9 && hy >= VLO - 1e-9 && hy <= VHI + 1e-9;
  const dist = noLine ? null : distanceText(value, den2);
  const near = Math.hypot(X(hx) - X(x0), Y(hy) - Y(y0)) < 20;
  // H's label on the side away from P.
  const away = [X(hx) - X(x0), Y(hy) - Y(y0)], len = Math.hypot(away[0], away[1]) || 1;
  const hl = [X(hx) + away[0] / len * (near ? 14 : 12) + 4, Y(hy) + away[1] / len * (near ? 14 : 12) + 4];
  const load = (i: number) => { const s = PRESETS[i]; setA(s.a); setB(s.b); setC(s.c); setP([s.p[0], s.p[1]]); };
  const current = PRESETS.findIndex(s => s.a === a && s.b === b && s.c === c && s.p[0] === x0 && s.p[1] === y0);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.figure(eqText(a, b, c), x0, y0)}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          {Array.from({ length: HI - LO + 1 }, (_, i) => LO + i).map(v => <g key={v}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={H} className={f.sLine} strokeWidth={0.6} />
            <line x1={0} y1={Y(v)} x2={W} y2={Y(v)} className={f.sLine} strokeWidth={0.6} />
          </g>)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} />
          <text x={W - 4} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 5} y={11} className={f.tMuted}>y</text>
          {[-5, 5].map(v => <g key={v}>
            <text x={X(v)} y={Y(0) + 13} textAnchor="middle" className={f.tMuted}>{minus(v)}</text>
            <text x={X(0) - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{minus(v)}</text>
          </g>)}
          {seg && <line x1={X(seg[0][0])} y1={Y(seg[0][1])} x2={X(seg[1][0])} y2={Y(seg[1][1])} className={f.sAccent} strokeWidth={2.5} />}
          {!noLine && !onIt && <line x1={X(x0)} y1={Y(y0)} x2={X(hx)} y2={Y(hy)} className={`${f.sOk} ${f.dash}`} strokeWidth={2} clipPath={`url(#${clip})`} />}
          {!noLine && !onIt && hIn && <>
            <circle cx={X(hx)} cy={Y(hy)} r={4} className={f.fOk} />
            <text x={hl[0]} y={hl[1]} textAnchor="middle" className={f.tOk}>H</text>
          </>}
          <g data-grip="p" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={LO} aria-valuemax={HI} aria-valuenow={x0}
            aria-valuetext={`P(${minus(x0)}, ${minus(y0)})`} onKeyDown={onKey}>
            <circle cx={X(x0)} cy={Y(y0)} r={22} fill="transparent" />
            <circle cx={X(x0)} cy={Y(y0)} r={7} className={f.fText} />
          </g>
          {/* P's label at its upper left, moved to the right near the left edge and below near the top. */}
          <text x={X(x0) + (x0 <= LO + 1 ? 10 : -10)} y={Y(y0) + (y0 >= HI - 1 ? 20 : -10)} textAnchor={x0 <= LO + 1 ? 'start' : 'end'} className={f.tText} fontWeight={700}>P</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{eqText(a, b, c)}</b>{t.sep}P({minus(x0)}, {minus(y0)})</span>
        {noLine ? <span className={f.warnLine}>{t.noLine}</span> : <>
          <span className={f.line}>|ax₀ + by₀ + c| = {Math.abs(value)}{t.sep}√(a² + b²) = √{den2}{dist!.whole ? ` = ${Math.sqrt(den2)}` : ''}</span>
          {onIt ? <span className={f.big}>{t.onLine}</span>
            : <span className={f.big}>{t.distance} = {dist!.whole ? `${dist!.exact} = ${fmt(dist!.value)}` : `${dist!.surd} = ${dist!.exact} ≈ ${fmt(dist!.value)}`}</span>}
          {!onIt && <span className={f.line}>{hIn ? `H(${fmt(hx)}, ${fmt(hy)})` : t.hOut}</span>}
          {!seg && <span className={f.warnLine}>{t.lineOut}</span>}
        </>}
      </p>
      <div className={`${f.row} ${f.strip}`}>
        {t.presets.map((label, i) => <button key={label} type="button" className={f.button} aria-pressed={current === i} onClick={() => load(i)}>{label}</button>)}
      </div>
      <details className={f.more}>
        <summary>{t.more}</summary>
        <DemoStepper label="a" valueText={minus(a)} min={-5} max={5} step={1} value={a} onChange={setA} />
        <DemoStepper label="b" valueText={minus(b)} min={-5} max={5} step={1} value={b} onChange={setB} />
        <DemoStepper label="c" valueText={minus(c)} min={-30} max={30} step={1} value={c} onChange={setC} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'distance': () => <Distance />,
};
