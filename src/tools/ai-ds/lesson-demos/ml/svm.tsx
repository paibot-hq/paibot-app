import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { B20_MAX, B20_MIN, NEG10, P10_MAX, P10_MIN, POS10, START_B20, bestBoundary20, clampB20, clampP10, margin, show20 } from './svm-math';

// ml/svm's demo. margin-line (step 0): a boundary on a number line between class −1 (circles at 1, 2) and class +1 (triangles
// at 5, 6). The band shows the margin; at its largest (x = 3.5) it turns green and the two nearest points are marked as support
// vectors. The points can be moved (folded away), and "最適な境界へ" puts the boundary halfway between the two nearest.

const X_LO = -1, X_HI = 8;

const JA = {
  title: '境界の縦線を動かして、マージンがいちばん広い位置を探す', aria: '数直線上の2つのクラスの点と、境界の縦線、マージンの帯',
  onPoint: '境界が点の上にあります', misclassified: '誤分類があります（境界の同じ側に両方のクラスの点があります）',
  best: (x: string, m: string) => `マージン最大（x = ${x}、マージン ${m}）`,
  leanLeft: '左のクラスの点に寄っています。', leanRight: '右のクラスの点に寄っています。', notBest: 'マージン最大ではありません。',
  sv1: 'サポート', sv2: 'ベクター', boundary: (x: string) => `境界 x = ${x}`,
  legend: '● クラス −1（丸）　▲ クラス +1（三角）', left: '左', leftNote: '（クラス −1 の最も近い点まで）', right: '右', rightNote: '（クラス +1 の最も近い点まで）',
  sep: '　', margin: 'マージン', position: '境界の位置', movePoints: '点を動かす',
  circle: (k: number) => `丸の点 ${k}`, triangle: (k: number) => `三角の点 ${k}`,
  noSolution: 'この並びでは点1つで分けられません（ハードマージンの解なし）',
  bestAt: (x: string) => `最適な境界：x = ${x}`, same: '（前と同じ）', changed: '（変わりました）',
  toBest: '最適な境界へ', reset: '最初に戻す',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Move the boundary line and find where the margin is widest', aria: 'Points of 2 classes on a number line, the boundary line and the margin band',
    onPoint: 'The boundary is on a point', misclassified: 'There are misclassified points (points of both classes are on the same side of the boundary)',
    best: (x: string, m: string) => `Largest margin (x = ${x}, margin ${m})`,
    leanLeft: 'It\'s leaning toward the left class\'s points.', leanRight: 'It\'s leaning toward the right class\'s points.', notBest: 'This isn\'t the largest margin.',
    sv1: 'Support', sv2: 'vector', boundary: (x: string) => `Boundary x = ${x}`,
    legend: '● Class −1 (circles)  ▲ Class +1 (triangles)', left: 'Left', leftNote: ' (to the nearest class −1 point) ', right: 'Right', rightNote: ' (to the nearest class +1 point) ',
    sep: '  ', margin: 'Margin', position: 'Boundary position', movePoints: 'Move the points',
    circle: (k: number) => `Circle ${k}`, triangle: (k: number) => `Triangle ${k}`,
    noSolution: 'No single point can split this arrangement (no hard-margin solution)',
    bestAt: (x: string) => `Best boundary: x = ${x}`, same: ' (same as before)', changed: ' (it moved)',
    toBest: 'Go to the best boundary', reset: 'Reset',
  },
  zh: {
    title: '移动边界的竖线，找出间隔最宽的位置', aria: '数轴上 2 个类别的点、边界的竖线和间隔带',
    onPoint: '边界在点上', misclassified: '有误分类（边界的同一侧有两个类别的点）',
    best: (x: string, m: string) => `间隔最大（x = ${x}，间隔 ${m}）`,
    leanLeft: '偏向左边类别的点。', leanRight: '偏向右边类别的点。', notBest: '间隔不是最大。',
    sv1: '支持', sv2: '向量', boundary: (x: string) => `边界 x = ${x}`,
    legend: '● 类别 −1（圆）　▲ 类别 +1（三角形）', left: '左', leftNote: '（到类别 −1 最近的点）', right: '右', rightNote: '（到类别 +1 最近的点）',
    sep: '　', margin: '间隔', position: '边界的位置', movePoints: '移动点',
    circle: (k: number) => `圆点 ${k}`, triangle: (k: number) => `三角形点 ${k}`,
    noSolution: '这种排列无法用 1 个点分开（没有硬间隔的解）',
    bestAt: (x: string) => `最优边界：x = ${x}`, same: '（与之前相同）', changed: '（变了）',
    toBest: '移到最优边界', reset: '恢复初始状态',
  },
};

function MarginLine() {
  const t = T[useLang()];
  const [neg, setNeg] = useState<number[]>([...NEG10]);
  const [pos, setPos] = useState<number[]>([...POS10]);
  const [b20, setB20] = useState(START_B20);
  const [previous, setPrevious] = useState<{ best: number | null } | null>(null); // the best boundary before the last move of a point
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 158; // room under the second line of 「サポートベクター」 (its baseline at 149)
  const g = { l: 14, r: 14 };
  const X = (v: number) => g.l + (v - X_LO) / (X_HI - X_LO) * (w - g.l - g.r);
  const axisY = 96;

  const m = margin(neg, pos, b20);
  const best = bestBoundary20(neg, pos);

  // Dragging the boundary's grip: it follows the finger, by 0.1.
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const toB20 = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    const v = X_LO + (x - g.l) / (w - g.l - g.r) * (X_HI - X_LO);
    return clampB20(Math.round(v * 10) * 2);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    dragging.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current !== event.pointerId) return;
    event.preventDefault();
    setB20(toB20(event));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current !== event.pointerId) return;
    dragging.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);

  const movePoint = (cls: 'neg' | 'pos', i: number, x: number) => {
    const list = cls === 'neg' ? neg : pos, v = clampP10(x * 10);
    if (list[i] === v) return;
    setPrevious({ best });
    const next = list.map((p, j) => j === i ? v : p);
    if (cls === 'neg') setNeg(next); else setPos(next);
  };
  const reset = () => { setNeg([...NEG10]); setPos([...POS10]); setB20(START_B20); setPrevious(null); };

  const bx = X(b20 / 20);
  const band = m.state === 'ok' && m.margin20 > 0 ? { x1: X((b20 - m.margin20) / 20), x2: X((b20 + m.margin20) / 20) } : null;
  let status: string, tone: 'ok' | 'warn' | undefined;
  if (m.state === 'onPoint') { status = t.onPoint; tone = 'warn'; }
  else if (m.state === 'misclassified') { status = t.misclassified; tone = 'warn'; }
  else if (m.best) { status = t.best(show20(b20), show20(m.margin20)); tone = 'ok'; }
  else status = m.left20 < m.right20 ? t.leanLeft : m.left20 > m.right20 ? t.leanRight : t.notBest;

  const ticks: number[] = [];
  for (let k = 0; k <= 7; k++) ticks.push(k);
  const sv = (cls: 'neg' | 'pos', i: number) => m.best && m.supports[cls].includes(i);

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {band && <rect x={band.x1} y={30} width={band.x2 - band.x1} height={axisY - 30 + 12}
            fill={m.best ? 'var(--success)' : 'var(--accent)'} fillOpacity={m.best ? 0.22 : 0.12} />}
          <line x1={g.l} x2={w - g.r} y1={axisY} y2={axisY} className={f.sMuted} />
          {ticks.map(k => <g key={k}>
            <line x1={X(k)} x2={X(k)} y1={axisY - 4} y2={axisY + 4} className={f.sMuted} />
            <text x={X(k)} y={axisY + 20} textAnchor="middle" className={f.tMuted}>{k}</text>
          </g>)}
          {neg.map((p, i) => <g key={`n${i}`}>
            {sv('neg', i) && <circle cx={X(p / 10)} cy={axisY - 14} r={13} className={f.sOk} strokeWidth={2.5} />}
            <circle cx={X(p / 10)} cy={axisY - 14} r={8} className={f.fAccent} />
          </g>)}
          {pos.map((p, i) => {
            const cx = X(p / 10), cy = axisY - 14;
            return <g key={`p${i}`}>
              {sv('pos', i) && <circle cx={cx} cy={cy} r={13} className={f.sOk} strokeWidth={2.5} />}
              <polygon points={`${cx},${cy - 9} ${cx - 8.5},${cy + 6} ${cx + 8.5},${cy + 6}`} className={f.fText} />
            </g>;
          })}
          {m.best && [...m.supports.neg.map(i => neg[i]), ...m.supports.pos.map(i => pos[i])]
            .filter((p, i, all) => all.indexOf(p) === i)
            .map(p => <text key={`sv${p}`} x={X(p / 10)} y={axisY + 38} textAnchor="middle" className={f.tOk}>
              <tspan x={X(p / 10)}>{t.sv1}</tspan><tspan x={X(p / 10)} dy={15}>{t.sv2}</tspan>
            </text>)}
          <line x1={bx} x2={bx} y1={18} y2={axisY + 8} className={m.best ? f.sOk : m.state === 'ok' ? f.sText : f.sError} strokeWidth={2.5} />
          <text x={Math.min(w - 40, Math.max(40, bx))} y={12} textAnchor="middle" className={f.tText}>{t.boundary(show20(b20))}</text>
          <g ref={gripRef} data-grip="" className={f.grip}>
            <rect x={bx - 22} y={14} width={44} height={axisY - 2} fill="transparent" />
            <circle cx={bx} cy={22} r={6} className={f.fText} />
          </g>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.legend}</span>
        <span className={f.line}><b>{t.left}</b>{t.leftNote}= {show20(m.left20)}{t.sep}<b>{t.right}</b>{t.rightNote}= {show20(m.right20)}</span>
        <span className={f.big}>{t.margin} = {m.state === 'misclassified' ? '—' : show20(m.margin20)}</span>
      </p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <DemoStepper label={t.position} valueText={show20(b20)} min={B20_MIN / 20} max={B20_MAX / 20} step={0.1} value={b20 / 20}
        onChange={x => setB20(clampB20(Math.round(x * 10) * 2))} />
      <details className={f.more}>
        <summary>{t.movePoints}</summary>
        {neg.map((p, i) => <DemoStepper key={`n${i}`} label={t.circle(i + 1)} valueText={show20(2 * p)} min={P10_MIN / 10} max={P10_MAX / 10}
          step={0.1} value={p / 10} onChange={x => movePoint('neg', i, x)} />)}
        {pos.map((p, i) => <DemoStepper key={`p${i}`} label={t.triangle(i + 1)} valueText={show20(2 * p)} min={P10_MIN / 10} max={P10_MAX / 10}
          step={0.1} value={p / 10} onChange={x => movePoint('pos', i, x)} />)}
        <p className={f.readout} aria-live="polite">
          {best === null ? t.noSolution
            : `${t.bestAt(show20(best))}${previous ? (previous.best === best ? t.same : t.changed) : ''}`}
        </p>
        <div className={f.row}>
          <button type="button" className={f.button} disabled={best === null} onClick={() => best !== null && setB20(best)}>{t.toBest}</button>
        </div>
      </details>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={reset}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'margin-line': () => <MarginLine />,
};
