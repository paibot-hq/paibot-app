import { useId, useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Grip, Label, Mat, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { pieces, span } from './determinant-math';

// matrix/determinant, steps 0 and 1 (parallelogram, parallelogram:proof): the unit square (dotted) and the parallelogram
// of the columns a₁ = (a, c) (blue) and a₂ = (b, d) (orange), the tips dragged on the 0.5 grid, blue when det > 0, red
// when det < 0, a thick segment when det = 0. The proof variant starts at (3, 1), (1, 2) and can show the rectangle
// (a + b) × (c + d) less six pieces.

const W = {
  title: { ja: '2本の列が作る平行四辺形と ad − bc', en: 'The parallelogram of the two columns, and ad − bc', zh: '两列构成的平行四边形与 ad − bc' },
  titleProof: { ja: '外の長方形から引くと、ad − bc が残る', en: 'Subtract from the outer rectangle and ad − bc is left', zh: '从外面的长方形减去，剩下 ad − bc' },
  fig: { ja: '単位正方形と、列 a₁、a₂ が作る平行四辺形', en: 'The unit square and the parallelogram of the columns a₁, a₂', zh: '单位正方形与列 a₁、a₂ 构成的平行四边形' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初', en: 'Start', zh: '最初' },
  swap: { ja: '列を入れかえる', en: 'Swap the columns', zh: '交换两列' },
  shear: { ja: 'せん断', en: 'Shear', zh: '剪切' },
  flat: { ja: 'つぶれる', en: 'Flattened', zh: '压扁' },
  area: { ja: '面積', en: 'Area', zh: '面积' },
  flipped: { ja: '裏返っています（a₂ が a₁ の右回りの側）', en: 'Flipped over (a₂ is clockwise from a₁)', zh: '翻转了（a₂ 在 a₁ 的顺时针一侧）' },
  zero: { ja: 'つぶれて面積 0。逆行列はありません', en: 'Flattened: area 0. There is no inverse matrix.', zh: '被压扁，面积为 0。没有逆矩阵' },
  point: { ja: '点につぶれました', en: 'Flattened to a point', zh: '被压成了一个点' },
  subtract: { ja: '外の長方形から引く', en: 'Subtract from the outer rectangle', zh: '从外面的长方形减去' },
  onlyWhen: {
    ja: 'この分け方の図は、4つの数がすべて正で、2本目が1本目の左回り側にあるときだけです（式 ad − bc はいつでも使えます）',
    en: 'This way of cutting works only when all four numbers are positive and the second column is counterclockwise from the first (the formula ad − bc always works).',
    zh: '这种分法的图只适用于四个数都为正、且第二列在第一列逆时针一侧的情况（公式 ad − bc 总是成立）。',
  },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type M = readonly [number, number, number, number]; // a, b, c, d
const P = (x: number) => (x < 0 ? `(${dec(x)})` : dec(x));

function Parallelogram({ proof }: { proof?: boolean }) {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const start: M = proof ? [3, 1, 1, 2] : [2, 1, 1, 2];
  const [[a, b, c, d], setM] = useState<M>(start);
  const [cut, setCut] = useState(true);
  const boxId = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-4, 4], y: [-4, 4] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const fit = (v: number, other: number) => { const [lo, hi] = span(other); return clamp(v, lo, hi); };
  const put = (key: string, x: number, y: number) => {
    const sx = snap(x, 0.5), sy = snap(y, 0.5);
    setM(([a0, b0, c0, d0]) => (key === 'a1' ? [fit(sx, b0), b0, fit(sy, d0), d0] : [a0, fit(sx, a0), c0, fit(sy, c0)]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const det = a * d - b * c;
  const pc = pieces(a, b, c, d);
  const z1 = a === 0 && c === 0, z2 = b === 0 && d === 0;
  const presets: M[] = [[2, 1, 1, 2], [b, a, d, c], [1, 1, 0, 1], [1, 2, 0.5, 1]];
  const preset = presets.findIndex((p, i) => i !== 1 && p[0] === a && p[1] === b && p[2] === c && p[3] === d);
  const poly = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x)},${Y(y)}`).join('') + 'Z';
  const fill = det > 0 ? C.blue : C.red;
  // det = 0: the segment that the four vertices lie on, from the lowest to the highest along it.
  let seg: [number, number][] | null = null;
  if (det === 0 && !(z1 && z2)) {
    const pts: [number, number][] = [[0, 0], [a, c], [b, d], [a + b, c + d]];
    const dir = z1 ? [b, d] : [a, c];
    const along = (p: [number, number]) => p[0] * dir[0] + p[1] * dir[1];
    pts.sort((p, q) => along(p) - along(q));
    seg = [pts[0], pts[3]];
  }
  const showCut = proof && cut && pc.ok;
  const piece = (pts: [number, number][], color: string, text: string) => {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return <g key={text + cx}>
      <path d={poly(pts)} style={{ fill: color, stroke: color }} strokeWidth={0.8} fillOpacity={0.18} />
      <Label x={X(cx)} y={Y(cy) + 4} anchor="middle" size={11} color={C.text}>{text}</Label>
    </g>;
  };
  const tip1 = [a, c] as const, tip2 = [b, d] as const;
  const stepper = (label: string, v: number, other: number, set: (x: number) => void) => {
    const [lo, hi] = span(other);
    return <Stepper label={label} valueText={dec(v)} value={v} min={lo} max={hi} step={0.5} onChange={set} />;
  };
  return (
    <Card title={proof ? t('titleProof') : t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: a₁ ${vec(tip1)}, a₂ ${vec(tip2)}, det ${dec(det)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 1 }}>
          {showCut && <>
            <rect x={X(0)} y={Y(c + d)} width={X(a + b) - X(0)} height={Y(0) - Y(c + d)} style={{ fill: 'none', stroke: C.text }} strokeWidth={1.2} strokeDasharray="4 4" />
            {piece([[0, 0], [a, 0], [a, c]], C.green, 'ac/2')}
            {piece([[b, d], [b, c + d], [a + b, c + d]], C.green, 'ac/2')}
            {piece([[0, 0], [0, d], [b, d]], C.purple, 'bd/2')}
            {piece([[a, c], [a + b, c], [a + b, c + d]], C.purple, 'bd/2')}
            {piece([[0, d], [b, d], [b, c + d], [0, c + d]], C.orange, 'bc')}
            {piece([[a, 0], [a + b, 0], [a + b, c], [a, c]], C.orange, 'bc')}
          </>}
          <path d={poly([[0, 0], [1, 0], [1, 1], [0, 1]])} style={{ fill: 'none', stroke: C.muted }} strokeWidth={1.5} strokeDasharray="3 3" />
          {det !== 0 && <path d={poly([[0, 0], [a, c], [a + b, c + d], [b, d]])} style={{ fill, stroke: fill }} fillOpacity={showCut ? 0.35 : 0.22} strokeWidth={1.5} />}
          {seg && <line x1={X(seg[0][0])} y1={Y(seg[0][1])} x2={X(seg[1][0])} y2={Y(seg[1][1])} style={{ stroke: C.text }} strokeWidth={6} strokeLinecap="round" opacity={0.55} />}
          {z2 ? <circle cx={X(0)} cy={Y(0)} r={6} style={{ fill: C.orange }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(b)} y2={Y(d)} color={C.orange} width={3} />}
          {z1 ? <circle cx={X(0)} cy={Y(0)} r={z2 ? 4 : 6} style={{ fill: C.blue }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(a)} y2={Y(c)} color={C.blue} width={3} />}
          <circle cx={X(b)} cy={Y(d)} r={7} style={{ fill: C.orange, stroke: C.bg }} strokeWidth={2} />
          <circle cx={X(a)} cy={Y(c)} r={7} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
          <Label x={showCut ? X(a) - 12 : X(a) + (a < 0 ? -10 : 10)} anchor={showCut || a < 0 ? 'end' : 'start'} y={showCut ? Y(c) - 8 : Y(c) + (c >= d ? -10 : 18)} color={C.blue} weight={700} px={X(a)} py={Y(c)}>a₁</Label>
          <Label x={X(b) + (b < 0 ? -10 : 10)} anchor={b < 0 ? 'end' : 'start'} y={Y(d) + (d > c ? -10 : 18) + (a === b && c === d ? 18 : 0)} color={C.orange} weight={700} px={X(b)} py={Y(d)}>a₂</Label>
          <Grip id="a1" cx={X(a)} cy={Y(c)} r={16} label={t('grip').replace('{v}', 'a₁')} onNudge={(dx, dy) => put('a1', a + dx / 2, c + dy / 2)}
            value={{ now: a, min: -4, max: 4, text: `a₁ = (${dec(a)}, ${dec(c)})` }} />
          <Grip id="a2" cx={X(b)} cy={Y(d)} r={16} label={t('grip').replace('{v}', 'a₂')} onNudge={(dx, dy) => put('a2', b + dx / 2, d + dy / 2)}
            value={{ now: b, min: -4, max: 4, text: `a₂ = (${dec(b)}, ${dec(d)})` }} />
        </Plane>
      </div>
      {proof && (
        <label htmlFor={boxId} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer' }}>
          <input id={boxId} type="checkbox" checked={cut} onChange={e => setCut(e.target.checked)} style={{ width: 22, height: 22 }} />
          {t('subtract')}
        </label>
      )}
      <div className={f.pair}>
        <div>
          {stepper('a', a, b, v => setM([v, b, c, d]))}
          {stepper('c', c, d, v => setM([a, b, v, d]))}
        </div>
        <div>
          {stepper('b', b, a, v => setM([a, v, c, d]))}
          {stepper('d', d, c, v => setM([a, b, c, v]))}
        </div>
      </div>
      {!proof && <Choice label={t('presets')} value={preset} onChange={i => setM(presets[i])} options={[{ key: 0, label: t('first') }, { key: 1, label: t('swap') }, { key: 2, label: t('shear') }, { key: 3, label: t('flat') }]} />}
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>A = <Mat rows={[[dec(a), dec(b)], [dec(c), dec(d)]]} /></span>
        <span className={f.big}>det A = ad − bc = {P(a)} × {P(d)} − {P(b)} × {P(c)} = {dec(det)}</span>
        <span className={f.line}>{t('area')} = |det A| = {dec(Math.abs(det))}</span>
        {proof && cut && (pc.ok
          ? <span className={f.line}>(a + b)(c + d) − ac − bd − 2bc = {P(a + b)} × {P(c + d)} − {P(a * c)} − {P(b * d)} − {P(2 * b * c)} = {dec(pc.rest)} = ad − bc</span>
          : <span className={f.line}>{t('onlyWhen')}</span>)}
        {det < 0 && <span className={f.warnLine}>{t('flipped')}</span>}
        {det === 0 && <span className={f.line}><b>{z1 && z2 ? t('point') : t('zero')}</b></span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'parallelogram': () => <Parallelogram />,
  'parallelogram:proof': () => <Parallelogram proof />,
};
