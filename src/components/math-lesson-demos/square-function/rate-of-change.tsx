import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, lineAcross, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';

// square-function/rate-of-change, step 1 (secant): two points P (x = p) and Q (x = q) on y = ax² and the line through them;
// the change in x, the change in y and the rate of change (their quotient, the line's slope). p and q by the steppers or by
// dragging P and Q sideways along the curve; "check with the shortcut" shows a(p + q).

const W = {
  title: { ja: '2点を動かして、変化の割合を求める', en: 'Move two points and find the rate of change', zh: '移动两点，求变化率' },
  fig: { ja: '放物線と2点 P、Q を通る直線', en: 'The parabola and the line through P and Q', zh: '抛物线和经过 P、Q 两点的直线' },
  fn: { ja: '関数', en: 'Function', zh: '函数' },
  dx: { ja: 'x の増加量', en: 'Change in x:', zh: 'x 的增加量' },
  dy: { ja: 'y の増加量', en: 'Change in y:', zh: 'y 的增加量' },
  rate: { ja: '変化の割合', en: 'Rate of change:', zh: '变化率' },
  same: { ja: '2 点が重なると x の増加量が 0 になり、変化の割合は求められない', en: 'When the two points coincide the change in x is 0, so there is no rate of change', zh: '两点重合时 x 的增加量为 0，无法求变化率' },
  flat: { ja: 'p + q = 0 なので、直線は水平です', en: 'p + q = 0, so the line is horizontal', zh: 'p + q = 0，所以直线是水平的' },
  check: { ja: '近道で確かめる', en: 'Check with the shortcut', zh: '用捷径验证' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  from: { ja: '{p} から {q}', en: 'from {p} to {q}', zh: '从 {p} 到 {q}' },
  grip: { ja: '点 {v}（左右に動かす）', en: 'Point {v} (move it left or right)', zh: '点 {v}（左右移动）' },
} satisfies Record<string, T3>;
const FNS = [{ a: 1, text: 'y = x²', coef: '1' }, { a: 0.5, text: 'y = ½x²', coef: '1/2' }, { a: -0.5, text: 'y = −½x²', coef: '−1/2' }] as const;
const paren = (x: number) => (x < 0 ? `(${dec(x, 3)})` : dec(x, 3));

function Secant() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [fi, setFi] = useState(0);
  const [[p, q], setPQ] = useState<[number, number]>([1, 3]);
  const [shown, setShown] = useState(false);
  const a = FNS[fi].a, fx = (x: number) => a * x * x;
  const change = (next: [number, number]) => { setPQ(next); setShown(false); };
  const sn = (x: number) => clamp(snap(x, 0.5), -3, 3);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 420);
  const fr = frame({ x: [-4, 4], y: [-10, 10] }, w, { h: Math.round(Math.min(w * 1.15, 440)) });
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (key, x) => { const v = sn(x); if ((key === 'P' ? p : q) !== v) change(key === 'P' ? [v, q] : [p, v]); } });
  const { X, Y } = fr;
  const dx = q - p, dy = fx(q) - fx(p), same = dx === 0, rate = same ? 0 : dy / dx;
  const fill = (s: string, map: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => map[k]);
  // The dotted run from P across to below (or above) Q, then up (or down) to Q; the labels kept off the points.
  const cx = X(q), cy = Y(fx(p));
  const presets = [[2, 3], [-2, 2]] as const;
  const preset = presets.findIndex(pp => pp[0] === p && pp[1] === q);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: ${FNS[fi].text}, p = ${dec(p)}, q = ${dec(q)}`} svgRef={svgRef} handlers={handlers} grid={{ yLabel: 2 }}>
          <Clipped>
            <path d={curve(fr, fx)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={2.5} />
            {!same && <line {...lineAcross(fr, rate, fx(p) - rate * p)} style={{ stroke: C.orange }} strokeWidth={2.2} />}
          </Clipped>
          {!same && <>
            <line x1={X(p)} y1={cy} x2={cx} y2={cy} style={{ stroke: C.text }} strokeWidth={1.6} strokeDasharray="4 4" />
            <line x1={cx} y1={cy} x2={cx} y2={Y(fx(q))} style={{ stroke: C.text }} strokeWidth={1.6} strokeDasharray="4 4" />
            <Label x={(X(p) + cx) / 2} y={cy + (dy >= 0 ? 17 : -8)} anchor="middle" size={12}>{dec(dx)}</Label>
            <Label x={cx + (dx > 0 ? 7 : -7)} y={(cy + Y(fx(q))) / 2 + 4} anchor={dx > 0 ? 'start' : 'end'} size={12}>{dec(dy, 3)}</Label>
          </>}
          {[['P', p], ['Q', q]].map(([name, x]) => {
            const v = x as number;
            return <g key={name as string}>
              <circle cx={X(v)} cy={Y(fx(v))} r={6} style={{ fill: name === 'P' ? C.text : C.orange, stroke: C.bg }} strokeWidth={2} />
              <Label x={X(v) + (name === 'P' ? -10 : 10)} y={Y(fx(v)) - 8} anchor={name === 'P' ? 'end' : 'start'} weight={700} px={X(v)} py={Y(fx(v))}>{name as string}</Label>
            </g>;
          })}
          <Grip id="P" cx={X(p)} cy={Y(fx(p))} r={18} label={fill(t('grip'), { v: 'P' })} onNudge={d => change([sn(p + d * 0.5), q])} axis="x"
            value={{ now: p, min: -3, max: 3, text: `p = ${dec(p)}` }} />
          <Grip id="Q" cx={X(q)} cy={Y(fx(q))} r={18} label={fill(t('grip'), { v: 'Q' })} onNudge={d => change([p, sn(q + d * 0.5)])} axis="x"
            value={{ now: q, min: -3, max: 3, text: `q = ${dec(q)}` }} />
        </Plane>
      </div>
      <Choice label={t('fn')} value={fi} onChange={i => { setFi(i); setShown(false); }} options={FNS.map((fn, i) => ({ key: i, label: fn.text }))} />
      <div>
        <Stepper label="p" valueText={dec(p)} value={p} min={-3} max={3} step={0.5} onChange={x => change([x, q])} />
        <Stepper label="q" valueText={dec(q)} value={q} min={-3} max={3} step={0.5} onChange={x => change([p, x])} />
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => change([...presets[i]])}
        options={presets.map((pp, i) => ({ key: i, label: fill(t('from'), { p: dec(pp[0]), q: dec(pp[1]) }) }))} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>p = {dec(p)}, q = {dec(q)}</span>
        <span className={f.line}>{t('dy')} {dec(fx(q), 3)} − {paren(fx(p))} = {dec(dy, 3)}</span>
        <span className={f.line}>{t('dx')} {dec(q)} − {paren(p)} = {dec(dx)}</span>
        {same ? <span className={f.warnLine}>{t('same')}</span>
          : <span className={f.big}>{t('rate')} {dec(dy, 3)} ÷ {paren(dx)} = {dec(rate, 3)}</span>}
        {!same && p + q === 0 && <span className={f.line}>{t('flat')}</span>}
        {shown && !same && <span className={f.line} style={{ color: 'var(--success)', fontWeight: 700 }}>a(p + q) = {FNS[fi].coef} × ({dec(p)} + {paren(q)}) = {dec(a * (p + q), 3)}</span>}
      </p>
      <div className={f.row}><button type="button" className={f.button} disabled={same} aria-expanded={shown} onClick={() => setShown(true)}>{t('check')}</button></div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'secant': () => <Secant />,
};
