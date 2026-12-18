import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { NEAR_DEG, SNAP_DEG, basePoints, circDiff, cloud, covariance, eigTargets, eigen2, judge, lineAngle, mod, pcaEig, snapAngle, svd2, type Matrix2 } from './eigen-math';

// linalg/eigen's demos, from the approved sample page. eigen-circle: the unit circle, its image under A (an ellipse), v and
// Av; Av turns green when v lies on an eigenvector's line, and the stretch shown is the eigenvalue. "find" (step 1) is for
// looking for the eigenvectors (they are not drawn); "axes" (step 4) draws them with the ellipse's axes (the singular values).

interface Preset { label: Record<Lang, string>; m: Matrix2; angle: number }
const PRESETS = {
  start: { label: { ja: '最初の行列', en: 'First matrix', zh: '最初的矩阵' }, m: [1.5, 1, 0.5, 1], angle: 90 },
  symmetric: { label: { ja: '対称', en: 'Symmetric', zh: '对称' }, m: [2, 1, 1, 2], angle: 100 },
  rotate: { label: { ja: '90° 回転', en: '90° rotation', zh: '旋转 90°' }, m: [0, -1, 1, 0], angle: 30 },
  shear: { label: { ja: 'せん断', en: 'Shear', zh: '剪切' }, m: [1, 1, 0, 1], angle: 70 },
  flip: { label: { ja: '裏返し', en: 'Flip', zh: '翻转' }, m: [0, 1, 1, 0], angle: 20 },
  squash: { label: { ja: 'つぶす', en: 'Squash', zh: '压扁' }, m: [1, 2, 0.5, 1], angle: 60 },
} satisfies Record<string, Preset>;
const AXES_PRESETS = [PRESETS.symmetric, PRESETS.shear, PRESETS.flip, PRESETS.squash, PRESETS.start];

const T_JA = {
  aria: '単位円とその像の楕円、ベクトル v と Av の図',
  all: (l: string) => `どの向きでも同じ直線に乗ります（A = λI の形、λ = ${l}）。`,
  zeroExact: 'Av = 0 になりました。固有値 0 の固有ベクトルです。',
  zeroNear: 'Av がほぼ 0 になりました（固有値 0 の固有ベクトルの向き）。',
  aligned: (l: string, neg: boolean) => `同じ直線に乗りました。固有ベクトルです。倍率（固有値）λ = ${l}${neg ? '（逆向き）' : ''}`,
  offComplex: (deg: number) => `v の直線と Av のずれ：${deg}°（この行列には緑になる向きがありません）`,
  near: (deg: number) => `あと少し：固有ベクトルの向きまで ${deg}°`,
  off: (deg: number) => `v の直線と Av のずれ：${deg}°`,
  sep: '　', colon: '：', list: '、', eigs: '固有値',
  complex: (re: string, im: string) => `実数ではありません（${re} ± ${im}i）`,
  repeated: (l: string, all: boolean) => `${l}（重解）${all ? '。すべての向きが固有ベクトル' : '。固有ベクトルの向きは1本だけ'}`,
  radii: '楕円の半径（特異値）',
  round: '楕円が円のままなので、軸の向きは決まりません（どの向きも軸）。',
  symmetric: '対称なので、楕円の軸（青の線）は固有ベクトルの直線（緑の点線）に重なります。',
  notSymmetric: '対称でないので、楕円の軸と固有ベクトルの直線は一般に重なりません。',
  clipped: '楕円が大きいので、図には一部だけ表示しています。',
  avOut: 'Av は図の外まで伸びています（矢印は図の端で止めています）。',
  angle: '角度',
  findTitle: '丸をドラッグするか、図を横になぞって v を回す',
  stop: '止める', spin: 'ゆっくり一周', back: '最初の行列に戻す', rotate: '90° 回転にする',
  stuck: '見つからないとき', toEig: '固有ベクトルへ', toFirst: '1本目へ', toSecond: '2本目へ',
  axesTitle: 'ボタンで行列を切り替えて、楕円の軸と固有ベクトルを見比べる',
  entries: '行列の数字を変える', layout: 'a b ／ c d の並びは行列 A = [a b; c d] と同じです。',
  pcaTitle: 'いちばん伸びている向きを予想してから表示する',
  pcaAria: '点の雲と主成分の矢印', pc1: '第1', pc2: '第2',
  cov: '共分散行列 S', symm: '（対称）',
  pcaHint: '固有値と寄与率は「主成分を表示」で出ます。',
  equal: '広がりがどの向きも同じなので、主成分の向きは決まりません。',
  spreads: (big: string, small: string) => `（広がり ${big}² と ${small}²、その向きの分散）`,
  ratio: '第1主成分の寄与率',
  show: '主成分を表示', direction: '雲の向き', changeSpread: '広がりを変える', spread1: '広がり1', spread2: '広がり2',
  spreadNote: '広がり1 は「雲の向き」の方向、広がり2 はそれと直角の方向の標準偏差です。',
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    aria: 'The unit circle, its image (an ellipse), and the vectors v and Av',
    all: (l: string) => `Every direction stays on its own line (A has the form λI, λ = ${l}).`,
    zeroExact: 'Av = 0. This is an eigenvector with eigenvalue 0.',
    zeroNear: 'Av is almost 0 (the direction of an eigenvector with eigenvalue 0).',
    aligned: (l: string, neg: boolean) => `On the same line: an eigenvector. Scale factor (eigenvalue) λ = ${l}${neg ? ' (reversed)' : ''}`,
    offComplex: (deg: number) => `Angle between v's line and Av: ${deg}° (this matrix has no direction that turns green)`,
    near: (deg: number) => `Almost there: ${deg}° to an eigenvector's direction`,
    off: (deg: number) => `Angle between v's line and Av: ${deg}°`,
    sep: '\u2003', colon: ': ', list: ', ', eigs: 'Eigenvalues',
    complex: (re: string, im: string) => `Not real (${re} ± ${im}i)`,
    repeated: (l: string, all: boolean) => `${l} (repeated)${all ? '. Every direction is an eigenvector' : '. Only 1 eigenvector direction'}`,
    radii: 'Ellipse radii (singular values)',
    round: 'The ellipse is still a circle, so the axis directions are not determined (every direction is an axis).',
    symmetric: "It's symmetric, so the ellipse's axes (blue lines) lie on the eigenvector lines (green dotted lines).",
    notSymmetric: "It's not symmetric, so the ellipse's axes and the eigenvector lines generally don't coincide.",
    clipped: 'The ellipse is large, so only part of it is shown. ',
    avOut: 'Av reaches beyond the figure (the arrow stops at the edge).',
    angle: 'Angle',
    findTitle: 'Drag the dot, or swipe sideways across the figure, to turn v',
    stop: 'Stop', spin: 'Go round slowly', back: 'Back to the first matrix', rotate: 'Make it a 90° rotation',
    stuck: "If you can't find them", toEig: 'Go to the eigenvector', toFirst: 'Go to the 1st', toSecond: 'Go to the 2nd',
    axesTitle: "Switch matrices with the buttons and compare the ellipse's axes with the eigenvectors",
    entries: 'Change the matrix entries', layout: 'The order a b / c d is the same as in the matrix A = [a b; c d].',
    pcaTitle: 'Guess the direction it stretches most, then show it',
    pcaAria: 'A cloud of points and the principal component arrows', pc1: '1st', pc2: '2nd',
    cov: 'Covariance matrix S', symm: ' (symmetric)',
    pcaHint: 'The eigenvalues and the explained variance ratio appear when you tick "Show principal components."',
    equal: 'The spread is the same in every direction, so the principal component directions are not determined.',
    spreads: (big: string, small: string) => ` (spread ${big}² and ${small}²: the variance in each direction)`,
    ratio: 'Explained variance ratio of the 1st principal component',
    show: 'Show principal components', direction: 'Cloud direction', changeSpread: 'Change the spread', spread1: 'Spread 1', spread2: 'Spread 2',
    spreadNote: 'Spread 1 is the standard deviation along the "Cloud direction," spread 2 the one at right angles to it.',
  },
  zh: {
    aria: '单位圆及其像（椭圆），以及向量 v 与 Av 的图',
    all: (l: string) => `任何方向都落在同一条直线上（A 是 λI 的形式，λ = ${l}）。`,
    zeroExact: 'Av = 0。这是特征值为 0 的特征向量。',
    zeroNear: 'Av 几乎为 0（特征值为 0 的特征向量的方向）。',
    aligned: (l: string, neg: boolean) => `落在同一条直线上了，这是特征向量。倍率（特征值）λ = ${l}${neg ? '（反向）' : ''}`,
    offComplex: (deg: number) => `v 所在直线与 Av 的偏差：${deg}°（这个矩阵没有会变绿的方向）`,
    near: (deg: number) => `差一点：离特征向量的方向还有 ${deg}°`,
    off: (deg: number) => `v 所在直线与 Av 的偏差：${deg}°`,
    sep: '　', colon: '：', list: '，', eigs: '特征值',
    complex: (re: string, im: string) => `不是实数（${re} ± ${im}i）`,
    repeated: (l: string, all: boolean) => `${l}（重根）${all ? '。所有方向都是特征向量' : '。特征向量的方向只有 1 条'}`,
    radii: '椭圆的半径（奇异值）',
    round: '椭圆仍是圆，所以轴的方向不确定（任何方向都是轴）。',
    symmetric: '因为对称，椭圆的轴（蓝线）与特征向量所在的直线（绿色虚线）重合。',
    notSymmetric: '因为不对称，椭圆的轴与特征向量所在的直线一般不重合。',
    clipped: '椭圆太大，图中只显示了一部分。',
    avOut: 'Av 伸到了图外（箭头在图的边缘截断）。',
    angle: '角度',
    findTitle: '拖动圆点，或在图上横向滑动，来转动 v',
    stop: '停止', spin: '慢慢转一圈', back: '回到最初的矩阵', rotate: '旋转 90°',
    stuck: '找不到时', toEig: '转到特征向量', toFirst: '转到第 1 条', toSecond: '转到第 2 条',
    axesTitle: '用按钮切换矩阵，比较椭圆的轴与特征向量',
    entries: '修改矩阵中的数', layout: 'a b ／ c d 的排列与矩阵 A = [a b; c d] 相同。',
    pcaTitle: '先预测伸展得最长的方向，再显示出来',
    pcaAria: '点云与主成分的箭头', pc1: '第 1', pc2: '第 2',
    cov: '协方差矩阵 S', symm: '（对称）',
    pcaHint: '勾选“显示主成分”后，会显示特征值和贡献率。',
    equal: '各个方向的展开程度都相同，所以主成分的方向不确定。',
    spreads: (big: string, small: string) => `（展开程度 ${big}² 与 ${small}²，即该方向的方差）`,
    ratio: '第一主成分的贡献率',
    show: '显示主成分', direction: '点云的方向', changeSpread: '改变展开程度', spread1: '展开程度 1', spread2: '展开程度 2',
    spreadNote: '展开程度 1 是沿“点云的方向”的标准差，展开程度 2 是与之垂直方向的标准差。',
  },
};

const fmt1 = (x: number) => fmt(x, 1);

// An arrow from (x1, y1) to (x2, y2): its shaft stops where the head begins. Nothing when shorter than a pixel.
function Arrow({ x1, y1, x2, y2, tone }: { x1: number; y1: number; x2: number; y2: number; tone: 'text' | 'accent' | 'ok' }) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(12, length * 0.45), hw = hl * 0.5;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  const stroke = tone === 'text' ? f.sText : tone === 'ok' ? f.sOk : f.sAccent;
  const fill = tone === 'text' ? f.fText : tone === 'ok' ? f.fOk : f.fAccent;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={stroke} strokeWidth={tone === 'text' ? 2.5 : 3} strokeLinecap="round" />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={fill} />
  </>;
}

function EigenCircle({ variant }: { variant: 'find' | 'axes' }) {
  const lang = useLang(), t_ = T[lang];
  const first = variant === 'find' ? PRESETS.start : PRESETS.symmetric;
  const [m, setM] = useState<Matrix2>(first.m);
  const [raw, setRaw] = useState(first.angle); // where the slider and the finger are
  const [th, setTh] = useState(first.angle); // the angle drawn: raw, or snapped onto an eigenvector
  const [rotated, setRotated] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const reducedMotion = useReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(200, Math.min(width, 440));

  // The latest values for the pointer and animation handlers.
  const now = useRef({ m, raw, th });
  now.current = { m, raw, th };
  const setAngle = (x: number, snap: boolean, matrix: Matrix2 = now.current.m) => {
    const r = mod(x, 360);
    setRaw(r);
    setTh(snap ? snapAngle(matrix, r, SNAP_DEG) : r);
  };
  const load = (preset: Preset) => { setSpinning(false); setM(preset.m); setAngle(preset.angle, false, preset.m); };

  // Turning v: grab its dot (follows the finger), or scrub sideways anywhere else on the figure (2px a degree). A tap
  // changes nothing; a vertical move is left to the page's scrolling.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ mode: 'handle' | 'maybe' | 'scrub' | null; id: number; x: number; y: number; start: number }>({ mode: null, id: 0, x: 0, y: 0, start: 0 });
  const pointerAngle = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (size / rect.width) - size / 2;
    const y = -((event.clientY - rect.top) * (size / rect.height) - size / 2);
    return Math.hypot(x, y) < 4 ? null : Math.atan2(y, x) * 180 / Math.PI;
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const onHandle = (event.target as Element).closest?.('[data-grip]');
    drag.current = { mode: onHandle ? 'handle' : 'maybe', id: event.pointerId, x: event.clientX, y: event.clientY, start: now.current.raw };
    if (onHandle) {
      setSpinning(false);
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
      event.preventDefault();
    }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d.mode || event.pointerId !== d.id) return;
    if (d.mode === 'maybe') {
      const dx = event.clientX - d.x, dy = event.clientY - d.y;
      if (Math.abs(dx) > 10 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        setSpinning(false);
        drag.current = { ...d, mode: 'scrub', x: event.clientX, start: now.current.raw };
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
      } else if (Math.abs(dy) > 10) {
        drag.current = { ...d, mode: null };
      }
      return;
    }
    event.preventDefault();
    if (d.mode === 'handle') {
      const t = pointerAngle(event);
      if (t !== null) setAngle(Math.round(t * 2) / 2, true);
    } else {
      setAngle(d.start + (event.clientX - d.x) * 0.5, true);
    }
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerId !== drag.current.id) return;
    drag.current = { ...drag.current, mode: null };
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  // iOS starts scrolling on touchstart unless it is stopped there, which React's passive listener cannot do.
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);

  // "ゆっくり一周": once round, 45°/s, slower (12°/s) near an eigenvector, stopping on it for 0.9 s.
  useEffect(() => {
    if (!spinning || reducedMotion) return;
    let raf = 0, last = performance.now(), done = 0, pauseUntil = 0;
    const frame = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      if (time >= pauseUntil) {
        const { m: matrix, th: angle } = now.current;
        const targets = eigTargets(matrix);
        let step = (targets.some(t => circDiff(angle, t) < 12) ? 12 : 45) * dt;
        let hit: number | null = null;
        for (const t of targets) {
          const ahead = mod(t - angle, 360);
          if (ahead > 1e-9 && ahead <= step && (hit === null || ahead < mod(hit - angle, 360))) hit = t;
        }
        if (hit !== null) { step = mod(hit - angle, 360); pauseUntil = time + 900; }
        done += step;
        setAngle(hit ?? angle + step, false, matrix);
      }
      if (done >= 360) { setSpinning(false); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [spinning, reducedMotion]);

  const [a, b, c, d] = m;
  const sv = svd2(m), j = judge(m, th), e = j.e;
  // The view keeps the unit circle at 40px or more; a larger ellipse is cut, said under the figure.
  const R = Math.min(Math.max(1.6, 1.15 * Math.max(sv.s1, 1)), (size / 2 - 10) / 40);
  const clipped = sv.s1 > R;
  const sc = (size / 2 - 10) / R, cx = size / 2, cy = size / 2;
  const X = (x: number) => cx + x * sc, Y = (y: number) => cy - y * sc;
  const grid: number[] = [];
  const gridStep = R > 6 ? 2 : 1;
  for (let k = -Math.floor(R); k <= Math.floor(R); k += 1) if (k !== 0 && k % gridStep === 0) grid.push(k);
  let ellipse = '';
  for (let i = 0; i <= 120; i++) {
    const t = i / 120 * 2 * Math.PI, x = Math.cos(t), y = Math.sin(t);
    ellipse += `${i ? 'L' : 'M'}${X(a * x + b * y).toFixed(1)} ${Y(c * x + d * y).toFixed(1)}`;
  }
  const rad = th * Math.PI / 180, vx = Math.cos(rad), vy = Math.sin(rad);
  const ax = a * vx + b * vy, ay = c * vx + d * vy, avLength = Math.hypot(ax, ay);
  // Av longer than the figure stops 6px short of its edge.
  const kOut = Math.min(1, ((size / 2 - 6) / sc) / Math.max(Math.abs(ax), Math.abs(ay), 1e-12));
  const avOut = kOut < 1, tx = ax * kOut, ty = ay * kOut;
  // On the line and no longer than v, Av is drawn over v so that v does not hide it.
  const avOnTop = j.aligned && avLength <= 1 + 1e-9;
  const av = <Arrow key="av" x1={cx} y1={cy} x2={X(tx)} y2={Y(ty)} tone={j.aligned ? 'ok' : 'accent'} />;
  const v = <Arrow key="v" x1={cx} y1={cy} x2={X(vx)} y2={Y(vy)} tone="text" />;
  const clampX = (x: number) => Math.min(size - 22, Math.max(2, x)), clampY = (y: number) => Math.min(size - 4, Math.max(14, y));
  const offLine = avLength < 1e-12 ? 0 : Math.asin(Math.min(1, Math.abs(vx * ay - vy * ax) / avLength)) * 180 / Math.PI;

  let status: string, ok = false;
  if (e.all) { status = t_.all(fmt(e.l1!)); ok = true; }
  else if (j.aligned && Math.abs(j.lam!) < 1e-9) {
    // Says Av = 0 only when the numbers under the figure read (0.00, 0.00).
    status = fmt(ax) === '0.00' && fmt(ay) === '0.00' ? t_.zeroExact : t_.zeroNear;
    ok = true;
  } else if (j.aligned) { status = t_.aligned(fmt(j.lam!), j.lam! < 0); ok = true; }
  else if (e.kind === 'complex') status = t_.offComplex(Math.round(offLine));
  else if (j.diff !== null && j.diff <= NEAR_DEG) status = t_.near(Math.max(1, Math.round(j.diff)));
  else status = t_.off(Math.round(offLine));

  const goTo = (index: number) => {
    const vec = eigen2(m).vecs?.[index];
    if (!vec) return;
    setSpinning(false);
    setAngle(lineAngle(vec), false);
  };
  const vecCount = e.vecs?.length ?? 0;
  const symmetric = Math.abs(b - c) < 1e-9;

  const figure = <div ref={wrapRef} className={f.svgWrap}>
    <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t_.aria}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      {grid.map(k => <g key={k}>
        <line x1={X(k)} y1={0} x2={X(k)} y2={size} className={f.sLine} />
        <line x1={0} y1={Y(k)} x2={size} y2={Y(k)} className={f.sLine} />
      </g>)}
      <line x1={0} y1={cy} x2={size} y2={cy} className={f.sMuted} strokeWidth={0.8} />
      <line x1={cx} y1={0} x2={cx} y2={size} className={f.sMuted} strokeWidth={0.8} />
      <path d={`${ellipse}Z`} className={f.fSoft} />
      <path d={`${ellipse}Z`} className={f.sAccent} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={sc} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />
      {variant === 'axes' && e.vecs?.map((vec, i) => vec && <line key={`eig${i}`} x1={X(-R * 1.5 * vec[0])} y1={Y(-R * 1.5 * vec[1])}
        x2={X(R * 1.5 * vec[0])} y2={Y(R * 1.5 * vec[1])} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} />)}
      {/* The ellipse's axes, unless it is a circle (then any direction is an axis). */}
      {variant === 'axes' && !sv.round && ([[sv.u1, sv.s1, 'σ₁'], [sv.u2, sv.s2, 'σ₂']] as const).map(([u, s, name]) => <g key={name}>
        <line x1={X(-s * u[0])} y1={Y(-s * u[1])} x2={X(s * u[0])} y2={Y(s * u[1])} className={f.sAccent} strokeWidth={2.5} strokeOpacity={0.55} />
        {s > 0.15 && s < R && <text x={X(s * u[0] * 1.02) + 4} y={Y(s * u[1] * 1.02) - 4} className={f.tAccent}>{name}</text>}
      </g>)}
      {avOnTop ? [v, av] : [av, v]}
      <text x={clampX(X(tx) + 6)} y={clampY(Y(ty) - 6)} className={j.aligned ? f.tOk : f.tAccent}>Av</text>
      <text x={X(vx * 1.12) - 4} y={Y(vy * 1.12) + 4} className={f.tText}>v</text>
      <g ref={gripRef} data-grip="" className={f.grip}>
        <circle cx={X(vx)} cy={Y(vy)} r={22} fill="transparent" />
        <circle cx={X(vx)} cy={Y(vy)} r={8} className={f.fText} fillOpacity={0.85} />
      </g>
    </svg>
  </div>;

  const numbers = <>
    <p className={f.status} data-tone={ok ? 'ok' : undefined} aria-live="polite">{status}</p>
    <div className={f.readout}>
      <div>{variant === 'axes' && <><b>A</b> = [{fmt1(a)}, {fmt1(b)}; {fmt1(c)}, {fmt1(d)}]{t_.sep}</>}<b>v</b> = ({fmt(vx)}, {fmt(vy)}) → <b>Av</b> = ({fmt(ax)}, {fmt(ay)})</div>
      {variant === 'axes' && <>
        <div><b>{t_.eigs}</b>{t_.colon}{e.kind === 'complex' ? t_.complex(fmt(e.re!), fmt(e.im!))
          : e.kind === 'repeated' ? t_.repeated(fmt(e.l1!), !!e.all)
            : `λ₁ = ${fmt(e.l1!)}${t_.list}λ₂ = ${fmt(e.l2!)}`}</div>
        <div><b>{t_.radii}</b>{t_.colon}σ₁ = {fmt(sv.s1)}{t_.list}σ₂ = {fmt(sv.s2)}</div>
        <div>{sv.round ? t_.round
          : symmetric ? t_.symmetric
            : t_.notSymmetric}</div>
      </>}
      {(clipped || avOut) && <div>{clipped && t_.clipped}{avOut && t_.avOut}</div>}
    </div>
  </>;

  const angleControl = <DemoStepper label={t_.angle} valueText={`${Math.round(th * 2) / 2}°`} min={0} max={360} step={0.5} bump={1} wrap value={raw}
    onChange={(x, from) => { setSpinning(false); setAngle(from === 'button' ? th + Math.sign(x - raw) : x, from === 'range'); }} />;

  if (variant === 'find') return (
    <DemoCard title={t_.findTitle}>
      {figure}
      {numbers}
      {angleControl}
      <div className={`${f.row} ${f.strip}`}>
        {!reducedMotion && <button type="button" className={f.button} onClick={() => setSpinning(!spinning)}>{spinning ? t_.stop : t_.spin}</button>}
        <button type="button" className={f.button} onClick={() => { setRotated(!rotated); load(rotated ? PRESETS.start : PRESETS.rotate); }}>
          {rotated ? t_.back : t_.rotate}
        </button>
      </div>
      <details className={f.more}>
        <summary>{t_.stuck}</summary>
        <div className={f.row}>
          <button type="button" className={f.button} disabled={vecCount === 0} onClick={() => goTo(0)}>{vecCount === 1 ? t_.toEig : t_.toFirst}</button>
          {vecCount !== 1 && <button type="button" className={f.button} disabled={vecCount < 2} onClick={() => goTo(1)}>{t_.toSecond}</button>}
        </div>
      </details>
    </DemoCard>
  );

  const setEntry = (index: number, x: number) => {
    setSpinning(false);
    const next = [...m] as [number, number, number, number];
    next[index] = Math.max(-4, Math.min(4, Math.round(x * 10) / 10));
    setM(next);
    setAngle(raw, false, next);
  };
  return (
    <DemoCard title={t_.axesTitle}>
      <div className={f.row}>
        {AXES_PRESETS.map(preset => <button key={preset.label.ja} type="button" className={f.button}
          aria-pressed={preset.m.every((x, i) => x === m[i])} onClick={() => load(preset)}>{preset.label[lang]}</button>)}
      </div>
      {figure}
      {numbers}
      {angleControl}
      <details className={f.more}>
        <summary>{t_.entries}</summary>
        <div className={f.pair}>
          {(['a', 'b', 'c', 'd'] as const).map((name, i) => <DemoStepper key={name} label={name} valueText={fmt1(m[i])} min={-4} max={4} step={0.1}
            value={m[i]} onChange={x => setEntry(i, x)} />)}
        </div>
        <p className={f.readout}>{t_.layout}</p>
      </details>
    </DemoCard>
  );
}

// pca-cloud (step 5): 160 points (whitened, so their covariance is exactly I) times R(θ)·diag(spread 1, spread 2); under the
// figure the covariance matrix S (divided by N), and, once "主成分を表示" is ticked, its eigenvalues, the first component's
// share and the two components as arrows (2√λ long). Equal eigenvalues: no direction, no arrows.
const PCA_BASE = basePoints(160);

function PcaArrow({ v, len, R, X, Y, tone, name }: {
  v: [number, number]; len: number; R: number; X: (x: number) => number; Y: (y: number) => number; tone: 'accent' | 'ok'; name: string;
}) {
  const cx = X(0), cy = Y(0), x2 = X(v[0] * len), y2 = Y(v[1] * len);
  const dx = x2 - cx, dy = y2 - cy, L = Math.hypot(dx, dy);
  if (L < 2) return null;
  const ux = dx / L, uy = dy / L, hl = Math.min(12, L * 0.4), hw = hl * 0.5, bx = x2 - ux * hl, by = y2 - uy * hl;
  const stroke = tone === 'ok' ? f.sOk : f.sAccent, fill = tone === 'ok' ? f.fOk : f.fAccent, text = tone === 'ok' ? f.tOk : f.tAccent;
  return <g>
    <line x1={X(-v[0] * R * 1.5)} y1={Y(-v[1] * R * 1.5)} x2={X(v[0] * R * 1.5)} y2={Y(v[1] * R * 1.5)} className={`${stroke} ${f.dash}`} strokeWidth={1} />
    <line x1={cx} y1={cy} x2={bx} y2={by} className={stroke} strokeWidth={3} />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={fill} />
    <text x={x2 + 6} y={y2 - 6} className={text}>{name}</text>
  </g>;
}

function PcaCloud() {
  const t_ = T[useLang()];
  const [th, setTh] = useState(35);
  const [s1, setS1] = useState(1.5);
  const [s2, setS2] = useState(0.6);
  const [show, setShow] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(200, Math.min(width, 440));
  const R = 5, sc = (size / 2 - 8) / R, cx = size / 2, cy = size / 2;
  const X = (x: number) => cx + x * sc, Y = (y: number) => cy - y * sc;
  const points = cloud(PCA_BASE, th, s1, s2);
  const { sxx, sxy, syy } = covariance(points);
  const pe = pcaEig(sxx, sxy, syy);
  const big = Math.max(s1, s2), small = Math.min(s1, s2);
  return (
    <DemoCard title={t_.pcaTitle}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t_.pcaAria}>
          <line x1={0} y1={cy} x2={size} y2={cy} className={f.sLine} />
          <line x1={cx} y1={0} x2={cx} y2={size} className={f.sLine} />
          <g className={f.fMuted}>{points.map(([x, y], i) => <circle key={i} cx={X(x).toFixed(1)} cy={Y(y).toFixed(1)} r={2.6} />)}</g>
          {show && pe.e1 && pe.e2 && <>
            <PcaArrow v={pe.e2} len={2 * Math.sqrt(pe.l2)} R={R} X={X} Y={Y} tone="ok" name={t_.pc2} />
            <PcaArrow v={pe.e1} len={2 * Math.sqrt(pe.l1)} R={R} X={X} Y={Y} tone="accent" name={t_.pc1} />
          </>}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{t_.cov}</b> = [{fmt(sxx)}, {fmt(sxy)}; {fmt(sxy)}, {fmt(syy)}]{t_.symm}</div>
        {!show ? <div>{t_.pcaHint}</div>
          : !pe.e1 ? <>
            <div><b>{t_.eigs}</b>{t_.colon}λ₁ = λ₂ = {fmt(pe.l1)}</div>
            <div>{t_.equal}</div>
          </> : <>
            <div><b>{t_.eigs}</b>{t_.colon}λ₁ = {fmt(pe.l1)}{t_.list}λ₂ = {fmt(pe.l2)}{t_.spreads(fmt(big), fmt(small))}</div>
            <div><b>{t_.ratio}</b> = λ₁ /(λ₁ + λ₂) = {(100 * pe.l1 / (pe.l1 + pe.l2)).toFixed(1)}%</div>
          </>}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, cursor: 'pointer' }}>
        <input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} />
        {t_.show}
      </label>
      <DemoStepper label={t_.direction} valueText={`${Math.round(th)}°`} min={0} max={180} step={1} value={th} onChange={setTh} />
      <details className={f.more}>
        <summary>{t_.changeSpread}</summary>
        <DemoStepper label={t_.spread1} valueText={s1.toFixed(2)} min={0.3} max={1.5} step={0.05} value={s1} onChange={setS1} />
        <DemoStepper label={t_.spread2} valueText={s2.toFixed(2)} min={0.3} max={1.5} step={0.05} value={s2} onChange={setS2} />
        <p className={f.readout}>{t_.spreadNote}</p>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'eigen-circle:find': () => <EigenCircle variant="find" />,
  'eigen-circle:axes': () => <EigenCircle variant="axes" />,
  'pca-cloud': () => <PcaCloud />,
};
