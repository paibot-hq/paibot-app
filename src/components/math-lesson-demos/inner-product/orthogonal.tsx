import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, exact, fixed, snap, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { coefs, onb } from './orthogonal-math';

// inner-product/orthogonal, step 4 (onb-coords): the orthonormal basis e₁ = (cos θ, sin θ) (blue), e₂ = (−sin θ, cos θ)
// (orange) and their axes; the point x, dragged on the 0.5 grid, and the feet of its perpendiculars to the axes, c₁e₁ and
// c₂e₂ with c₁ = x·e₁, c₂ = x·e₂.

const W = {
  title: { ja: '正規直交基底なら、係数は内積1回', en: 'With an orthonormal basis, each coefficient is one dot product', zh: '对标准正交基，每个系数只需一次内积' },
  fig: { ja: '正規直交基底 e₁、e₂ の軸と点 x', en: 'The axes of the orthonormal basis e₁, e₂ and the point x', zh: '标准正交基 e₁、e₂ 的轴与点 x' },
  theta: { ja: '軸の角度 θ', en: 'Axis angle θ', zh: '轴的角度 θ' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  std: { ja: '標準基底', en: 'Standard basis', zh: '标准基' },
  deg45: { ja: '45° の軸', en: '45° axes', zh: '45° 的轴' },
  equal: { ja: '等しい', en: 'equal', zh: '相等' },
  x0: { ja: 'x = 0 なので係数はどちらも 0 です', en: 'x = 0, so both coefficients are 0', zh: 'x = 0，所以两个系数都是 0' },
  on1: { ja: 'x は e₁ の軸の上にあるので c₂ = 0 です', en: 'x lies on the e₁ axis, so c₂ = 0', zh: 'x 在 e₁ 的轴上，所以 c₂ = 0' },
  on2: { ja: 'x は e₂ の軸の上にあるので c₁ = 0 です', en: 'x lies on the e₂ axis, so c₁ = 0', zh: 'x 在 e₂ 的轴上，所以 c₁ = 0' },
  grip: { ja: '点 x（ドラッグか矢印キーで動かす）', en: 'Point x (drag it or use the arrow keys)', zh: '点 x（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const two = (c: number) => `${exact(c, 2) ? '=' : '≈'} ${fixed(c, 2)}`;
// "= (1, 0)" at 0°, 90°, 180°; "≈ (0.866, 0.5)" where a component is rounded to 3 places.
const unit = (e: V) => `${e.every(v => exact(v, 3)) ? '=' : '≈'} ${vec(e, 3)}`;

function OnbCoords() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [deg, setDeg] = useState(30);
  const [x, setX] = useState<V>([3, 2]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-6, 6], y: [-6, 6] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (_: string, px: number, py: number) => setX([clamp(snap(px, 0.5), -4, 4), clamp(snap(py, 0.5), -4, 4)]);
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const [e1, e2] = onb(deg);
  const [c1, c2] = coefs(e1, e2, x);
  const f1: V = [c1 * e1[0], c1 * e1[1]], f2: V = [c2 * e2[0], c2 * e2[1]];
  const x0 = x[0] === 0 && x[1] === 0;
  const n2 = x[0] ** 2 + x[1] ** 2;
  const axis = (e: V, color: string) => <line x1={X(-12 * e[0])} y1={Y(-12 * e[1])} x2={X(12 * e[0])} y2={Y(12 * e[1])} style={{ stroke: color }} strokeWidth={1.2} opacity={0.7} />;
  // A foot: a dotted perpendicular from x (none when the foot is x itself) and a small dot (none at the origin; inside
  // x's dot when they meet).
  const foot = (c: number, p: V, color: string) => {
    if (x0 || c === 0) return null;
    const atX = Math.hypot(X(p[0]) - X(x[0]), Y(p[1]) - Y(x[1])) < 12; // inside x's dot
    return <>
      {Math.hypot(p[0] - x[0], p[1] - x[1]) > 0.005 && <line x1={X(x[0])} y1={Y(x[1])} x2={X(p[0])} y2={Y(p[1])} style={{ stroke: color }} strokeWidth={1.6} strokeDasharray="3 4" />}
      <circle cx={X(p[0])} cy={Y(p[1])} r={atX ? 4 : 6} style={{ fill: color, stroke: C.bg }} strokeWidth={atX ? 0 : 1.5} />
    </>;
  };
  const note = x0 ? t('x0') : c2 === 0 ? t('on1') : c1 === 0 ? t('on2') : null;
  const preset = deg === 0 ? 0 : deg === 45 ? 1 : -1;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: θ = ${deg}°, x ${vec(x)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>{axis(e1, C.blue)}{axis(e2, C.orange)}</Clipped>
          <Arrow x1={X(0)} y1={Y(0)} x2={X(e1[0])} y2={Y(e1[1])} color={C.blue} width={3} />
          <Arrow x1={X(0)} y1={Y(0)} x2={X(e2[0])} y2={Y(e2[1])} color={C.orange} width={3} />
          <Label x={X(1.15 * e1[0])} y={Y(1.15 * e1[1]) + 14} color={C.blue} weight={700} anchor="middle">e₁</Label>
          <Label x={X(1.15 * e2[0]) - 6} y={Y(1.15 * e2[1]) + 4} color={C.orange} weight={700} anchor="end">e₂</Label>
          <circle cx={X(x[0])} cy={Y(x[1])} r={12} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          {foot(c1, f1, C.blue)}
          {foot(c2, f2, C.orange)}
          <Label x={X(x[0]) + 15} y={Y(x[1]) - 12} weight={700} px={X(x[0])} py={Y(x[1])}>x</Label>
          <Grip id="x" cx={X(x[0])} cy={Y(x[1])} r={18} label={t('grip')} onNudge={(dx, dy) => put('x', x[0] + dx / 2, x[1] + dy / 2)}
            value={{ now: x[0], min: -4, max: 4, text: `x = ${vec(x)}` }} />
        </Plane>
      </div>
      <Stepper label={t('theta')} valueText={`${deg}°`} value={deg} min={0} max={180} step={5} onChange={setDeg} />
      <Choice label={t('presets')} value={preset} onChange={i => setDeg(i === 0 ? 0 : 45)} options={[{ key: 0, label: t('std') }, { key: 1, label: t('deg45') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><span style={{ color: C.blue }}>e₁ {unit(e1)}</span>, <span style={{ color: C.orange }}>e₂ {unit(e2)}</span></span>
        <span className={f.line}>x = {vec(x)}</span>
        <span className={f.big}>c₁ = x·e₁ {two(c1)}, c₂ = x·e₂ {two(c2)}</span>
        <span className={f.line}>x = c₁e₁ + c₂e₂</span>
        <span className={f.line}>c₁² + c₂² {two(c1 * c1 + c2 * c2)}, ‖x‖² = {fixed(n2, 2)} ({t('equal')})</span>
        {note && <span className={f.line}><b>{note}</b></span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'onb-coords': () => <OnbCoords />,
};
