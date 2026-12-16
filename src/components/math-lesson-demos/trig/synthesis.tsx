import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, eqText, piText, snap } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, curve, f, frame, range, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { alpha, alphaText, combinedText, crests, rText, sumText } from './synthesis-math';

// trig/synthesis, step 2 (phasor): the point (a, b) and the arrow to it (length R, direction α) on the left; on the right
// (below on a phone) a sin x and b cos x (thin, dashed) and their sum (bold), always a sin wave of height R. Drag the
// point (steps of 0.5 in −4…4, never onto the origin) or pick an example.

const W = {
  title: { ja: '点 (a, b) を動かして、合成した波を見る', en: 'Move the point (a, b) and watch the combined wave', zh: '移动点 (a, b)，观察合成的波' },
  plane: { ja: '点 (a, b) と原点からの矢印', en: 'The point (a, b) and the arrow from the origin', zh: '点 (a, b) 与从原点出发的箭头' },
  graph: { ja: 'a sin x、b cos x とその和のグラフ', en: 'Graphs of a sin x, b cos x and their sum', zh: 'a sin x、b cos x 及其和的图像' },
  height: { ja: '高さ R', en: 'height R', zh: '高度 R' },
  origin: { ja: 'a = b = 0 では波にならないので合成できません', en: 'With a = b = 0 there is no wave, so it cannot be combined', zh: 'a = b = 0 时没有波，无法合成' },
  q: { ja: '点 (a, b) は第{n}象限', en: 'The point (a, b) is in quadrant {n}', zh: '点 (a, b) 在第{n}象限' },
  xp: { ja: '点 (a, b) は x 軸の正の部分', en: 'The point (a, b) is on the positive x-axis', zh: '点 (a, b) 在 x 轴正半轴上' },
  xn: { ja: '点 (a, b) は x 軸の負の部分', en: 'The point (a, b) is on the negative x-axis', zh: '点 (a, b) 在 x 轴负半轴上' },
  yp: { ja: '点 (a, b) は y 軸の正の部分', en: 'The point (a, b) is on the positive y-axis', zh: '点 (a, b) 在 y 轴正半轴上' },
  yn: { ja: '点 (a, b) は y 軸の負の部分', en: 'The point (a, b) is on the negative y-axis', zh: '点 (a, b) 在 y 轴负半轴上' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  grip: { ja: '点 (a, b)（ドラッグか矢印キーで動かす）', en: 'Point (a, b) (drag it or use the arrow keys)', zh: '点 (a, b)（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
const ROMAN = ['', 'I', 'II', 'III', 'IV'], ZH = ['', '一', '二', '三', '四'];
const SQ3 = Math.sqrt(3);
const PRESETS: readonly (readonly [number, number])[] = [[1, 1], [SQ3, 1], [3, 4], [-3, 0]];

function Phasor() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[a, b], setAB] = useState<readonly [number, number]>([1, 1]);
  const [blocked, setBlocked] = useState(false);
  const move = (x: number, y: number) => {
    const p: [number, number] = [clamp(snap(x, 0.5), -4, 4), clamp(snap(y, 0.5), -4, 4)];
    if (p[0] === 0 && p[1] === 0) { setBlocked(true); return; }
    setBlocked(false);
    setAB(p);
  };
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const pf = frame({ x: [-4.5, 4.5], y: [-4.5, 4.5] }, Math.min(width, 260), { equal: true });
  const gf = frame({ x: [-Math.PI, 2 * Math.PI], y: [-6, 6] }, width, { h: Math.round(Math.min(width * 0.62, 300)) });
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, pf, { onGrip: (_, x, y) => move(x, y) });
  const R = Math.hypot(a, b), al = alpha(a, b), at = alphaText(al);
  const { X, Y } = pf;
  // R's label: 12px off the arrow's middle, on the side that stays inside the plane.
  const nx = -b / R, ny = a / R; // a normal, in math axes
  let lx = X(a / 2) + nx * 12, ly = Y(b / 2) - ny * 12;
  if (lx < 14 || lx > pf.w - 14 || ly < 14 || ly > pf.h - 6) { lx = X(a / 2) - nx * 12; ly = Y(b / 2) + ny * 12; }
  let arc = '';
  for (let i = 0; i <= 40; i++) { const th = al * i / 40; arc += `${i ? 'L' : 'M'}${(X(0) + 28 * Math.cos(th)).toFixed(1)},${(Y(0) - 28 * Math.sin(th)).toFixed(1)}`; }
  const am = al / 2;
  const qn = a > 0 && b > 0 ? 1 : a < 0 && b > 0 ? 2 : a < 0 && b < 0 ? 3 : a > 0 && b < 0 ? 4 : 0;
  const where = qn ? t('q').replace('{n}', loc === 'en' ? ROMAN[qn] : loc === 'zh' ? ZH[qn] : String(qn))
    : t(b === 0 ? (a > 0 ? 'xp' : 'xn') : b > 0 ? 'yp' : 'yn');
  const peaks = crests(al);
  const preset = PRESETS.findIndex(p => Math.abs(p[0] - a) < 1e-9 && p[1] === b);
  const aText = Math.abs(a - SQ3) < 1e-9 ? '√3' : dec(a);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={pf} label={`${t('plane')}: (${aText}, ${dec(b)})`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <path d={arc} style={{ fill: 'none', stroke: C.orange }} strokeWidth={2} />
          {Math.abs(al) > 0.05 && <Label x={X(0) + 42 * Math.cos(am)} y={Y(0) - 42 * Math.sin(am) + 4} anchor="middle" color={C.orange} weight={700}>α</Label>}
          <Arrow x1={X(0)} y1={Y(0)} x2={X(a)} y2={Y(b)} color={C.text} width={2.8} />
          <Label x={lx} y={ly + 4} anchor="middle" weight={700}>R = {dec(R)}</Label>
          <circle cx={X(a)} cy={Y(b)} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(a) + (a >= 0 ? 9 : -9)} y={Y(b) + (b >= 0 ? -9 : 18)} anchor={a >= 0 ? 'start' : 'end'} color={C.blue} weight={700} px={X(a)} py={Y(b)}>({aText}, {dec(b)})</Label>
          <Grip id="ab" cx={X(a)} cy={Y(b)} r={20} label={t('grip')} onNudge={(dx, dy) => move(snap(a, 0.5) + dx * 0.5, b + dy * 0.5)}
            value={{ now: a, min: -4, max: 4, text: `(${aText}, ${dec(b)})` }} />
        </Plane>
      </div>
      {blocked && <p className={f.status} data-tone="warn">{t('origin')}</p>}
      <Choice label={t('presets')} value={preset} onChange={i => { setBlocked(false); setAB(PRESETS[i]); }}
        options={PRESETS.map((p, i) => ({ key: i, label: sumText(p[0], p[1]) }))} />
      <div className={f.svgWrap}>
        <Plane fr={gf} label={`${t('graph')}: ${sumText(a, b)}`} grid={{ xTicks: range(-2, 4).map(n => n * Math.PI / 2), xLabel: x => { const k = Math.round(x / (Math.PI / 2)); return k === 0 ? null : piText(k, 2); }, yLabel: 2 }}>
          <Clipped>
            <path d={curve(gf, x => a * Math.sin(x), gf.x0, gf.x1, 300)} style={{ fill: 'none', stroke: C.blue }} strokeWidth={1.6} strokeDasharray="4 4" />
            <path d={curve(gf, x => b * Math.cos(x), gf.x0, gf.x1, 300)} style={{ fill: 'none', stroke: C.orange }} strokeWidth={1.6} strokeDasharray="4 4" />
            <path d={curve(gf, x => a * Math.sin(x) + b * Math.cos(x), gf.x0, gf.x1, 300)} style={{ fill: 'none', stroke: C.green }} strokeWidth={3} />
          </Clipped>
          {peaks.map((x, i) => <g key={x}>
            <circle cx={gf.X(x)} cy={gf.Y(R)} r={5} style={{ fill: C.green, stroke: C.bg }} strokeWidth={2} />
            {i === 0 && <Label x={gf.X(x) + 8} y={gf.Y(R) - 8} color={C.green} weight={700} px={gf.X(x)} py={gf.Y(R)}>{t('height')} = {dec(R)}</Label>}
          </g>)}
        </Plane>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{sumText(a, b)} = {combinedText(a, b)}</span>
        {/* The decimal only where the exact value is a root or a fraction: "= 5", "= √2 ≈ 1.41", "= 1/2 = 0.5". */}
        <span className={f.line}>R = √(a² + b²) = <b>{rText(a, b)}</b>{rText(a, b) === dec(R) ? '' : ` ${eqText(R, 2, '≈')}`}</span>
        <span className={f.line}>α = <b>{at.text}</b>{at.special && Math.abs(al) > 1e-12 ? ` ≈ ${dec(al)} rad` : ''}</span>
        <span className={f.line}>{where}</span>
        <span className={f.line}><span style={{ color: C.blue }}>a sin x</span> · <span style={{ color: C.orange }}>b cos x</span> · <b style={{ color: C.green }}>a sin x + b cos x</b></span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'phasor': () => <Phasor />,
};
