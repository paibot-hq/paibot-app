import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, f, frame, range, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { coords } from './basis-math';

// vector-space/basis, step 1 (coords): the basis b₁ (blue), b₂ (orange) and the slanted grid of their integer multiples
// over the usual one; the point P, dragged on the 0.5 grid, and its path O → a·b₁ → a·b₁ + b·b₂ = P. The readout gives
// P's usual coordinates and its coordinates (a, b) with respect to b₁, b₂. With det = 0 there is no basis.

const W = {
  title: { ja: '基底を変えると、同じ点の座標が変わる', en: 'Change the basis and the same point gets new coordinates', zh: '换一组基，同一个点的坐标就变了' },
  fig: { ja: '基底 b₁、b₂ の斜めの方眼と点 P', en: 'The slanted grid of the basis b₁, b₂ and the point P', zh: '基 b₁、b₂ 的斜网格与点 P' },
  presets: { ja: '基底の例', en: 'Example bases', zh: '基的示例' },
  std: { ja: '標準基底', en: 'Standard basis', zh: '标准基' },
  slant: { ja: '斜めの基底', en: 'Slanted basis', zh: '斜的基' },
  notBasis: { ja: '基底でない', en: 'Not a basis', zh: '不是基' },
  usual: { ja: 'P の普通の座標', en: 'P in the usual coordinates', zh: 'P 的普通坐标' },
  inBasis: { ja: '基底 b₁, b₂ に関する座標', en: 'Coordinates with respect to b₁, b₂', zh: '关于基 b₁, b₂ 的坐标' },
  outside: { ja: '途中の点 a·b₁ は図の外です', en: 'The midway point a·b₁ is outside the figure', zh: '中途的点 a·b₁ 在图外' },
  none: {
    ja: 'b₁ と b₂ が同じ直線の上にある（または零ベクトルを含む）ので基底ではありません。P を表す係数は、ないか無数にあります',
    en: 'b₁ and b₂ lie on one line (or one of them is the zero vector), so they are not a basis. The coefficients for P either do not exist or are infinitely many.',
    zh: 'b₁ 与 b₂ 在同一条直线上（或含有零向量），所以不是基。表示 P 的系数要么不存在，要么有无数组。',
  },
  gripP: { ja: '点 P（ドラッグか矢印キーで動かす）', en: 'Point P (drag it or use the arrow keys)', zh: '点 P（拖动或用方向键移动）' },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const BASES: readonly (readonly [V, V])[] = [[[1, 0], [0, 1]], [[2, 1], [-1, 1]], [[2, 1], [-2, -1]]];
const paren = (s: string) => (s.startsWith('−') ? `(${s})` : s);

function Coords() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[b1, b2], setB] = useState<readonly [V, V]>(BASES[1]);
  const [P, setP] = useState<V>([3, 3]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-5, 5], y: [-5, 5] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (key: string, x: number, y: number) => {
    if (key === 'P') { setP([clamp(snap(x, 0.5), -4, 4), clamp(snap(y, 0.5), -4, 4)]); return; }
    const p: V = [clamp(Math.round(x), -3, 3), clamp(Math.round(y), -3, 3)];
    setB(([u, v]) => (key === 'b1' ? [p, v] : [u, p]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const c = coords(b1, b2, P);
  const mid: V | null = c && [c.a * b1[0], c.a * b1[1]];
  const out = mid && (Math.abs(mid[0]) > 5 || Math.abs(mid[1]) > 5);
  const same = b1[0] === b2[0] && b1[1] === b2[1];
  const preset = BASES.findIndex(([u, v]) => u[0] === b1[0] && u[1] === b1[1] && v[0] === b2[0] && v[1] === b2[1]);
  const L = 30; // how far the slanted grid lines run, in multiples of the basis vector
  const gridLines = (along: V, step: V, color: string) => range(-10, 10).map(k => {
    const o: V = [k * step[0], k * step[1]];
    return <line key={k} x1={X(o[0] - L * along[0])} y1={Y(o[1] - L * along[1])} x2={X(o[0] + L * along[0])} y2={Y(o[1] + L * along[1])} style={{ stroke: color }} strokeWidth={k === 0 ? 1.6 : 1} opacity={k === 0 ? 0.6 : 0.35} />;
  });
  const arrow = (v: V, color: string) => (v[0] === 0 && v[1] === 0 ? <circle cx={X(0)} cy={Y(0)} r={5} style={{ fill: color }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(v[0])} y2={Y(v[1])} color={color} width={3} />);
  const [px, py] = P;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: b₁ ${vec(b1)}, b₂ ${vec(b2)}, P ${vec(P)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 1 }}>
          {c && <Clipped>
            {gridLines(b1, b2, C.blue)}
            {gridLines(b2, b1, C.orange)}
            {mid && <>
              <line x1={X(0)} y1={Y(0)} x2={X(mid[0])} y2={Y(mid[1])} style={{ stroke: C.blue }} strokeWidth={2.6} strokeDasharray="2 5" strokeLinecap="round" />
              <line x1={X(mid[0])} y1={Y(mid[1])} x2={X(px)} y2={Y(py)} style={{ stroke: C.orange }} strokeWidth={2.6} strokeDasharray="2 5" strokeLinecap="round" />
              {!out && (c.a !== 0 && c.b !== 0) && <circle cx={X(mid[0])} cy={Y(mid[1])} r={4} style={{ fill: C.blue }} />}
            </>}
          </Clipped>}
          {arrow(b2, C.orange)}
          {arrow(b1, C.blue)}
          <Label x={X(b1[0]) + 8} y={Y(b1[1]) + (b1[1] >= 0 ? -8 : 16)} color={C.blue} weight={700} px={X(b1[0])} py={Y(b1[1])}>{same ? 'b₁ = b₂' : 'b₁'}</Label>
          {!same && <Label x={X(b2[0]) + (b2[0] < 0 ? -8 : 8)} anchor={b2[0] < 0 ? 'end' : 'start'} y={Y(b2[1]) + (b2[1] >= 0 ? -8 : 16)} color={C.orange} weight={700} px={X(b2[0])} py={Y(b2[1])}>b₂</Label>}
          <Grip id="b1" cx={X(b1[0])} cy={Y(b1[1])} r={16} label={t('grip').replace('{v}', 'b₁')} onNudge={(dx, dy) => put('b1', b1[0] + dx, b1[1] + dy)}
            value={{ now: b1[0], min: -3, max: 3, text: `b₁ = ${vec(b1)}` }} />
          <Grip id="b2" cx={X(b2[0])} cy={Y(b2[1])} r={16} label={t('grip').replace('{v}', 'b₂')} onNudge={(dx, dy) => put('b2', b2[0] + dx, b2[1] + dy)}
            value={{ now: b2[0], min: -3, max: 3, text: `b₂ = ${vec(b2)}` }} />
          <circle cx={X(px)} cy={Y(py)} r={12} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(px) + 15} y={Y(py) - 12} weight={700} px={X(px)} py={Y(py)}>P</Label>
          <Grip id="P" cx={X(px)} cy={Y(py)} r={18} label={t('gripP')} onNudge={(dx, dy) => put('P', px + dx / 2, py + dy / 2)}
            value={{ now: px, min: -4, max: 4, text: `P = ${vec(P)}` }} />
        </Plane>
      </div>
      {out && <p className={f.status}>{t('outside')}</p>}
      <Choice label={t('presets')} value={preset} onChange={i => setB(BASES[i])} options={[{ key: 0, label: t('std') }, { key: 1, label: t('slant') }, { key: 2, label: t('notBasis') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>b₁ = {vec(b1)}, b₂ = {vec(b2)}</span>
        <span className={f.line}>det(b₁ b₂) = {paren(dec(b1[0]))}·{paren(dec(b2[1]))} − {paren(dec(b1[1]))}·{paren(dec(b2[0]))} = <b>{dec(c ? c.det : 0)}</b></span>
        <span className={f.line}>{t('usual')}: {vec(P)}</span>
        {c ? <>
          <span className={f.big}>{t('inBasis')}: ({c.aText}, {c.bText})</span>
          <span className={f.line}>P = {paren(c.aText)}·{vec(b1)} + {paren(c.bText)}·{vec(b2)} = {vec(P)}</span>
        </> : <span className={f.line}><b>{t('none')}</b></span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'coords': () => <Coords />,
};
