import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';

// vector-space/independence, step 0 (span): v₁ (blue) and v₂ (orange), their tips dragged on the integer grid (−3…3), and
// the linear combination c₁v₁ + c₂v₂ (black, the parallelogram of c₁v₁ and c₂v₂ dashed). With det(v₁ v₂) ≠ 0 the
// combinations reach every point; with det = 0 only the grey line (or the origin).

const W = {
  title: { ja: '係数を動かして、1次結合で届く点を見る', en: 'Move the coefficients and see what the combinations reach', zh: '改变系数，看线性组合能到达哪些点' },
  fig: { ja: 'v₁、v₂ と1次結合 c₁v₁ + c₂v₂', en: 'v₁, v₂ and the combination c₁v₁ + c₂v₂', zh: 'v₁、v₂ 与线性组合 c₁v₁ + c₂v₂' },
  indep: { ja: '1次独立：平面のどの点にも届く', en: 'Linearly independent: they reach every point of the plane', zh: '线性无关，能到达平面上的每个点' },
  dep: { ja: '1次従属：届くのは直線の上だけ', en: 'Linearly dependent: they reach only the points of a line', zh: '线性相关，只能到达一条直线上的点' },
  dep0: { ja: '1次従属：届くのは原点だけ', en: 'Linearly dependent: they reach only the origin', zh: '线性相关，只能到达原点' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初', en: 'Start', zh: '最初' },
  parallel: { ja: '平行', en: 'Parallel', zh: '平行' },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const PRESETS: readonly (readonly [V, V])[] = [[[2, 1], [1, 3]], [[2, 1], [-2, -1]]];
// A factor in brackets when negative, as the lesson writes 2·(−3) and + (−1.5)(1, −3).
const paren = (x: number) => (x < 0 ? `(${dec(x)})` : dec(x));

function Span() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[v1, v2], setV] = useState<readonly [V, V]>(PRESETS[0]);
  const [[c1, c2], setC] = useState<readonly [number, number]>([1, 1]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-12, 12], y: [-12, 12] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (key: string, x: number, y: number) => {
    const p: V = [clamp(Math.round(x), -3, 3), clamp(Math.round(y), -3, 3)];
    setV(([a, b]) => (key === 'v1' ? [p, b] : [a, p]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const det = v1[0] * v2[1] - v1[1] * v2[0];
  const s1: V = [c1 * v1[0], c1 * v1[1]], s2: V = [c2 * v2[0], c2 * v2[1]], sum: V = [s1[0] + s2[0], s1[1] + s2[1]];
  const z1 = v1[0] === 0 && v1[1] === 0, z2 = v2[0] === 0 && v2[1] === 0;
  const dir = !z1 ? v1 : !z2 ? v2 : null; // the line they lie on when det = 0
  const same = v1[0] === v2[0] && v1[1] === v2[1];
  const off = same ? 14 : 0;
  const preset = PRESETS.findIndex(([a, b]) => a[0] === v1[0] && a[1] === v1[1] && b[0] === v2[0] && b[1] === v2[1]);
  const arrow = (v: V, color: string, w: number) => (v[0] === 0 && v[1] === 0 ? <circle cx={X(0)} cy={Y(0)} r={5} style={{ fill: color }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(v[0])} y2={Y(v[1])} color={color} width={w} />);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: v₁ ${vec(v1)}, v₂ ${vec(v2)}, ${vec(sum)}`} svgRef={svgRef} handlers={handlers} grid={{ step: 2, label: 2 }}>
          {det === 0 && (dir
            ? <Clipped><line x1={X(-20 * dir[0])} y1={Y(-20 * dir[1])} x2={X(20 * dir[0])} y2={Y(20 * dir[1])} style={{ stroke: C.muted }} strokeWidth={7} strokeLinecap="round" opacity={0.45} /></Clipped>
            : <circle cx={X(0)} cy={Y(0)} r={8} style={{ fill: C.muted }} opacity={0.5} />)}
          <path d={`M${X(0)},${Y(0)}L${X(s1[0])},${Y(s1[1])}L${X(sum[0])},${Y(sum[1])}L${X(s2[0])},${Y(s2[1])}Z`} style={{ fill: 'none', stroke: C.muted }} strokeWidth={1.3} strokeDasharray="3 4" />
          {arrow(sum, C.text, 4)}
          {arrow(v2, C.orange, 2.6)}
          {arrow(v1, C.blue, 2.6)}
          <Label x={X(v1[0]) + 8} y={Y(v1[1]) - 8} color={C.blue} weight={700} px={X(v1[0])} py={Y(v1[1])}>{same ? 'v₁ = v₂' : 'v₁'}</Label>
          {!same && <Label x={X(v2[0]) + 8} y={Y(v2[1]) + (Math.hypot(v1[0] - v2[0], v1[1] - v2[1]) < 1.5 ? 18 : -8)} color={C.orange} weight={700} px={X(v2[0])} py={Y(v2[1])}>v₂</Label>}
          {/* Left of the tip when the sum is in the right half, so that it stays in the frame. */}
          <Label x={X(sum[0]) + (sum[0] > 0 ? -8 : 8)} y={Y(sum[1]) + 16} anchor={sum[0] > 0 ? 'end' : 'start'} weight={700} px={X(sum[0])} py={Y(sum[1])}>c₁v₁ + c₂v₂</Label>
          <Grip id="v1" cx={X(v1[0])} cy={Y(v1[1])} r={16} label={t('grip').replace('{v}', 'v₁')} onNudge={(dx, dy) => put('v1', v1[0] + dx, v1[1] + dy)}
            value={{ now: v1[0], min: -3, max: 3, text: `v₁ = ${vec(v1)}` }} />
          <Grip id="v2" cx={X(v2[0]) + off} cy={Y(v2[1]) + off} r={16} label={t('grip').replace('{v}', 'v₂')} onNudge={(dx, dy) => put('v2', v2[0] + dx, v2[1] + dy)}
            value={{ now: v2[0], min: -3, max: 3, text: `v₂ = ${vec(v2)}` }} />
          {same && <circle cx={X(v2[0]) + off} cy={Y(v2[1]) + off} r={6} style={{ fill: C.bg, stroke: C.orange }} strokeWidth={2.5} />}
        </Plane>
      </div>
      <div>
        <Stepper label="c₁" valueText={dec(c1)} value={c1} min={-2} max={2} step={0.5} onChange={x => setC([x, c2])} />
        <Stepper label="c₂" valueText={dec(c2)} value={c2} min={-2} max={2} step={0.5} onChange={x => setC([c1, x])} />
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => { setV(PRESETS[i]); setC([1, 1]); }} options={[{ key: 0, label: t('first') }, { key: 1, label: t('parallel') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>v₁ = {vec(v1)}, v₂ = {vec(v2)}</span>
        <span className={f.line}>c₁v₁ + c₂v₂ = {paren(c1)}{vec(v1)} + {paren(c2)}{vec(v2)} = <b>{vec(sum)}</b></span>
        <span className={f.line}>det(v₁ v₂) = {paren(v1[0])}·{paren(v2[1])} − {paren(v1[1])}·{paren(v2[0])} = <b>{dec(det)}</b></span>
        <span className={f.big}>{det !== 0 ? t('indep') : dir ? t('dep') : t('dep0')}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'span': () => <Span />,
};
