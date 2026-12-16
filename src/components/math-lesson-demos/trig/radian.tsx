import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, exact, fixed, piOf } from '../linear-function/kit/format';
import { C, Card, Choice, Grip, Label, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { arcTicks, dragAngle } from './radian-math';

// trig/radian, step 0 (arc): a sector of radius r and central angle θ; along its arc, a tick every radius-length (1, 2,
// 3, …) and what is left over, so the arc reads as θ radii. θ (steps of π/12, or exactly 1 rad from its button) by the
// stepper or by dragging the arc's end round the circle; r by its stepper.

const W = {
  title: { ja: '弧の長さを、半径の何倍かで読む', en: 'Read the arc as a number of radii', zh: '用半径的倍数读弧长' },
  fig: { ja: '扇形と弧', en: 'A sector and its arc', zh: '扇形与弧' },
  theta: { ja: '中心角 θ', en: 'Central angle θ', zh: '圆心角 θ' },
  r: { ja: '半径 r', en: 'Radius r', zh: '半径 r' },
  deg: { ja: '度数', en: 'In degrees', zh: '角度' },
  arc: { ja: '弧の長さ l = rθ', en: 'Arc length l = rθ', zh: '弧长 l = rθ' },
  area: { ja: '扇形の面積 S = r²θ/2', en: 'Sector area S = r²θ/2', zh: '扇形面积 S = r²θ/2' },
  zero: { ja: 'θ = 0：扇形はなく、半径が1本だけ', en: 'θ = 0: no sector, only one radius', zh: 'θ = 0 时没有扇形，只有一条半径' },
  one: { ja: '1 ラジアン', en: '1 radian', zh: '1 弧度' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  grip: { ja: '弧の端（円に沿って動かすと θ が変わる）', en: 'End of the arc (move it round the circle to change θ)', zh: '弧的端点（沿圆移动改变 θ）' },
} satisfies Record<string, T3>;
const STEP = Math.PI / 12, TWO_PI = 2 * Math.PI;

function Arc() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [theta, setTheta] = useState(Math.PI / 3);
  const [r, setR] = useState(2);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-3.5, 3.5], y: [-3.5, 3.5] }, Math.min(width, 340), { equal: true });
  const { X, Y } = fr;
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (_, x, y) => setTheta(old => dragAngle(old, Math.atan2(y, x))) });
  const k = Math.round(theta / STEP), onGrid = Math.abs(k * STEP - theta) < 1e-9;
  const px = (a: number, rr = r) => [X(rr * Math.cos(a)), Y(rr * Math.sin(a))] as const;
  const [ex, ey] = px(theta);
  const big = theta > Math.PI ? 1 : 0;
  const full = theta >= TWO_PI - 1e-9;
  const sector = full ? '' : `M${X(0)},${Y(0)}L${px(0)[0]},${px(0)[1]}A${r * fr.sx},${r * fr.sx} 0 ${big} 0 ${ex},${ey}Z`;
  const arcPath = full ? '' : `M${px(0)[0]},${px(0)[1]}A${r * fr.sx},${r * fr.sx} 0 ${big} 0 ${ex},${ey}`;
  const ticks = arcTicks(theta);
  const pi = piOf(theta);
  const presets = [{ key: 'one', v: 1, label: t('one') }, { key: 'half', v: Math.PI / 2, label: 'π/2' }, { key: 'pi', v: Math.PI, label: 'π' }, { key: 'full', v: TWO_PI, label: '2π' }];
  const preset = presets.find(o => Math.abs(o.v - theta) < 1e-9)?.key ?? null;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: θ = ${pi ?? dec(theta)}, r = ${dec(r)}`} svgRef={svgRef} handlers={handlers} grid={false}>
          <circle cx={X(0)} cy={Y(0)} r={r * fr.sx} style={{ fill: 'none', stroke: C.line }} strokeWidth={1.5} />
          <line x1={X(-3.4)} x2={X(3.4)} y1={Y(0)} y2={Y(0)} className={f.sLine} />
          <line x1={X(0)} x2={X(0)} y1={Y(-3.4)} y2={Y(3.4)} className={f.sLine} />
          {theta > 0 && (full
            ? <circle cx={X(0)} cy={Y(0)} r={r * fr.sx} className={f.fSoft} />
            : <path d={sector} className={f.fSoft} />)}
          {theta > 0 && (full
            ? <circle cx={X(0)} cy={Y(0)} r={r * fr.sx} style={{ fill: 'none', stroke: C.blue }} strokeWidth={4} />
            : <path d={arcPath} style={{ fill: 'none', stroke: C.blue }} strokeWidth={4} strokeLinecap="round" />)}
          <line x1={X(0)} y1={Y(0)} x2={px(0)[0]} y2={px(0)[1]} style={{ stroke: C.orange }} strokeWidth={2.5} />
          {theta > 0 && <line x1={X(0)} y1={Y(0)} x2={ex} y2={ey} style={{ stroke: C.text }} strokeWidth={2} />}
          <Label x={(X(0) + px(0)[0]) / 2} y={Y(0) + 16} anchor="middle" color={C.orange} weight={700}>r</Label>
          {ticks.marks.map(n => {
            const [a1, b1] = px(n, r - 0.16), [a2, b2] = px(n, r + 0.16), [lx, ly] = px(n, r + 0.42);
            return <g key={n}>
              <line x1={a1} y1={b1} x2={a2} y2={b2} style={{ stroke: C.text }} strokeWidth={2} />
              <Label x={lx} y={ly + 4} anchor="middle" weight={700}>{n}</Label>
            </g>;
          })}
          {ticks.rest > 0.005 && theta > 0 && (() => { const [lx, ly] = px(theta - Math.min(ticks.rest, 0.5) / 2, r - 0.45); return <Label x={lx} y={ly + 4} anchor="middle" color={C.blue} size={11} weight={700}>{fixed(ticks.rest, 2)}</Label>; })()}
          <circle cx={ex} cy={ey} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
          <circle cx={X(0)} cy={Y(0)} r={3} style={{ fill: C.text }} />
          <Grip id="end" cx={ex} cy={ey} r={20} label={t('grip')} onNudge={(dx, dy) => setTheta(old => Math.min(TWO_PI, Math.max(0, (Math.round(old / STEP) + (dx || dy)) * STEP)))}
            value={{ now: theta, min: 0, max: TWO_PI, text: `θ = ${pi ?? dec(theta)}` }} />
        </Plane>
      </div>
      <div>
        <Stepper label={t('theta')} valueText={pi ?? dec(theta)} value={onGrid ? k : theta / STEP} min={0} max={24} step={1} onChange={x => setTheta(x * STEP)} />
        <Stepper label={t('r')} valueText={dec(r)} value={r} min={1} max={3} step={0.5} onChange={setR} />
      </div>
      <Choice label={t('presets')} value={preset} onChange={key => setTheta(presets.find(o => o.key === key)!.v)} options={presets.map(o => ({ key: o.key, label: o.label }))} />
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>θ = {pi && pi !== '0' ? `${pi} ≈ ` : ''}{fixed(theta, 2)} rad</span>
        <span className={f.line}>{t('deg')} {(theta * 180 / Math.PI).toFixed(1)}°</span>
        <span className={f.line}>{t('arc')} {exact(r * theta, 2) ? '=' : '≈'} <b>{fixed(r * theta, 2)}</b></span>
        <span className={f.line}>{t('area')} {exact(r * r * theta / 2, 2) ? '=' : '≈'} <b>{fixed(r * r * theta / 2, 2)}</b></span>
        {theta === 0 && <span className={f.line}>{t('zero')}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'arc': () => <Arc />,
};
