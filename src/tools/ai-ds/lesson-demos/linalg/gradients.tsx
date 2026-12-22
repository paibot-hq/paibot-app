import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { MIN, RANGE, START, clipSegment, eta, grad, isZero, loss, run, step, type W } from './gradients-math';

// linalg/gradients' demos. contour-steps (step 2): the contours of L(w₁, w₂) = (w₁ − 3)² + 2(w₂ + 1)², the current point
// (dragged by its 22px grip only), an arrow to where one step of gradient descent goes (−η∇L, cut at the figure's edge), the
// path so far, and "1歩進む" / "10歩進む" / "最初から". η is the integer k (1-12) times 0.05, so that η = 0.5 is k = 10 exactly.

const PRESETS = [
  { label: { ja: 'ゆっくり η = 0.1', en: 'Slow η = 0.1', zh: '缓慢 η = 0.1' }, k: 2 },
  { label: { ja: 'ジグザグ η = 0.45', en: 'Zigzag η = 0.45', zh: '之字形 η = 0.45' }, k: 9 },
  { label: { ja: '発散 η = 0.55', en: 'Diverge η = 0.55', zh: '发散 η = 0.55' }, k: 11 },
] satisfies { label: Record<Lang, string>; k: number }[];
const LEVELS = [0.25, 1, 2.5, 5, 10, 20, 40, 70];

const T_JA = {
  title: '学習率 η を変えて、1歩ずつ坂を下る',
  sep: '　', aria: '損失 L の等高線と、勾配降下法の道すじ',
  outside: (off: string, rest: string) => `点は図の外にあります（${off}）。${rest}`,
  willDiverge: 'このまま進めると発散します', bounceHalf: 'η = 0.5 では同じ幅で行ったり来たりします',
  divergedAt: (t: number) => `${t} 歩目で発散しました（この関数では η < 0.5 が必要です）`,
  diverged: '発散しました（この関数では η < 0.5 が必要です）',
  zero: '勾配が 0：ここが最小点です', almost: '最小点にほぼ着きました', bounce: 'w₂ が同じ幅で行ったり来たりしています',
  one: '1歩進む', ten: '10歩進む', reset: '最初から', stepper: '学習率 η',
  note: '丸をつかむと、点を動かして別の場所から始められます。赤い線がたどった道、緑の × が最小点 (3, −1) です。',
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    title: 'Change the learning rate η and walk down the slope 1 step at a time',
    sep: '\u2003', aria: 'Contours of the loss L and the path of gradient descent',
    outside: (off: string, rest: string) => `The point is outside the figure (${off}).${rest ? ` ${rest}` : ''}`,
    willDiverge: 'Keep going and it will diverge', bounceHalf: 'At η = 0.5 it bounces back and forth by the same amount',
    divergedAt: (t: number) => `Diverged at step ${t} (this function needs η < 0.5)`,
    diverged: 'Diverged (this function needs η < 0.5)',
    zero: 'The gradient is 0: this is the minimum', almost: 'Almost at the minimum', bounce: 'w₂ is bouncing back and forth by the same amount',
    one: 'Take 1 step', ten: 'Take 10 steps', reset: 'Start over', stepper: 'Learning rate η',
    note: 'Grab the dot to move the point and start from somewhere else. The red line is the path taken; the green × is the minimum (3, −1).',
  },
  zh: {
    title: '改变学习率 η，一步一步走下坡',
    sep: '　', aria: '损失 L 的等高线与梯度下降法的路径',
    outside: (off: string, rest: string) => `点在图外（${off}）。${rest}`,
    willDiverge: '继续前进就会发散', bounceHalf: 'η = 0.5 时会以相同的幅度来回摆动',
    divergedAt: (t: number) => `在第 ${t} 步发散了（这个函数需要 η < 0.5）`,
    diverged: '发散了（这个函数需要 η < 0.5）',
    zero: '梯度为 0：这里就是最小点', almost: '几乎到达最小点', bounce: 'w₂ 正以相同的幅度来回摆动',
    one: '前进一步', ten: '前进 10 步', reset: '从头开始', stepper: '学习率 η',
    note: '抓住圆点可以移动这个点，从别的位置开始。红线是走过的路径，绿色的 × 是最小点 (3, −1)。',
  },
};

function ContourSteps() {
  const lang = useLang(), t_ = T[lang];
  const [k, setK] = useState(2);
  const [path, setPath] = useState<W[]>([START]);
  const [t, setT] = useState(0);
  const [blown, setBlown] = useState<null | 'one' | 'ten'>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const clip = `clip${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const w = path[path.length - 1];
  const g = grad(w), L = loss(w), zero = isZero(g);

  // The plot: w₁ across (−2…8), w₂ up (−5…4), the same scale both ways.
  const pad = { l: 30, r: 8, t: 8, b: 26 };
  const plotW = Math.max(200, Math.min(width, 440)) - pad.l - pad.r;
  const sc = plotW / (RANGE.w1[1] - RANGE.w1[0]);
  const plotH = sc * (RANGE.w2[1] - RANGE.w2[0]);
  const W_ = plotW + pad.l + pad.r, H_ = plotH + pad.t + pad.b;
  const X = (a: number) => pad.l + (a - RANGE.w1[0]) * sc;
  const Y = (b: number) => pad.t + (RANGE.w2[1] - b) * sc;

  const reset = (from: W = START) => { setPath([from]); setT(0); setBlown(null); };
  const advance = (n: number) => {
    if (blown) return;
    const r = run(path, t, k, n);
    setPath(r.path); setT(r.t);
    if (r.diverged) setBlown(n > 1 ? 'ten' : 'one');
  };

  // Dragging the point (its grip only): the path starts again from where it is let go, at 0.1 steps.
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const toW = (event: ReactPointerEvent): W => {
    const rect = svgRef.current!.getBoundingClientRect();
    const k2 = W_ / (rect.width || W_);
    const x = (event.clientX - rect.left) * k2, y = (event.clientY - rect.top) * k2;
    const a = Math.min(RANGE.w1[1], Math.max(RANGE.w1[0], Math.round((RANGE.w1[0] + (x - pad.l) / sc) * 10) / 10));
    const b = Math.min(RANGE.w2[1], Math.max(RANGE.w2[0], Math.round((RANGE.w2[1] - (y - pad.t) / sc) * 10) / 10));
    return [a, b];
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    event.preventDefault();
    dragging.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current !== event.pointerId) return;
    event.preventDefault();
    reset(toW(event));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => { if (dragging.current === event.pointerId) dragging.current = null; };
  // The arrow: to the next point, cut at the plot's edge.
  const next = step(w, k);
  const inside = !blown && w[0] >= RANGE.w1[0] && w[0] <= RANGE.w1[1] && w[1] >= RANGE.w2[0] && w[1] <= RANGE.w2[1];
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, [inside]);

  const tip = clipSegment(w, next, RANGE.w1[0], RANGE.w1[1], RANGE.w2[0], RANGE.w2[1]);
  const ax1 = X(w[0]), ay1 = Y(w[1]), ax2 = X(tip[0]), ay2 = Y(tip[1]);
  const alen = Math.hypot(ax2 - ax1, ay2 - ay1);
  let arrow = null;
  if (!zero && inside && alen >= 2) {
    const ux = (ax2 - ax1) / alen, uy = (ay2 - ay1) / alen, hl = Math.min(10, alen * 0.45), hw = hl * 0.55, bx = ax2 - ux * hl, by = ay2 - uy * hl;
    arrow = <g>
      <line x1={ax1} y1={ay1} x2={bx} y2={by} className={f.sAccent} strokeWidth={2.5} strokeLinecap="round" />
      <polygon points={`${ax2},${ay2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={f.fAccent} />
    </g>;
  }

  // The point beyond the figure's edge (not yet judged diverged): a small triangle on the edge, pointing its way.
  let away = null;
  if (!blown && !inside) {
    const m = 9, px = X(w[0]), py = Y(w[1]);
    const ex = Math.min(pad.l + plotW - m, Math.max(pad.l + m, px)), ey = Math.min(pad.t + plotH - m, Math.max(pad.t + m, py));
    const len = Math.hypot(px - ex, py - ey) || 1, ux = (px - ex) / len, uy = (py - ey) / len;
    const tx = ex + ux * 7, ty = ey + uy * 7, bx = ex - ux * 5, by = ey - uy * 5;
    away = <polygon points={`${tx.toFixed(1)},${ty.toFixed(1)} ${(bx - uy * 6).toFixed(1)},${(by + ux * 6).toFixed(1)} ${(bx + uy * 6).toFixed(1)},${(by - ux * 6).toFixed(1)}`}
      className={f.fText} />;
  }

  let status = '', tone: 'ok' | 'warn' | undefined;
  if (!blown && !inside) {
    const off = w[1] < RANGE.w2[0] || w[1] > RANGE.w2[1] ? `w₂ = ${fmt(w[1])}` : `w₁ = ${fmt(w[0])}`;
    status = t_.outside(off, eta(k) > 0.5 ? t_.willDiverge : eta(k) === 0.5 ? t_.bounceHalf : '');
    tone = 'warn';
  } else if (blown) { status = blown === 'ten' ? t_.divergedAt(t) : t_.diverged; tone = 'warn'; }
  else if (zero) { status = t_.zero; tone = 'ok'; }
  else if (L < 0.001) { status = t_.almost; tone = 'ok'; }
  else if (k === 10 && Math.abs(w[1] + 1) > 0.001) { status = t_.bounce; tone = 'warn'; }

  const pts = path.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join(' ');
  return (
    <DemoCard title={t_.title}>
      <div className={f.readout} aria-live="polite">
        <div><b>t</b> = {t}{t_.sep}<b>w</b> = ({fmt(w[0])}, {fmt(w[1])}){t_.sep}<b>L</b> = {fmt(L, 3)}</div>
        <div><b>∇L</b> = (2(w₁ − 3), 4(w₂ + 1)) = ({fmt(g[0])}, {fmt(g[1])}){t_.sep}<b>η</b> = {fmt(eta(k))}</div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={W_} height={H_} viewBox={`0 0 ${W_} ${H_}`} role="img" aria-label={t_.aria}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <defs><clipPath id={clip}><rect x={pad.l} y={pad.t} width={plotW} height={plotH} /></clipPath></defs>
          <rect x={pad.l} y={pad.t} width={plotW} height={plotH} className={f.sLine} />
          {[-2, 0, 2, 4, 6, 8].map(a => <text key={`x${a}`} x={X(a)} y={H_ - 8} textAnchor="middle" className={f.tMuted}>{fmt(a, 0)}</text>)}
          {[-4, -2, 0, 2, 4].map(b => <text key={`y${b}`} x={pad.l - 5} y={Y(b) + 4} textAnchor="end" className={f.tMuted}>{fmt(b, 0)}</text>)}
          <text x={W_ - pad.r} y={H_ - 8} textAnchor="end" className={f.tText}>w₁</text>
          <text x={pad.l + 4} y={pad.t + 14} className={f.tText}>w₂</text>
          <g clipPath={`url(#${clip})`}>
            {LEVELS.map(c => <ellipse key={c} cx={X(MIN[0])} cy={Y(MIN[1])} rx={Math.sqrt(c) * sc} ry={Math.sqrt(c / 2) * sc} className={f.sMuted} strokeWidth={0.9} strokeOpacity={0.6} />)}
            <polyline points={pts} style={{ fill: 'none', stroke: 'var(--error)', strokeWidth: 1.8 }} strokeLinejoin="round" />
            {path.map(([a, b], i) => <circle key={i} cx={X(a)} cy={Y(b)} r={2.4} style={{ fill: 'var(--error)' }} />)}
            {arrow}
          </g>
          {away}
          <g className={f.sOk} strokeWidth={2.5}>
            <line x1={X(3) - 6} y1={Y(-1) - 6} x2={X(3) + 6} y2={Y(-1) + 6} />
            <line x1={X(3) - 6} y1={Y(-1) + 6} x2={X(3) + 6} y2={Y(-1) - 6} />
          </g>
          {inside && <g ref={gripRef} data-grip="" className={f.grip}>
            <circle cx={ax1} cy={ay1} r={22} fill="transparent" />
            <circle cx={ax1} cy={ay1} r={7} className={f.fText} />
          </g>}
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={!!blown} onClick={() => advance(1)}>{t_.one}</button>
        <button type="button" className={f.button} disabled={!!blown} onClick={() => advance(10)}>{t_.ten}</button>
        <button type="button" className={f.button} onClick={() => reset()}>{t_.reset}</button>
      </div>
      <DemoStepper label={t_.stepper} valueText={fmt(eta(k))} min={1} max={12} step={1} value={k} onChange={x => setK(Math.min(12, Math.max(1, Math.round(x))))} />
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.k} type="button" className={f.button} aria-pressed={k === p.k} onClick={() => { setK(p.k); reset(); }}>{p.label[lang]}</button>)}
      </div>
      <p className={f.readout}>{t_.note}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'contour-steps': () => <ContourSteps />,
};
