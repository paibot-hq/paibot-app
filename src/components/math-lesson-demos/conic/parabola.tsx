import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, fixed } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { equation, nextP, point, yMax } from './parabola-math';

// conic/parabola, step 2 (focus-directrix): y² = 4px with its focus F(p, 0) and directrix x = −p (dashed); p set below
// (0 passed over, with a note that p = 0 gives no parabola), the point P dragged along the curve; PF and the perpendicular PH to the directrix are always equal.

const W = {
  title: { ja: 'p の符号で、開く向きが決まる', en: 'The sign of p decides which way it opens', zh: 'p 的符号决定开口方向' },
  fig: { ja: '放物線 y² = 4px、焦点 F、準線、点 P', en: 'The parabola y² = 4px, its focus F, its directrix and a point P', zh: '抛物线 y² = 4px、焦点 F、准线与点 P' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  noZero: { ja: 'p = 0 では放物線になりません', en: 'With p = 0 there is no parabola', zh: 'p = 0 时不是抛物线' },
  focus: { ja: '焦点', en: 'Focus', zh: '焦点' },
  directrix: { ja: '準線', en: 'Directrix', zh: '准线' },
  grip: { ja: '点 P（放物線にそってドラッグ、上下の矢印キーでも動かす）', en: 'Point P (drag it along the parabola, or use the up and down arrow keys)', zh: '点 P（沿抛物线拖动，或用上下方向键移动）' },
} satisfies Record<string, T3>;

function FocusDirectrix() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [p, setPv] = useState(1);
  const [y, setY] = useState(4);
  const [zeroHit, setZeroHit] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-7, 7], y: [-6, 6] }, Math.min(width, 480), { equal: true });
  const { X, Y } = fr;
  const P = point(p, y);
  // `crossed`: p went over 0 (the note that p = 0 is no parabola stays until p is set another way).
  const setP = (np: number, ny = y, crossed = false) => { setPv(np); setY(point(np, ny).y); setZeroHit(crossed); };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (_, __, my) => setY(point(p, my).y) });
  const m = yMax(p);
  let path = '';
  for (let i = 0; i <= 120; i++) { const yy = -m + (2 * m * i) / 120; path += `${i ? 'L' : 'M'}${X((yy * yy) / (4 * p)).toFixed(1)},${Y(yy).toFixed(1)}`; }
  // Length labels 12px from the middle of PF and PH, PH's moved up 16px when they meet.
  const fx = X((P.x + p) / 2), fy = Y(P.y / 2) + (P.y >= 0 ? 16 : -8);
  const hx = X((P.x - p) / 2), hy0 = Y(P.y) + (P.y >= 0 ? -12 : 20);
  const hy = Math.hypot(fx - hx, fy - hy0) < 16 ? hy0 - 16 : hy0;
  const presets = [[1, 4], [-5, 5]] as const;
  const preset = presets.findIndex(([pp]) => pp === p);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: ${equation(p)}, P (${dec(P.x)}, ${dec(P.y)})`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>
            <line x1={X(-p)} y1={Y(fr.y0)} x2={X(-p)} y2={Y(fr.y1)} style={{ stroke: C.muted }} strokeWidth={2} strokeDasharray="6 5" />
            <path d={path} style={{ fill: 'none', stroke: C.text }} strokeWidth={2.4} />
          </Clipped>
          <Label x={X(-p) + (p > 0 ? -6 : 6)} y={Y(fr.y1) + 14} anchor={p > 0 ? 'end' : 'start'} color={C.muted}>x = {dec(-p)}</Label>
          <line x1={X(P.x)} y1={Y(P.y)} x2={X(p)} y2={Y(0)} style={{ stroke: C.blue }} strokeWidth={3} />
          <line x1={X(P.x)} y1={Y(P.y)} x2={X(-p)} y2={Y(P.y)} style={{ stroke: C.blue }} strokeWidth={3} />
          <circle cx={X(-p)} cy={Y(P.y)} r={4} style={{ fill: C.blue }} />
          <Label x={X(-p) + (p > 0 ? -6 : 6)} y={Y(P.y) + 16} anchor={p > 0 ? 'end' : 'start'} color={C.blue} weight={700}>H</Label>
          <circle cx={X(p)} cy={Y(0)} r={6} style={{ fill: C.red, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(p)} y={Y(0) + (P.y >= 0 ? 20 : -10)} anchor="middle" color={C.red} weight={700}>F</Label>
          <Label x={fx} y={fy} anchor="middle" color={C.blue}>{fixed(P.PF, 2)}</Label>
          <Label x={hx} y={hy} anchor="middle" color={C.blue}>{fixed(P.PH, 2)}</Label>
          <circle cx={X(P.x)} cy={Y(P.y)} r={9} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(P.x) + (p > 0 ? 12 : -12)} anchor={p > 0 ? 'start' : 'end'} y={Y(P.y) - 12} weight={700} px={X(P.x)} py={Y(P.y)}>P</Label>
          <Grip id="P" cx={X(P.x)} cy={Y(P.y)} label={t('grip')} onNudge={(_, dy) => dy && setY(point(p, P.y + 0.25 * dy).y)} axis="y"
            value={{ now: P.y, min: -m, max: m, text: `P(${dec(P.x)}, ${dec(P.y)})` }} />
        </Plane>
      </div>
      <Stepper label="p" valueText={dec(p)} value={p} min={-6} max={6} step={0.25} onChange={v => setP(v, y, Math.sign(v) !== Math.sign(p))} fix={(v, dir) => nextP(v, dir, p)} />
      {zeroHit && <p className={f.warnLine}>{t('noZero')}</p>}
      <Choice label={t('presets')} value={preset} onChange={i => setP(presets[i][0], presets[i][1])} options={presets.map(([pp], i) => ({ key: i, label: equation(pp) }))} />
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{equation(p)}</span>
        <span className={f.line}>{t('focus')} F({dec(p)}, 0), {t('directrix')} x = {dec(-p)}</span>
        <span className={f.line}>P({dec(P.x)}, {dec(P.y)}): PF = {fixed(P.PF, 2)}, PH = {fixed(P.PH, 2)}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'focus-directrix': () => <FocusDirectrix />,
};
