import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { A_POINT, B_POINT, RHO_MAX, clampRho, correlate, ellipsePoint, euclid, mahalanobis, normalPairs } from './distances-math';

// linalg/distances' demos. mahalanobis-ellipse (step 4): a cloud of 200 points with correlation ρ (the same pairs, moved
// with ρ), the Mahalanobis distance 1, 2, 3 ellipses, fixed points A (along the cloud) and B (across it), and a point P
// dragged by its grip; the Euclidean and Mahalanobis distances of all three right above the figure.

const PAIRS = normalPairs(200);
const RANGE = 4;
const PRESETS = [
  { label: { ja: '無相関（Σ = I）', en: 'No correlation (Σ = I)', zh: '无相关（Σ = I）' }, rho: 0 },
  { label: { ja: '相関 0.8', en: 'Correlation 0.8', zh: '相关 0.8' }, rho: 0.8 },
  { label: { ja: '相関 −0.8', en: 'Correlation −0.8', zh: '相关 −0.8' }, rho: -0.8 },
] satisfies { label: Record<Lang, string>; rho: number }[];

const T_JA = {
  title: '相関を変えて、A と B のどちらが外れているか比べる',
  euclid: 'ユークリッド', mahal: 'マハラノビス',
  aria: (r: string) => `相関 ${r} の点の雲と、マハラノビス距離 1・2・3 の楕円`,
  zero: 'ρ = 0：楕円が円と一致し、2つの距離が等しくなります。',
  rho: (r: string) => `ρ = ${r}：雲の伸びる向きへのずれは小さく、横切る向きへのずれは大きく数えます。`,
  stepper: '相関 ρ', circles: 'ユークリッド距離の円も表示',
  note: '青い楕円はマハラノビス距離 1・2・3、点線の円はユークリッド距離 1・2・3 です。丸をつかむと P を動かせます。|ρ| は 0.9 までにしています（|ρ| = 1 では共分散行列に逆行列がなく、マハラノビス距離が定義できません）。',
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    title: 'Change the correlation and compare: is A or B more out of place?',
    euclid: 'Euclidean', mahal: 'Mahalanobis',
    aria: (r: string) => `A cloud of points with correlation ${r}, and the ellipses at Mahalanobis distance 1, 2, 3`,
    zero: 'ρ = 0: the ellipses match the circles, and the 2 distances are equal.',
    rho: (r: string) => `ρ = ${r}: a shift along the direction the cloud stretches counts as small, a shift across it as large.`,
    stepper: 'Correlation ρ', circles: 'Also show the Euclidean distance circles',
    note: 'The blue ellipses are Mahalanobis distance 1, 2, 3; the dotted circles are Euclidean distance 1, 2, 3. Grab the dot to move P. |ρ| goes up to 0.9 (at |ρ| = 1 the covariance matrix has no inverse, and the Mahalanobis distance is not defined).',
  },
  zh: {
    title: '改变相关性，比较 A 和 B 哪个更偏离',
    euclid: '欧氏', mahal: '马氏',
    aria: (r: string) => `相关为 ${r} 的点云，以及马氏距离为 1、2、3 的椭圆`,
    zero: 'ρ = 0：椭圆与圆重合，2 种距离相等。',
    rho: (r: string) => `ρ = ${r}：沿数据云伸展方向的偏离算得小，横穿数据云方向的偏离算得大。`,
    stepper: '相关 ρ', circles: '同时显示欧氏距离的圆',
    note: '蓝色椭圆是马氏距离 1、2、3，虚线圆是欧氏距离 1、2、3。抓住圆点可以移动 P。|ρ| 最大取到 0.9（|ρ| = 1 时协方差矩阵没有逆矩阵，马氏距离无法定义）。',
  },
};

function MahalanobisEllipse() {
  const lang = useLang(), t = T[lang];
  const [rho, setRho] = useState(0.8);
  const [P, setP] = useState<[number, number]>([2, 0]);
  const [circles, setCircles] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(200, Math.min(width, 440));
  const sc = (size / 2 - 8) / RANGE, c0 = size / 2;
  const X = (x: number) => c0 + x * sc, Y = (y: number) => c0 - y * sc;

  // P follows its grip (a tap or a move elsewhere on the figure changes nothing; the page scrolls).
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    event.preventDefault();
    dragging.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging.current !== event.pointerId) return;
    event.preventDefault();
    const rect = svgRef.current!.getBoundingClientRect(), k = size / (rect.width || size);
    const lim = (v: number) => Math.min(RANGE, Math.max(-RANGE, Math.round(v * 10) / 10));
    setP([lim(((event.clientX - rect.left) * k - c0) / sc), lim((c0 - (event.clientY - rect.top) * k) / sc)]);
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => { if (dragging.current === event.pointerId) dragging.current = null; };
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);

  const ellipse = (c: number) => {
    let d = '';
    for (let i = 0; i <= 96; i++) {
      const [x, y] = ellipsePoint(c, rho, i / 96 * 2 * Math.PI);
      d += `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`;
    }
    return `${d}Z`;
  };
  const rows = [['A', A_POINT], ['B', B_POINT], ['P', P]] as const;
  const zero = Math.abs(rho) < 1e-9;

  return (
    <DemoCard title={t.title}>
      <div className={f.readout} aria-live="polite" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', columnGap: '.8rem' }}>
        <span /><span>{t.euclid}</span><span>{t.mahal}</span>
        {rows.map(([name, [x, y]]) => <span key={name} style={{ display: 'contents' }}>
          <span><b>{name}</b> ({fmt(x, 1)}, {fmt(y, 1)})</span>
          <span><b>{fmt(euclid(x, y))}</b></span>
          <span><b>{fmt(mahalanobis(x, y, rho))}</b></span>
        </span>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t.aria(fmt(rho))}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {[-4, -2, 2, 4].map(v => <g key={v}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={size} className={f.sLine} />
            <line x1={0} y1={Y(v)} x2={size} y2={Y(v)} className={f.sLine} />
            <text x={X(v) + 3} y={Y(0) + 14} className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={0} y1={Y(0)} x2={size} y2={Y(0)} className={f.sMuted} strokeWidth={0.8} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={size} className={f.sMuted} strokeWidth={0.8} />
          <g className={f.fMuted} fillOpacity={0.55}>
            {PAIRS.map((z, i) => { const [x, y] = correlate(z, rho); return Math.abs(x) <= RANGE && Math.abs(y) <= RANGE ? <circle key={i} cx={X(x).toFixed(1)} cy={Y(y).toFixed(1)} r={2.3} /> : null; })}
          </g>
          {circles && [1, 2, 3].map(c => <circle key={`c${c}`} cx={X(0)} cy={Y(0)} r={c * sc} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />)}
          {[1, 2, 3].map(c => <path key={c} d={ellipse(c)} className={f.sAccent} strokeWidth={1.8} />)}
          {[1, 2, 3].map(c => { const [x, y] = ellipsePoint(c, rho, Math.PI / 4 + (rho < 0 ? Math.PI / 2 : 0)); return <text key={`t${c}`} x={X(x) + 3} y={Y(y) - 3} className={f.tAccent}>{c}</text>; })}
          {([['A', A_POINT], ['B', B_POINT]] as const).map(([name, [x, y]]) => <g key={name}>
            <rect x={X(x) - 5} y={Y(y) - 5} width={10} height={10} style={{ fill: 'var(--error)' }} />
            <text x={X(x) + 8} y={Y(y) + (y > 0 ? -6 : 16)} className={f.tError}>{name}</text>
          </g>)}
          <g ref={gripRef} data-grip="" className={f.grip}>
            <circle cx={X(P[0])} cy={Y(P[1])} r={22} fill="transparent" />
            <circle cx={X(P[0])} cy={Y(P[1])} r={7} className={f.fText} />
            <text x={X(P[0]) + 10} y={Y(P[1]) - 9} className={f.tText}>P</text>
          </g>
        </svg>
      </div>
      <p className={f.status} data-tone={zero ? 'ok' : undefined} aria-live="polite">
        {zero ? t.zero : t.rho(fmt(rho))}
      </p>
      <DemoStepper label={t.stepper} valueText={fmt(rho)} min={-RHO_MAX} max={RHO_MAX} step={0.05} value={rho} onChange={x => setRho(clampRho(x))} />
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.rho} type="button" className={f.button} aria-pressed={Math.abs(rho - p.rho) < 1e-9} onClick={() => setRho(p.rho)}>{p.label[lang]}</button>)}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, cursor: 'pointer' }}>
        <input type="checkbox" checked={circles} onChange={event => setCircles(event.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} />
        {t.circles}
      </label>
      <p className={f.readout}>{t.note}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'mahalanobis-ellipse': () => <MahalanobisEllipse />,
};
