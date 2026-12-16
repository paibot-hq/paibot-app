import { useId, useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, fixed } from '../linear-function/kit/format';
import { C, Card, Choice, Grip, Plane, Stepper, curve, f, frame, range, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { area, pdf } from './normal-math';

// distributions/normal, step 1 (area): the density of N(μ, σ²) over μ ± 4σ, and the area under it between the ends a and
// b (dragged on the axis, on steps of 0.1σ), which is P(a ≤ X ≤ b). An end at the window's edge stands for the whole tail.

const W = {
  title: { ja: '曲線の下の面積が、確率になる', en: 'The area under the curve is the probability', zh: '曲线下的面积就是概率' },
  fig: { ja: '正規分布の曲線と、区間の下の面積', en: 'The normal curve and the area over the interval', zh: '正态分布曲线与区间下的面积' },
  fixY: { ja: '縦軸を固定', en: 'Fix the vertical axis', zh: '固定纵轴' },
  presets: { ja: '区間', en: 'Interval', zh: '区间' },
  above: { ja: 'μ + 2σ 以上', en: 'μ + 2σ and above', zh: 'μ + 2σ 以上' },
  point: { ja: '1点だけの確率は 0 です', en: 'The probability of a single point is 0', zh: '单独一点的概率是 0' },
  gripA: { ja: '区間の左端 a（ドラッグか左右の矢印キーで動かす）', en: 'Left end a (drag it or use the left and right arrow keys)', zh: '区间左端 a（拖动或用左右方向键移动）' },
  gripB: { ja: '区間の右端 b（ドラッグか左右の矢印キーで動かす）', en: 'Right end b (drag it or use the left and right arrow keys)', zh: '区间右端 b（拖动或用左右方向键移动）' },
} satisfies Record<string, T3>;
const PRESETS = [[-10, 10], [-20, 20], [-30, 30], [20, 40]] as const;

function Area() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [mu, setMu] = useState(172);
  const [sigma, setSigma] = useState(5);
  const [[ka, kb], setK] = useState<readonly [number, number]>([0, 16]); // the ends, in tenths of σ from μ
  const [fixY, setFixY] = useState(false);
  const boxId = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const peak = 1 / (sigma * Math.sqrt(2 * Math.PI));
  const top = fixY ? 0.22 : 1.15 * peak;
  const w = Math.min(width, 520);
  // 84px under the axis hold its numbers and the two grips (b's 32px lower when they are close); 16px at each side keep an
  // end's grip and number whole at μ ± 4σ.
  const PAD = 16, H = Math.round(Math.min(w * 0.8, 380)), below = 84 / (H - 2 * PAD - 84);
  const fr = frame({ x: [mu - 4 * sigma, mu + 4 * sigma], y: [-below * top, top] }, w, { equal: false, h: H, pad: PAD });
  const { X, Y } = fr;
  const xa = mu + (ka / 10) * sigma, xb = mu + (kb / 10) * sigma;
  const toK = (x: number) => Math.round(((x - mu) / sigma) * 10);
  const put = (key: string, x: number) => setK(([a, b]) => (key === 'a' ? [clamp(toK(x), -40, b), b] : [a, clamp(toK(x), a, 40)]));
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (key, x) => put(key, x) });
  const { p, tail } = area(ka, kb);
  const fn = (x: number) => pdf(x, mu, sigma);
  let shade = '';
  if (kb > ka) {
    const n = 100;
    shade = `M${X(xa)},${Y(0)}`;
    for (let i = 0; i <= n; i++) { const x = xa + ((xb - xa) * i) / n; shade += `L${X(x).toFixed(1)},${Y(fn(x)).toFixed(1)}`; }
    shade += `L${X(xb)},${Y(0)}Z`;
  }
  const yStep = top > 0.1 ? 0.05 : top > 0.04 ? 0.02 : 0.01;
  const close = X(xb) - X(xa) < 32;
  const gy = Y(0) + 18; // the grips sit under the axis numbers
  const preset = PRESETS.findIndex(([a, b]) => a === ka && b === kb);
  const z = (k: number) => fixed(k / 10, 2);
  const prob = tail === 'atLeast' ? `P(X ≥ ${dec(xa)})` : tail === 'atMost' ? `P(X ≤ ${dec(xb)})` : tail === 'all' ? 'P(−∞ < X < ∞)' : `P(${dec(xa)} ≤ X ≤ ${dec(xb)})`;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: N(${mu}, ${dec(sigma)}²), ${prob} = ${fixed(p, 4)}`} svgRef={svgRef} handlers={handlers}
          grid={{ xTicks: range(-4, 4).map(j => mu + j * sigma), xLabel: () => null, yStep, yLabel: 2 * yStep }}>
          {/* The grid stops at the axis: the strip under it is the card's colour. */}
          <rect x={0} y={Y(0)} width={fr.w} height={fr.h - Y(0)} style={{ fill: C.bg }} />
          <line x1={X(fr.x0)} y1={Y(0)} x2={X(fr.x1)} y2={Y(0)} className={f.sMuted} strokeWidth={1.2} />
          {range(-4, 4).map(j => <text key={j} x={X(mu + j * sigma)} y={Y(0) + 13} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{dec(mu + j * sigma)}</text>)}
          {shade && <path d={shade} style={{ fill: C.blue }} fillOpacity={0.3} />}
          <path d={curve(fr, fn)} style={{ fill: 'none', stroke: C.text }} strokeWidth={2.4} />
          <line x1={X(mu)} y1={Y(0)} x2={X(mu)} y2={Y(peak)} style={{ stroke: C.muted }} strokeWidth={1} strokeDasharray="3 4" />
          {[['a', xa, 0], ['b', xb, close ? 32 : 0]].map(([key, x, dy]) => (
            <g key={key as string}>
              <line x1={X(x as number)} y1={Y(fn(x as number))} x2={X(x as number)} y2={gy + 8 + (dy as number)} style={{ stroke: C.blue }} strokeWidth={2} />
              <circle cx={X(x as number)} cy={gy + 14 + (dy as number)} r={14} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
              <text x={X(x as number)} y={gy + 19 + (dy as number)} textAnchor="middle" style={{ fill: C.bg, fontSize: 14, fontWeight: 700 }}>{key as string}</text>
              <Grip id={key as string} cx={X(x as number)} cy={gy + 14 + (dy as number)} r={20} label={key === 'a' ? t('gripA') : t('gripB')} axis="x"
                value={{ now: x as number, min: mu - 4 * sigma, max: mu + 4 * sigma, text: `${key as string} = ${dec(x as number)}` }}
                onNudge={dx => dx && setK(([a, b]) => (key === 'a' ? [clamp(a + dx, -40, b), b] : [a, clamp(b + dx, a, 40)]))} />
            </g>
          ))}
        </Plane>
      </div>
      <Stepper label="μ" valueText={dec(mu)} value={mu} min={150} max={190} step={1} onChange={setMu} />
      <Stepper label="σ" valueText={dec(sigma)} value={sigma} min={2} max={10} step={0.5} onChange={setSigma} />
      <label htmlFor={boxId} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer' }}>
        <input id={boxId} type="checkbox" checked={fixY} onChange={e => setFixY(e.target.checked)} style={{ width: 22, height: 22 }} />
        {t('fixY')}
      </label>
      <Choice label={t('presets')} value={preset} onChange={i => setK(PRESETS[i])} options={[{ key: 0, label: 'μ ± σ' }, { key: 1, label: 'μ ± 2σ' }, { key: 2, label: 'μ ± 3σ' }, { key: 3, label: t('above') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>a = {dec(xa)} (z = {z(ka)}), b = {dec(xb)} (z = {z(kb)})</span>
        <span className={f.big}>{prob} = {fixed(p, 4)}</span>
        {ka === kb && tail === 'between' && <span className={f.line}>{t('point')}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'area': () => <Area />,
};
