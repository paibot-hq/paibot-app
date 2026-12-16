import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, exact, frac } from './kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, f, frame, lineAcross, useDrag, useLoc, type T3 } from './kit/plane';
import { lineText, slopeText, through, type Pt } from './two-points-math';

// linear-function/two-points, step 2 (drag-points): drag A and B (integer points, −5…5) and read the line through them:
// the run and rise on a right triangle, the slope (yB − yA) ÷ (xB − xA), the intercept yA − slope × xA, the equation.

const W = {
  title: { ja: '2点を動かして、直線の式を求める', en: 'Move two points and find the line', zh: '移动两点，求直线的式子' },
  fig: { ja: '2点 A、B を通る直線', en: 'The line through A and B', zh: '经过 A、B 两点的直线' },
  slope: { ja: '傾き', en: 'Slope', zh: '斜率' },
  icpt: { ja: '切片 b', en: 'y-intercept b', zh: '截距 b' },
  vertical: { ja: 'x 座標が同じなので、直線は x = {v}（y 軸に平行）で、一次関数のグラフではありません', en: 'The x-coordinates are the same, so the line is x = {v} (parallel to the y-axis): not the graph of a linear function', zh: 'x 坐标相同，所以直线是 x = {v}（与 y 轴平行），不是一次函数的图象' },
  flat: { ja: '傾き 0：直線は y = {v}（x 軸に平行）で、一次関数のグラフではありません', en: 'Slope 0: the line is y = {v} (parallel to the x-axis): not the graph of a linear function', zh: '斜率为 0，直线是 y = {v}（与 x 轴平行），不是一次函数的图象' },
  bOut: { ja: '切片は図の外（b = {v}）', en: 'The y-intercept is outside the figure (b = {v})', zh: '截距在图外（b = {v}）' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初', en: 'Start', zh: '最初' },
  grip: { ja: '点 {v}（ドラッグか矢印キーで動かす）', en: 'Point {v} (drag it or use the arrow keys)', zh: '点 {v}（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
const APPROX: T3 = { ja: '≒', en: '≈', zh: '≈' };
const PRESETS: readonly (readonly [Pt, Pt])[] = [[[-3, 0], [3, 4]], [[-5, 4], [5, -2]], [[-4, -5], [4, 5]]];
const paren = (n: number) => (n < 0 ? `(${dec(n)})` : dec(n));
const fill = (s: string, v: string) => s.replace('{v}', v);

function DragPoints() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[A, B], setPts] = useState<readonly [Pt, Pt]>(PRESETS[0]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-6, 6], y: [-6, 6] }, Math.min(width, 420), { equal: true });
  // A point stops on the integer grid inside −5…5, and goes back where it was if it would land on the other point.
  const move = (key: string, x: number, y: number) => setPts(([a, b]) => {
    const p: Pt = [clamp(Math.round(x), -5, 5), clamp(Math.round(y), -5, 5)];
    const other = key === 'A' ? b : a;
    if (p[0] === other[0] && p[1] === other[1]) return [a, b];
    return key === 'A' ? [p, b] : [a, p];
  });
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: move });
  const L = through(A, B);
  const { X, Y } = fr;
  const close = Math.hypot(A[0] - B[0], A[1] - B[1]) <= 1;

  let lines: string[];
  let draw = null, b: number | null = null;
  if (L.kind === 'line') {
    const [p, q] = L.slope, slope = p / q, sText = frac(p, q);
    b = L.b[0] / L.b[1];
    const tail = (v: number) => (Number.isInteger(v) ? '' : exact(v, 2) ? ` = ${dec(v)}` : ` ${APPROX[loc]} ${dec(v)}`);
    lines = [
      `${t('slope')} = (${dec(B[1])} − ${paren(A[1])}) ÷ (${dec(B[0])} − ${paren(A[0])}) = ${slopeText(L.dy, L.dx)}${tail(slope)}`,
      `${t('icpt')} = ${dec(A[1])} − ${p < 0 ? `(${sText})` : sText} × ${paren(A[0])} = ${frac(L.b[0], L.b[1])}${tail(b)}`,
      lineText(L.slope, L.b),
    ];
    if (Math.abs(b) > 6) lines.push(fill(t('bOut'), frac(L.b[0], L.b[1])));
    draw = <line {...lineAcross(fr, slope, b)} style={{ stroke: C.blue }} strokeWidth={2.5} />;
  } else if (L.kind === 'vertical') {
    lines = [fill(t('vertical'), dec(L.x))];
    draw = <line x1={X(L.x)} x2={X(L.x)} y1={Y(-6)} y2={Y(6)} style={{ stroke: C.blue }} strokeWidth={2.5} />;
  } else {
    lines = L.kind === 'flat' ? [fill(t('flat'), dec(L.y))] : [];
    if (L.kind === 'flat') draw = <line x1={X(-6)} x2={X(6)} y1={Y(L.y)} y2={Y(L.y)} style={{ stroke: C.blue }} strokeWidth={2.5} />;
  }
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const preset = PRESETS.findIndex(([a, bb]) => a[0] === A[0] && a[1] === A[1] && bb[0] === B[0] && bb[1] === B[1]);
  const pointLabel = (name: string, p: Pt, below: boolean) =>
    <Label x={X(p[0]) + 9} y={Y(p[1]) + (below ? 17 : -9)} weight={700} px={X(p[0])} py={Y(p[1])}>{name}({dec(p[0])}, {dec(p[1])})</Label>;

  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: A(${A.map(n => dec(n)).join(', ')}), B(${B.map(n => dec(n)).join(', ')})`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>{draw}</Clipped>
          {L.kind === 'line' && <>
            <path d={`M${X(A[0])},${Y(A[1])}L${X(B[0])},${Y(A[1])}L${X(B[0])},${Y(B[1])}`} style={{ fill: C.orange, fillOpacity: 0.15, stroke: C.orange }} strokeWidth={2.5} strokeLinejoin="round" />
            {/* The run under the leg, away from A's label (which is above A). */}
            <Label x={(X(A[0]) + X(B[0])) / 2} y={Y(A[1]) + 16} anchor="middle" color={C.orange} weight={700}>{dec(dx)}</Label>
            <Label x={X(B[0]) + (dx > 0 ? 6 : -6)} y={(Y(A[1]) + Y(B[1])) / 2 + 4} anchor={dx > 0 ? 'start' : 'end'} color={C.orange} weight={700}>{dec(dy)}</Label>
            {b !== null && Math.abs(b) <= 6 && <circle cx={X(0)} cy={Y(b)} r={4.5} style={{ fill: C.bg, stroke: C.blue }} strokeWidth={2} />}
          </>}
          {[['A', A], ['B', B]].map(([name, p]) => <circle key={name as string} cx={X((p as Pt)[0])} cy={Y((p as Pt)[1])} r={7} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />)}
          {pointLabel('A', A, false)}
          {pointLabel('B', B, close)}
          <Grip id="A" cx={X(A[0])} cy={Y(A[1])} r={18} label={fill(t('grip'), 'A')} onNudge={(x, y) => move('A', A[0] + x, A[1] + y)}
            value={{ now: A[0], min: -5, max: 5, text: `A(${dec(A[0])}, ${dec(A[1])})` }} />
          <Grip id="B" cx={X(B[0])} cy={Y(B[1])} r={18} label={fill(t('grip'), 'B')} onNudge={(x, y) => move('B', B[0] + x, B[1] + y)}
            value={{ now: B[0], min: -5, max: 5, text: `B(${dec(B[0])}, ${dec(B[1])})` }} />
        </Plane>
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => setPts(PRESETS[i])}
        options={PRESETS.map(([a, bb], i) => ({ key: i, label: `${i === 0 ? `${t('first')}: ` : ''}A(${a.map(n => dec(n)).join(', ')}), B(${bb.map(n => dec(n)).join(', ')})` }))} />
      <p className={f.readout} aria-live="polite">
        {lines.map((line, i) => <span key={i} className={i === 2 ? f.big : f.line}>{line}</span>)}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'drag-points': () => <DragPoints />,
};
