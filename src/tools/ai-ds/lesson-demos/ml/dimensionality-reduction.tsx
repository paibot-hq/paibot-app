import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { CLOUD, S, eigSym, mod180, projectedVariance, snapPhi } from './dimensionality-reduction-math';

// ml/dimensionality-reduction's demo. project-cloud (step 1): sixty points with covariance S = [[7, 2], [2, 4]] and a line
// through their centre at angle φ; each point drops a perpendicular onto the line. The projected variance wᵀSw is largest
// (λ₁ = 8) along the first principal component, and with the variance across the line it always makes tr S = 11.

const E = eigSym(S); // l1 = 8, l2 = 3, angle ≈ 26.57°
const RANGE = 9.5; // the view: −9.5 to 9.5 both ways

const JA = {
  title: '直線を回して、射影した分散がいちばん大きい向きを探す',
  aria: '点の雲と、中心を通る直線、各点から直線へ下ろした垂線と射影点',
  pc1: (l1: string) => `第1主成分：分散 = 最大固有値 λ₁ = ${l1}`,
  pc2: (l2: string) => `第2主成分：分散 = λ₂ = ${l2}（射影した分散がいちばん小さい向き）`,
  look: '直線を回して、射影した分散がいちばん大きくなる向きを探してください。',
  angle: '直線の角度', projected: '射影した分散', across: 'はみ出す分', acrossNote: '（直線に垂直な方向の分散）',
  total: '合計', always: '（= tr S、いつも同じ）', stepper: '角度 φ', toPc1: '主成分の向きへ', toPc2: '第2主成分へ',
  eig: (l1: string, l2: string) => `（固有値 ${l1} と ${l2}）。第1主成分の寄与率`,
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Rotate the line and find the direction where the projected variance is largest',
    aria: 'A cloud of points, a line through its center, and the perpendiculars from each point to the line with the projected points',
    pc1: (l1: string) => `First principal component: variance = largest eigenvalue λ₁ = ${l1}`,
    pc2: (l2: string) => `Second principal component: variance = λ₂ = ${l2} (the direction where the projected variance is smallest)`,
    look: 'Rotate the line and find the direction where the projected variance is largest.',
    angle: 'Angle of the line', projected: 'Projected variance', across: 'Sticking out', acrossNote: ' (variance perpendicular to the line) ',
    total: 'Total', always: ' (= tr S, always the same)', stepper: 'Angle φ', toPc1: 'Go to the principal component', toPc2: 'Go to the second principal component',
    eig: (l1: string, l2: string) => ` (eigenvalues ${l1} and ${l2}). Explained variance ratio of the first principal component`,
  },
  zh: {
    title: '转动直线，找出投影后方差最大的方向',
    aria: '点云、穿过中心的直线，以及从各点向直线作的垂线和投影点',
    pc1: (l1: string) => `第 1 主成分：方差 = 最大特征值 λ₁ = ${l1}`,
    pc2: (l2: string) => `第 2 主成分：方差 = λ₂ = ${l2}（投影后方差最小的方向）`,
    look: '请转动直线，找出投影后方差最大的方向。',
    angle: '直线的角度', projected: '投影后的方差', across: '偏离的部分', acrossNote: '（垂直于直线方向的方差）',
    total: '合计', always: '（= tr S，始终不变）', stepper: '角度 φ', toPc1: '转到主成分方向', toPc2: '转到第 2 主成分',
    eig: (l1: string, l2: string) => `（特征值 ${l1} 和 ${l2}）。第 1 主成分的贡献率`,
  },
};

function ProjectCloud() {
  const tx = T[useLang()];
  const [raw, setRaw] = useState(90); // where the slider or the finger is
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(220, Math.min(width, 420));
  const snapped = snapPhi(raw);
  const phi = snapped.phi;
  const v = projectedVariance(phi);
  const sc = (size / 2 - 8) / RANGE, cx = size / 2, cy = size / 2;
  const X = (x: number) => cx + x * sc, Y = (y: number) => cy - y * sc;
  const t = phi * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t);
  const reach = RANGE * 0.92;

  // Turning the line by the dot at either end (follows the finger; the angle is the same from both ends, mod 180°).
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    dragging.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current !== event.pointerId) return;
    event.preventDefault();
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (size / rect.width) - cx, y = -((event.clientY - rect.top) * (size / rect.height) - cy);
    if (Math.hypot(x, y) < 6) return;
    setRaw(Math.round(mod180(Math.atan2(y, x) * 180 / Math.PI) * 2) / 2);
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

  // − and ＋ go to the next 0.5° that does not snap back onto the direction it is on.
  const stepFrom = (dir: number) => {
    if (!dir) return raw;
    let next = dir > 0 ? Math.floor(phi * 2 + 1e-9) / 2 + 0.5 : Math.ceil(phi * 2 - 1e-9) / 2 - 0.5;
    while (snapped.on !== null && snapPhi(next).on === snapped.on && next > 0 && next < 180) next += dir * 0.5;
    return Math.min(180, Math.max(0, next));
  };

  let status: string, tone: 'ok' | undefined;
  if (snapped.on === 1) { status = tx.pc1(fmt(E.l1, 0)); tone = 'ok'; }
  else if (snapped.on === 2) status = tx.pc2(fmt(E.l2, 0));
  else status = tx.look;
  const lineClass = snapped.on === 1 ? f.sOk : f.sAccent;
  const phiText = Math.abs(phi * 2 - Math.round(phi * 2)) < 1e-9 ? fmt(phi, 1) : fmt(phi, 2);

  return (
    <DemoCard title={tx.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={tx.aria}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <line x1={0} y1={cy} x2={size} y2={cy} className={f.sLine} />
          <line x1={cx} y1={0} x2={cx} y2={size} className={f.sLine} />
          {CLOUD.map(([x, y], i) => {
            const k = x * ux + y * uy;
            return <line key={`p${i}`} x1={X(x)} y1={Y(y)} x2={X(k * ux)} y2={Y(k * uy)} className={f.sMuted} strokeWidth={0.7} strokeOpacity={0.7} />;
          })}
          <line x1={X(-reach * ux)} y1={Y(-reach * uy)} x2={X(reach * ux)} y2={Y(reach * uy)} className={lineClass} strokeWidth={2.5} />
          {CLOUD.map(([x, y], i) => <circle key={`c${i}`} cx={X(x)} cy={Y(y)} r={3} className={f.fText} fillOpacity={0.75} />)}
          {CLOUD.map(([x, y], i) => {
            const k = x * ux + y * uy;
            return <circle key={`q${i}`} cx={X(k * ux)} cy={Y(k * uy)} r={2.4} className={snapped.on === 1 ? f.fOk : f.fAccent} />;
          })}
          <g ref={gripRef} data-grip="" className={f.grip}>
            {[1, -1].map(e => <g key={e}>
              <circle cx={X(e * reach * ux)} cy={Y(e * reach * uy)} r={22} fill="transparent" />
              <circle cx={X(e * reach * ux)} cy={Y(e * reach * uy)} r={8} className={snapped.on === 1 ? f.fOk : f.fAccent} />
            </g>)}
          </g>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{tx.angle}</b> φ = {phiText}°</span>
        <span className={f.big}>{tx.projected} = {v.along.toFixed(3)}</span>
        <span className={f.line}><b>{tx.across}</b>{tx.acrossNote}= {v.across.toFixed(3)}</span>
        <span className={f.line}><b>{tx.total}</b> = {v.total.toFixed(3)}{tx.always}</span>
      </p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <DemoStepper label={tx.stepper} valueText={`${phiText}°`} min={0} max={180} step={0.5} value={raw} onChange={(x, from) => setRaw(from === 'button' ? stepFrom(Math.sign(x - raw)) : Math.min(180, Math.max(0, x)))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={snapped.on === 1} onClick={() => setRaw(E.angle)}>{tx.toPc1}</button>
        <button type="button" className={f.button} aria-pressed={snapped.on === 2} onClick={() => setRaw(mod180(E.angle + 90))}>{tx.toPc2}</button>
      </div>
      <p className={f.readout}>S = [[7, 2], [2, 4]]{tx.eig(fmt(E.l1, 0), fmt(E.l2, 0))} λ₁/(λ₁ + λ₂) = {fmt(E.l1, 0)}/{fmt(E.l1 + E.l2, 0)} ≈ {fmt(E.l1 / (E.l1 + E.l2), 3)}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'project-cloud': () => <ProjectCloud />,
};
