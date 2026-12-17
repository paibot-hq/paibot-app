import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, eqText, fixed, vec } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, f, frame, lineAcross, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { LIM, atAngle, bOf, dists, nearest, type Kind } from './ellipse-hyperbola-math';

// conic/ellipse-hyperbola, step 1 (foci): an ellipse or a hyperbola with foci F(c, 0), F'(−c, 0); a and c set below, the
// point P dragged along the curve, PF and PF' drawn with their lengths. Their sum (ellipse) or the absolute difference
// (hyperbola) is always 2a.

const W = {
  title: { ja: '焦点までの距離の和（差）は、いつも 2a', en: 'The sum (or difference) of the distances to the foci is always 2a', zh: '到两焦点距离之和（差）总是 2a' },
  fig: { ja: '曲線と焦点 F、F′、曲線上の点 P', en: "The curve, the foci F and F′, and the point P on it", zh: '曲线、焦点 F 与 F′、曲线上的点 P' },
  kind: { ja: '曲線', en: 'Curve', zh: '曲线' },
  ellipse: { ja: '楕円', en: 'Ellipse', zh: '椭圆' },
  hyperbola: { ja: '双曲線', en: 'Hyperbola', zh: '双曲线' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  circle: { ja: '円（c = 0）', en: 'Circle (c = 0)', zh: '圆（c = 0）' },
  needLess: { ja: '楕円では c < a', en: 'For an ellipse, c < a', zh: '椭圆中 c < a' },
  needMore: { ja: '双曲線では c > a', en: 'For a hyperbola, c > a', zh: '双曲线中 c > a' },
  isCircle: { ja: 'c = 0 では円', en: 'With c = 0 it is a circle', zh: 'c = 0 时是圆' },
  center: { ja: 'F = F′（中心）', en: 'F = F′ (center)', zh: 'F = F′（中心）' },
  sum: { ja: '和', en: 'sum', zh: '和' },
  grip: { ja: '点 P（曲線にそってドラッグ、矢印キーでも動かす）', en: 'Point P (drag it along the curve, or use the arrow keys)', zh: '点 P（沿曲线拖动，或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const sq = (x: number) => dec(x * x);

function Foci() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [kind, setKind] = useState<Kind>('ellipse');
  const [a, setA] = useState(3);
  const [c, setC] = useState(2);
  const [P, setP] = useState<V>([2, 5 / 3]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-7, 7], y: [-7, 7] }, Math.min(width, 480), { equal: true });
  const { X, Y } = fr;
  const b = bOf(kind, a, c);
  // A change of the curve keeps P's direction from the origin.
  const change = (k: Kind, na: number, nc: number) => {
    setKind(k); setA(na); setC(nc);
    setP(atAngle(k, na, bOf(k, na, nc), Math.atan2(P[1], P[0])));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (_, x, y) => setP(nearest(kind, a, b, [x, y])) });
  // Arrow keys move P a little along the curve.
  const nudge = (dx: number, dy: number) => {
    const s = 0.12 * (dx || dy);
    if (kind === 'ellipse') { const t0 = Math.atan2(P[1] / b, P[0] / a) + s; setP([a * Math.cos(t0), b * Math.sin(t0)]); }
    else setP(nearest(kind, a, b, [P[0], P[1] + 0.25 * (dy || dx)]));
  };
  const valid = (k: Kind, na: number, nc: number) => (k === 'ellipse' ? nc < na : nc > na);
  const [pf, pf2] = dists(P, c);
  const ell = kind === 'ellipse';
  // The curve.
  let path = '';
  if (ell) {
    for (let i = 0; i <= 160; i++) { const u = (2 * Math.PI * i) / 160; path += `${i ? 'L' : 'M'}${X(a * Math.cos(u)).toFixed(1)},${Y(b * Math.sin(u)).toFixed(1)}`; }
  } else {
    for (const side of [1, -1]) for (let i = 0; i <= 120; i++) {
      const y = -8 + (16 * i) / 120, x = side * a * Math.sqrt(1 + (y / b) ** 2);
      path += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
    }
  }
  // Length labels 12px out from the middle of each segment, away from the third corner of the triangle P F F'.
  type Spot = [number, number, 'start' | 'middle' | 'end'];
  const lab = (from: V, other: V): Spot => {
    const mx = (P[0] + from[0]) / 2, my = (P[1] + from[1]) / 2;
    const dx = X(from[0]) - X(P[0]), dy = Y(from[1]) - Y(P[1]), n = Math.hypot(dx, dy) || 1;
    let nx = -dy / n, ny = dx / n;
    if ((X(other[0]) - X(mx)) * nx + (Y(other[1]) - Y(my)) * ny > 0) { nx = -nx; ny = -ny; }
    return [X(mx) + nx * 12, Y(my) + ny * 12 + 4, nx > 0.3 ? 'start' : nx < -0.3 ? 'end' : 'middle'];
  };
  const F: V = [c, 0], F2: V = [-c, 0];
  const l1 = lab(F, F2), l2 = lab(F2, F);
  if (Math.hypot(l1[0] - l2[0], l1[1] - l2[1]) < 16) l2[1] += 16;
  const atEdge = ell ? c + 0.5 >= a : c - 0.5 <= a;
  const preset = ell && a === 3 && c === 2 ? 0 : ell && a === 3 && c === 0 ? 1 : !ell && a === 2 && c === 3 ? 2 : -1;
  const presets: [Kind, number, number][] = [['ellipse', 3, 2], ['ellipse', 3, 0], ['hyperbola', 2, 3]];
  const inside = Math.abs(P[0]) <= LIM + 1e-9 && Math.abs(P[1]) <= LIM + 1e-9;
  return (
    <Card title={t('title')}>
      <Choice label={t('kind')} value={kind} onChange={k => change(k, a, k === 'hyperbola' ? (c <= a ? a + 1 : c) : (c >= a ? a - 0.5 : c))} options={[{ key: 'ellipse', label: t('ellipse') }, { key: 'hyperbola', label: t('hyperbola') }]} />
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: a = ${dec(a)}, c = ${dec(c)}, P ${vec(P)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>
            {!ell && <>
              <line {...lineAcross(fr, b / a, 0)} style={{ stroke: C.muted }} strokeWidth={1.3} strokeDasharray="4 4" />
              <line {...lineAcross(fr, -b / a, 0)} style={{ stroke: C.muted }} strokeWidth={1.3} strokeDasharray="4 4" />
            </>}
            <path d={path} style={{ fill: 'none', stroke: C.text }} strokeWidth={2.4} />
          </Clipped>
          <line x1={X(P[0])} y1={Y(P[1])} x2={X(c)} y2={Y(0)} style={{ stroke: C.blue }} strokeWidth={3} />
          {c > 0 && <line x1={X(P[0])} y1={Y(P[1])} x2={X(-c)} y2={Y(0)} style={{ stroke: C.orange }} strokeWidth={3} />}
          {c > 0 ? <>
            <circle cx={X(c)} cy={Y(0)} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
            <circle cx={X(-c)} cy={Y(0)} r={6} style={{ fill: C.orange, stroke: C.bg }} strokeWidth={2} />
            <Label x={X(c)} y={Y(0) + 30} anchor="middle" color={C.blue} weight={700}>F</Label>
            <Label x={X(-c)} y={Y(0) + 30} anchor="middle" color={C.orange} weight={700}>F′</Label>
            <Label x={l1[0]} y={l1[1]} anchor={l1[2]} color={C.blue}>{fixed(pf, 2)}</Label>
            <Label x={l2[0]} y={l2[1]} anchor={l2[2]} color={C.orange}>{fixed(pf2, 2)}</Label>
          </> : <>
            <circle cx={X(0)} cy={Y(0)} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
            <Label x={X(0)} y={Y(0) + 30} anchor="middle" color={C.blue} weight={700}>{t('center')}</Label>
            <Label x={l1[0]} y={l1[1]} anchor={l1[2]} color={C.blue}>{fixed(pf, 2)}</Label>
          </>}
          {inside && <>
            <circle cx={X(P[0])} cy={Y(P[1])} r={9} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
            <Label x={X(P[0]) + 12} y={Y(P[1]) - 12} weight={700} px={X(P[0])} py={Y(P[1])}>P</Label>
            <Grip id="P" cx={X(P[0])} cy={Y(P[1])} label={t('grip')} onNudge={nudge} value={{ now: P[0], min: -LIM, max: LIM, text: `P${vec(P)}` }} />
          </>}
        </Plane>
      </div>
      <Stepper label="a" valueText={dec(a)} value={a} min={1} max={5} step={0.5} onChange={na => change(kind, na, c)} fix={(v) => (valid(kind, v, c) ? v : a)} />
      <Stepper label="c" valueText={dec(c)} value={c} min={0} max={6} step={0.5} onChange={nc => change(kind, a, nc)} fix={(v) => (valid(kind, a, v) ? v : c)} />
      {atEdge && <p className={f.readout}>{ell ? t('needLess') : t('needMore')}</p>}
      <Choice label={t('presets')} value={preset} onChange={i => { const [k, na, nc] = presets[i]; change(k, na, nc); if (i === 0) setP([2, 5 / 3]); }}
        options={[{ key: 0, label: `${t('ellipse')} x²/9 + y²/5 = 1` }, { key: 1, label: t('circle') }, { key: 2, label: `${t('hyperbola')} x²/4 − y²/5 = 1` }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>x²/{sq(a)} {ell ? '+' : '−'} y²/{sq(b)} = 1</span>
        <span className={f.line}>a = {dec(a)}, b = {ell ? '√(a² − c²)' : '√(c² − a²)'} {eqText(b, 2, '≈')}, c = {dec(c)}</span>
        <span className={f.line}>{ell ? `c² = a² − b²: ${sq(c)} = ${sq(a)} − ${sq(b)}` : `c² = a² + b²: ${sq(c)} = ${sq(a)} + ${sq(b)}`}</span>
        {c === 0
          ? <span className={f.big}>PF = PF′ = a = {fixed(pf, 2)}, {t('sum')} 2a = {dec(2 * a)}</span>
          : <span className={f.big}>{ell ? `PF + PF′ = ${fixed(pf, 2)} + ${fixed(pf2, 2)} = ${fixed(pf + pf2, 2)}` : `|PF − PF′| = |${fixed(pf, 2)} − ${fixed(pf2, 2)}| = ${fixed(Math.abs(pf - pf2), 2)}`} = 2a</span>}
        {ell && c === 0 && <span className={f.line}>{t('isCircle')}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'foci': () => <Foci />,
};
