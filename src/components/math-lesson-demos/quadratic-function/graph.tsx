import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { coefText, expanded, vertexForm } from './graph-math';

// quadratic-function/graph, step 0 (shift): y = a(x − p)² + q (bold) over y = ax² (grey, dashed), the arrow from the
// origin to the vertex. a by six buttons (the shape); p and q by the steppers or by dragging the vertex (the position).

const W = {
  title: { ja: '頂点を動かして、放物線を平行移動する', en: 'Move the vertex and translate the parabola', zh: '移动顶点，平移抛物线' },
  fig: { ja: '放物線のグラフ', en: 'Graph of the parabola', zh: '抛物线的图像' },
  a: { ja: 'a（形）', en: 'a (shape)', zh: 'a（形状）' },
  vertex: { ja: '頂点', en: 'Vertex', zh: '顶点' },
  axis: { ja: '軸', en: 'Axis', zh: '对称轴' },
  base: { ja: '破線：y = {v}', en: 'Dashed: y = {v}', zh: '虚线为 y = {v}' },
  grip: { ja: '頂点（ドラッグか矢印キーで動かす）', en: 'Vertex (drag it or use the arrow keys)', zh: '顶点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
const AS = [-2, -1, -0.5, 0.5, 1, 2] as const;
const aLabel = (a: number) => (Math.abs(a) === 0.5 ? `${a < 0 ? '−' : ''}1/2` : dec(a));

function Shift() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [a, setA] = useState(1);
  const [[p, q], setPQ] = useState<[number, number]>([2, -1]);
  const setP = (x: number) => setPQ(([, qq]) => [clamp(snap(x, 0.5), -3, 3), qq]);
  const setQ = (y: number) => setPQ(([pp]) => [pp, clamp(snap(y, 0.5), -4, 4)]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 400);
  const fr = frame({ x: [-6, 6], y: [-8, 8] }, w, { h: w });
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (_, x, y) => setPQ([clamp(snap(x, 0.5), -3, 3), clamp(snap(y, 0.5), -4, 4)]) });
  const { X, Y } = fr;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')} ${vertexForm(a, p, q)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>
            <path d={curve(fr, x => a * x * x)} style={{ stroke: C.muted, fill: 'none' }} strokeWidth={1.8} strokeDasharray="5 5" />
            <line x1={X(p)} x2={X(p)} y1={Y(-8)} y2={Y(8)} style={{ stroke: C.blue }} strokeWidth={1} strokeDasharray="2 4" />
            <path d={curve(fr, x => a * (x - p) ** 2 + q)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={3} />
          </Clipped>
          {(p !== 0 || q !== 0) && <Arrow x1={X(0)} y1={Y(0)} x2={X(p)} y2={Y(q)} color={C.orange} width={2.2} />}
          <circle cx={X(p)} cy={Y(q)} r={7} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(p) + 12} y={Y(q) - 12} weight={700} px={X(p)} py={Y(q)}>({dec(p)}, {dec(q)})</Label>
          <Grip id="v" cx={X(p)} cy={Y(q)} r={20} label={t('grip')} onNudge={(dx, dy) => setPQ([clamp(p + dx * 0.5, -3, 3), clamp(q + dy * 0.5, -4, 4)])}
            value={{ now: p, min: -3, max: 3, text: `(${dec(p)}, ${dec(q)})` }} />
        </Plane>
      </div>
      <Choice label={t('a')} value={a} onChange={setA} options={AS.map(v => ({ key: v, label: `a = ${aLabel(v)}` }))} />
      <div>
        <Stepper label="p" valueText={dec(p)} value={p} min={-3} max={3} step={0.5} onChange={setP} />
        <Stepper label="q" valueText={dec(q)} value={q} min={-4} max={4} step={0.5} onChange={setQ} />
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t('vertex')} ({dec(p)}, {dec(q)}) · {t('axis')} x = {dec(p)}</span>
        <span className={f.big}>{vertexForm(a, p, q)}</span>
        <span className={f.line}>{expanded(a, p, q)}</span>
        <span className={f.line}>{t('base').replace('{v}', `${coefText(a)}x²`)}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'shift': () => <Shift />,
};
