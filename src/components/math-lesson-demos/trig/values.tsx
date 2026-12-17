import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { piText } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { dragK, quadrant, trigText } from './values-math';

// trig/values, step 0 (unit-circle): the point P on the unit circle at angle θ (steps of π/12, from −2π to 4π), the
// turn from the positive x-axis drawn as a spiral arrow (clockwise for a negative angle, a second ring past 2π), and
// cos θ, sin θ (P's coordinates) and tan θ (the slope of OP). Drag P round the circle (it keeps counting the turns).

const W = {
  title: { ja: '点 P を回して、cos と sin を読む', en: 'Turn P and read cos and sin', zh: '转动点 P，读出 cos 和 sin' },
  fig: { ja: '単位円と点 P', en: 'The unit circle and the point P', zh: '单位圆与点 P' },
  coords: { ja: 'P の座標 (cos θ, sin θ)', en: "P's coordinates (cos θ, sin θ)", zh: 'P 的坐标 (cos θ, sin θ)' },
  undef: { ja: '定義されない（直線 OP が縦になり、傾きがない）', en: 'not defined (the line OP is vertical: it has no slope)', zh: '无定义（直线 OP 竖直，没有斜率）' },
  q: { ja: '第{n}象限', en: 'Quadrant {n}', zh: '第{n}象限' },
  axis: { ja: '座標軸の上（象限の境目）', en: 'On an axis (between quadrants)', zh: '在坐标轴上（象限的分界）' },
  signs: { ja: '符号', en: 'Signs', zh: '符号' },
  none: { ja: 'なし', en: 'none', zh: '无' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  start: { ja: '最初 π/3', en: 'Start π/3', zh: '最初 π/3' },
  grip: { ja: '点 P（円に沿って動かすか、矢印キーで回す）', en: 'Point P (drag it round the circle, or turn it with the arrow keys)', zh: '点 P（沿圆拖动，或用方向键转动）' },
} satisfies Record<string, T3>;
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const ZH = ['', '一', '二', '三', '四'];
const PRESETS = [4, 8, 22, -4, 26] as const; // π/3 (start), 2π/3, 11π/6, −π/3, 13π/6

function UnitCircle() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [k, setK] = useState(4);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-1.4, 1.4], y: [-1.4, 1.4] }, Math.min(width, 340), { equal: true });
  const { X, Y } = fr;
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (_, x, y) => { if (Math.hypot(x, y) > 0.15) setK(old => dragK(old, Math.atan2(y, x))); } });
  const th = k * Math.PI / 12, c = Math.cos(th), s = Math.sin(th);
  const v = trigText(k), qd = quadrant(k);
  // The turn as a spiral: radius 0.22 at the start, 0.08 more for each full turn.
  const n = Math.max(2, Math.ceil(Math.abs(k) * 4));
  let spiral = '';
  for (let i = 0; i <= n; i++) {
    const a = th * i / n, rr = 0.22 + 0.08 * Math.abs(a) / (2 * Math.PI);
    spiral += `${i ? 'L' : 'M'}${X(rr * Math.cos(a)).toFixed(1)},${Y(rr * Math.sin(a)).toFixed(1)}`;
  }
  const endR = 0.22 + 0.08 * Math.abs(th) / (2 * Math.PI), back = th - Math.sign(th) * 0.18;
  const backR = 0.22 + 0.08 * Math.abs(back) / (2 * Math.PI);
  const qText = typeof qd === 'number' ? t('q').replace('{n}', loc === 'en' ? ROMAN[qd] : loc === 'zh' ? ZH[qd] : String(qd)) : t('axis');
  const sign = (text: string | null) => (text === null ? t('none') : text === '0' ? '0' : text.startsWith('−') ? '−' : loc === 'ja' ? '＋' : '+');
  const deg = k * 15;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: θ = ${piText(k, 12)}`} svgRef={svgRef} handlers={handlers} grid={{ step: 0.5, label: 1 }}>
          <circle cx={X(0)} cy={Y(0)} r={fr.sx} style={{ fill: 'none', stroke: C.text }} strokeWidth={1.5} />
          <Clipped>
            <line x1={X(-3 * c)} y1={Y(-3 * s)} x2={X(3 * c)} y2={Y(3 * s)} style={{ stroke: v.tan === null ? C.red : C.muted }} strokeWidth={1.2} strokeDasharray="3 5" />
          </Clipped>
          {k !== 0 && <>
            <path d={spiral} style={{ fill: 'none', stroke: C.orange }} strokeWidth={2} />
            <Arrow x1={X(backR * Math.cos(back))} y1={Y(backR * Math.sin(back))} x2={X(endR * Math.cos(th))} y2={Y(endR * Math.sin(th))} color={C.orange} width={2} head={8} />
          </>}
          <line x1={X(c)} y1={Y(s)} x2={X(c)} y2={Y(0)} style={{ stroke: C.blue }} strokeWidth={1.8} strokeDasharray="4 4" />
          <line x1={X(0)} y1={Y(0)} x2={X(c)} y2={Y(s)} style={{ stroke: C.text }} strokeWidth={2.5} />
          <line x1={X(0)} y1={Y(0)} x2={X(c)} y2={Y(0)} style={{ stroke: C.blue }} strokeWidth={4} opacity={0.7} />
          <line x1={X(c)} y1={Y(0)} x2={X(c)} y2={Y(s)} style={{ stroke: C.red }} strokeWidth={4} opacity={0.6} />
          <circle cx={X(c)} cy={Y(s)} r={7} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(c) + 14 * c + (c < -0.3 ? -2 : 0)} y={Y(s) - 14 * s + 5} anchor="middle" weight={700}>P</Label>
          <Grip id="P" cx={X(c)} cy={Y(s)} r={20} label={t('grip')} onNudge={(dx, dy) => setK(old => Math.min(48, Math.max(-24, old + (dx || dy))))}
            value={{ now: k, min: -24, max: 48, text: `θ = ${piText(k, 12)}` }} />
        </Plane>
      </div>
      <Choice label={t('presets')} value={k} onChange={setK} options={PRESETS.map(p => ({ key: p, label: p === 4 ? t('start') : piText(p, 12) }))} />
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t('coords')} = ({v.cos}, {v.sin})</span>
        <span className={f.line}>θ = <b>{piText(k, 12)}</b> ({deg}°)</span>
        {/* cos θ and sin θ in the colours of their segments on the figure (blue across, red up). */}
        <span className={f.line}><span style={{ color: C.blue, fontWeight: 700 }}>cos θ</span> = <b>{v.cos}</b> · <span style={{ color: C.red, fontWeight: 700 }}>sin θ</span> = <b>{v.sin}</b> · tan θ = <b>{v.tan ?? t('undef')}</b></span>
        <span className={f.line}>{qText} · {t('signs')}: sin {sign(v.sin)}, cos {sign(v.cos)}, tan {sign(v.tan)}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'unit-circle': () => <UnitCircle />,
};
