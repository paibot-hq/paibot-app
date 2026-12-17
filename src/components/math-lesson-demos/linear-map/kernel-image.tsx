import { useRef, useState, type ReactNode } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap, vec } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Mat, Plane, Stepper, f, frame, useDrag, useLoc, type Frame, type T3 } from '../linear-function/kit/plane';
import { MAPS, apply, dim, type Sub } from './kernel-image-math';

// linear-map/kernel-image, step 0 (squash): the input plane (x dragged on the 0.5 grid, −1.5…1.5) with the kernel in red,
// and the output plane with Ax and the image in blue. Shifting x along the kernel (x + t·k, an open dot) does not move
// its image.

const W = {
  title: { ja: '核の向きにずらしても、行き先は変わらない', en: 'Shift along the kernel and the image point stays put', zh: '沿核的方向平移，像点不动' },
  map: { ja: '行列 A', en: 'Matrix A', zh: '矩阵 A' },
  squash: { ja: 'つぶす', en: 'Squash', zh: '压扁' },
  shadow: { ja: '影（射影）', en: 'Shadow (projection)', zh: '影子（投影）' },
  rotate: { ja: '回転', en: 'Rotation', zh: '旋转' },
  zero: { ja: '零写像', en: 'Zero map', zh: '零映射' },
  input: { ja: '入力の平面：x と核（赤）', en: 'Input plane: x and the kernel (red)', zh: '输入平面，x 与核（红）' },
  output: { ja: '出力の平面：Ax と像（青）', en: 'Output plane: Ax and the image (blue)', zh: '输出平面，Ax 与像（蓝）' },
  shift: { ja: '核の向きにずらす t', en: 'Shift along the kernel, t', zh: '沿核的方向平移 t' },
  noShift: { ja: '核は 0 だけなので、ずらせる向きはありません', en: 'The kernel is only 0, so there is no direction to shift in', zh: '核只有 0，所以没有可以平移的方向' },
  allZero: { ja: 'どの点も 0 に移ります（核は平面全体、像は 0 だけ）', en: 'Every point goes to 0 (the kernel is the whole plane, the image is only 0)', zh: '每个点都映到 0（核是整个平面，像只有 0）' },
  inKer: { ja: 'x は核に入っているので Ax = 0 です', en: 'x is in the kernel, so Ax = 0', zh: 'x 在核里，所以 Ax = 0' },
  grip: { ja: '点 x（ドラッグか矢印キーで動かす）', en: 'Point x (drag it or use the arrow keys)', zh: '点 x（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];

// A subspace drawn in `color`: a thick line, a dot at the origin, or a light fill.
function SubDraw({ fr, s, color }: { fr: Frame; s: Sub; color: string }) {
  const { X, Y } = fr;
  if (s.kind === 'zero') return <circle cx={X(0)} cy={Y(0)} r={6} style={{ fill: color }} />;
  if (s.kind === 'plane') return <rect x={X(fr.x0)} y={Y(fr.y1)} width={X(fr.x1) - X(fr.x0)} height={Y(fr.y0) - Y(fr.y1)} style={{ fill: color }} opacity={0.13} />;
  const [a, b] = s.dir, L = 20;
  return <Clipped><line x1={X(-L * a)} y1={Y(-L * b)} x2={X(L * a)} y2={Y(L * b)} style={{ stroke: color }} strokeWidth={6} strokeLinecap="round" opacity={0.45} /></Clipped>;
}

function Squash() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [mi, setMi] = useState(0);
  const [x, setX] = useState<V>([1, 0]);
  const [s, setS] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const side = width >= 600;
  const w = Math.min(side ? (width - 12) / 2 : width, 420);
  const inF = frame({ x: [-3, 3], y: [-3, 3] }, w, { equal: true });
  // The output's window runs a unit past ±6, so that Ax at the edge (3, 6) keeps its ring and label inside.
  const outF = frame({ x: [-7, 7], y: [-7, 7] }, w, { equal: true });
  const put = (_: string, px: number, py: number) => setX([clamp(snap(px, 0.5), -1.5, 1.5), clamp(snap(py, 0.5), -1.5, 1.5)]);
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, inF, { onGrip: put });
  const m = MAPS[mi];
  const Ax = apply(m.A, x);
  const kLine = m.ker.kind === 'line' ? m.ker.dir : null;
  const xs: V | null = kLine && s !== 0 ? [x[0] + s * kLine[0], x[1] + s * kLine[1]] : null;
  const zeroOut = Ax[0] === 0 && Ax[1] === 0;
  const note = m.key === 'zero' ? t('allZero') : zeroOut ? t('inKer') : null;
  const dk = dim(m.ker), di = dim(m.im);
  const sh = `${s < 0 ? '−' : '+'} ${dec(Math.abs(s))}k`;
  const panel = (title: string, svg: ReactNode) => (
    <div style={{ flex: '0 0 auto' }}>
      <p className={f.status} style={{ margin: '0 0 4px' }}>{title}</p>
      {svg}
    </div>
  );
  return (
    <Card title={t('title')}>
      <Choice label={t('map')} value={mi} onChange={i => { setMi(i); setS(0); }} options={MAPS.map((mp, i) => ({ key: i, label: t(mp.key) }))} />
      <div ref={wrapRef} className={f.svgWrap} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
        {panel(t('input'), (
          <Plane fr={inF} label={`${t('input')}: x ${vec(x)}`} svgRef={svgRef} handlers={handlers} grid={{ step: 0.5, label: 1 }}>
            <SubDraw fr={inF} s={m.ker} color={C.red} />
            <Label x={inF.X(-2.9)} y={inF.Y(2.9) + 12} color={C.red} weight={700}>ker A</Label>
            {xs && <>
              <line x1={inF.X(x[0])} y1={inF.Y(x[1])} x2={inF.X(xs[0])} y2={inF.Y(xs[1])} style={{ stroke: C.text }} strokeWidth={1.4} strokeDasharray="3 4" />
              <circle cx={inF.X(xs[0])} cy={inF.Y(xs[1])} r={9} style={{ fill: C.bg, stroke: C.text }} strokeWidth={2.5} />
              <Label x={inF.X(xs[0]) + 13} y={inF.Y(xs[1]) + 16} px={inF.X(xs[0])} py={inF.Y(xs[1])}>x + tk</Label>
            </>}
            <circle cx={inF.X(x[0])} cy={inF.Y(x[1])} r={12} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
            <Label x={inF.X(x[0]) + 15} y={inF.Y(x[1]) - 12} weight={700} px={inF.X(x[0])} py={inF.Y(x[1])}>x</Label>
            <Grip id="x" cx={inF.X(x[0])} cy={inF.Y(x[1])} r={18} label={t('grip')} onNudge={(dx, dy) => put('x', x[0] + dx / 2, x[1] + dy / 2)}
              value={{ now: x[0], min: -1.5, max: 1.5, text: `x = ${vec(x)}` }} />
          </Plane>
        ))}
        {panel(t('output'), (
          <Plane fr={outF} label={`${t('output')}: Ax ${vec(Ax)}`} grid={{ label: 2 }}>
            <SubDraw fr={outF} s={m.im} color={C.blue} />
            <Label x={outF.X(-6.8)} y={outF.Y(6.8) + 12} color={C.blue} weight={700}>Im A</Label>
            <circle cx={outF.X(Ax[0])} cy={outF.Y(Ax[1])} r={10} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
            {xs && <circle cx={outF.X(Ax[0])} cy={outF.Y(Ax[1])} r={15} style={{ fill: 'none', stroke: C.text }} strokeWidth={2.5} />}
            <Label x={outF.X(Ax[0]) + 17} y={outF.Y(Ax[1]) - 12} weight={700} px={outF.X(Ax[0])} py={outF.Y(Ax[1])}>{xs ? 'Ax = A(x + tk)' : 'Ax'}</Label>
          </Plane>
        ))}
      </div>
      <Stepper label={t('shift')} valueText={dec(s)} value={s} min={-1} max={1} step={0.25} onChange={setS} disabled={!kLine} />
      {m.key === 'rotate' && <p className={f.status}>{t('noShift')}</p>}
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>A = <Mat rows={m.A.map(r => r.map(v => dec(v)))} />, x = {vec(x)}</span>
        <span className={f.big}>Ax = {vec(Ax)}</span>
        {xs && kLine && <span className={f.line}>k = {vec(kLine)}: x {sh} = {vec(xs)}, A(x {sh}) = {vec(apply(m.A, xs))}</span>}
        <span className={f.line}>dim ker A = {dk}, dim Im A = {di}</span>
        <span className={f.line}>dim ker A + dim Im A = {dk} + {di} = 2</span>
        {note && <span className={f.line}><b>{note}</b></span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'squash': () => <Squash />,
};
