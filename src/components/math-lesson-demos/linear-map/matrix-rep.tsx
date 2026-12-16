import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Grip, Label, Mat, Plane, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { apply } from './kernel-image-math';
import { MAPS, rep } from './matrix-rep-math';

// linear-map/matrix-rep, step 2 (basis-view): a map f (three to choose from), a basis b₁ (blue), b₂ (orange) dragged on
// the integer grid (−3…3), and their images f(b₁), f(b₂) (dotted). The readout gives B = P⁻¹AP, the matrix of f in the
// basis b₁, b₂: column j holds the coordinates of f(b_j).

const W = {
  title: { ja: '基底を変えると、同じ写像の行列が変わる', en: 'Change the basis and the same map gets a new matrix', zh: '换一组基，同一个映射的矩阵就变了' },
  fig: { ja: '基底 b₁、b₂ とその行き先 f(b₁)、f(b₂)', en: 'The basis b₁, b₂ and their images f(b₁), f(b₂)', zh: '基 b₁、b₂ 及其像 f(b₁)、f(b₂)' },
  map: { ja: '写像 f', en: 'Map f', zh: '映射 f' },
  mirror: { ja: 'y = x で折り返す', en: 'Reflect in y = x', zh: '关于 y = x 翻折' },
  shear: { ja: 'せん断', en: 'Shear', zh: '剪切' },
  stretch: { ja: '横に2倍', en: 'Stretch ×2 sideways', zh: '横向拉伸 2 倍' },
  basis: { ja: '基底', en: 'Basis', zh: '基' },
  std: { ja: '標準基底', en: 'Standard basis', zh: '标准基' },
  along: { ja: '鏡に沿った基底', en: 'Basis along the mirror', zh: '沿镜面的基' },
  stdA: { ja: '標準基底での表現行列', en: 'Matrix in the standard basis', zh: '标准基下的表示矩阵' },
  inB: { ja: '基底 b₁, b₂ に関する表現行列', en: 'Matrix with respect to b₁, b₂', zh: '关于基 b₁, b₂ 的表示矩阵' },
  diag: { ja: 'この基底では、f は b₁ を {p} 倍、b₂ を {q} 倍するだけです', en: 'In this basis, f just multiplies b₁ by {p} and b₂ by {q}', zh: '在这组基下，f 只是把 b₁ 乘 {p}、把 b₂ 乘 {q}' },
  none: {
    ja: 'b₁ と b₂ が同じ直線の上にある（または零ベクトルを含む）ので基底ではなく、この基底での表現行列は決まりません',
    en: 'b₁ and b₂ lie on one line (or one is the zero vector), so they are not a basis and there is no matrix in this basis',
    zh: 'b₁ 与 b₂ 在同一条直线上（或含有零向量），不是基，所以这组基下的表示矩阵不确定',
  },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const BASES: readonly (readonly [V, V])[] = [[[1, 0], [0, 1]], [[1, 1], [1, -1]]];
const eq = (p: V, q: V) => p[0] === q[0] && p[1] === q[1];
// "0b₁ − 1b₂": B₁ⱼ b₁ + B₂ⱼ b₂ with the numbers in, as the lesson writes it (a fraction in parentheses).
const term = (s: string) => { const a = s.replace('−', ''); return a.includes('/') ? `(${a})` : a; };
const combo = (a: string, b: string) => `${a.startsWith('−') ? '−' : ''}${term(a)}b₁ ${b.startsWith('−') ? '−' : '+'} ${term(b)}b₂`;

function BasisView() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [mi, setMi] = useState(0);
  const [[b1, b2], setB] = useState<readonly [V, V]>(BASES[0]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-6, 6], y: [-6, 6] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (key: string, x: number, y: number) => {
    const p: V = [clamp(Math.round(x), -3, 3), clamp(Math.round(y), -3, 3)];
    setB(([u, v]) => (key === 'b1' ? [p, v] : [u, p]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const { A } = MAPS[mi];
  const fb1 = apply(A, b1), fb2 = apply(A, b2);
  const r = rep(A, b1, b2);
  const preset = BASES.findIndex(([u, v]) => eq(u, b1) && eq(v, b2));
  // The four tips, grouped where they meet, each group labelled once ("b₂ = f(b₁)").
  const tips: { name: string; p: V; color: string }[] = [
    { name: 'b₁', p: b1, color: C.blue }, { name: 'b₂', p: b2, color: C.orange },
    { name: 'f(b₁)', p: fb1, color: C.blue }, { name: 'f(b₂)', p: fb2, color: C.orange },
  ];
  const groups: { p: V; names: string[]; color: string }[] = [];
  for (const tip of tips) {
    const g = groups.find(h => eq(h.p, tip.p));
    if (g) g.names.push(tip.name); else groups.push({ p: tip.p, names: [tip.name], color: tip.color });
  }
  const solid = (v: V, color: string) => (v[0] === 0 && v[1] === 0 ? <circle cx={X(0)} cy={Y(0)} r={6} style={{ fill: color }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(v[0])} y2={Y(v[1])} color={color} width={3.2} />);
  // A dotted image arrow, moved 4px to the side when it lies on a solid one.
  const dotted = (v: V, color: string) => {
    if (v[0] === 0 && v[1] === 0) return null;
    const on = eq(v, b1) || eq(v, b2), n = Math.hypot(v[0], v[1]), ox = on ? (v[1] / n) * 4 : 0, oy = on ? (v[0] / n) * 4 : 0;
    return <Arrow x1={X(0) + ox} y1={Y(0) + oy} x2={X(v[0]) + ox} y2={Y(v[1]) + oy} color={color} width={2} dash />;
  };
  const same = eq(b1, b2);
  return (
    <Card title={t('title')}>
      <Choice label={t('map')} value={mi} onChange={setMi} options={MAPS.map((m, i) => ({ key: i, label: t(m.key) }))} />
      <Choice label={t('basis')} value={preset} onChange={i => setB(BASES[i])} options={[{ key: 0, label: t('std') }, { key: 1, label: t('along') }]} />
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: b₁ ${vec(b1)}, b₂ ${vec(b2)}, f(b₁) ${vec(fb1)}, f(b₂) ${vec(fb2)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          {solid(b2, C.orange)}
          {solid(b1, C.blue)}
          {dotted(fb2, C.orange)}
          {dotted(fb1, C.blue)}
          {groups.map(g => {
            const zero = g.p[0] === 0 && g.p[1] === 0, left = g.p[0] < 0;
            return <Label key={g.names.join()} x={X(g.p[0]) + (left ? -9 : 9)} anchor={left ? 'end' : 'start'} y={Y(g.p[1]) + (g.p[1] >= 0 ? -9 : 18) + (zero ? 18 : 0)} color={g.color} weight={700} px={X(g.p[0])} py={Y(g.p[1])}>{g.names.join(' = ')}{zero ? ' = 0' : ''}</Label>;
          })}
          <Grip id="b1" cx={X(b1[0])} cy={Y(b1[1])} r={16} label={t('grip').replace('{v}', 'b₁')} onNudge={(dx, dy) => put('b1', b1[0] + dx, b1[1] + dy)}
            value={{ now: b1[0], min: -3, max: 3, text: `b₁ = ${vec(b1)}` }} />
          <Grip id="b2" cx={X(b2[0]) + (same ? 14 : 0)} cy={Y(b2[1]) + (same ? 14 : 0)} r={16} label={t('grip').replace('{v}', 'b₂')} onNudge={(dx, dy) => put('b2', b2[0] + dx, b2[1] + dy)}
            value={{ now: b2[0], min: -3, max: 3, text: `b₂ = ${vec(b2)}` }} />
          {same && <circle cx={X(b2[0]) + 14} cy={Y(b2[1]) + 14} r={6} style={{ fill: C.bg, stroke: C.orange }} strokeWidth={2.5} />}
        </Plane>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t('stdA')}: A = <Mat rows={A.map(row => row.map(v => dec(v)))} /></span>
        <span className={f.line}>P = (b₁ b₂) = <Mat rows={[[dec(b1[0]), dec(b2[0])], [dec(b1[1]), dec(b2[1])]]} />, det P = {dec(r ? r.det : 0)}</span>
        {r ? <>
          <span className={f.big}>{t('inB')}: B = P⁻¹AP = <Mat rows={r.text} /></span>
          <span className={f.line}>f(b₁) = {vec(fb1)} = {combo(r.text[0][0], r.text[1][0])}</span>
          <span className={f.line}>f(b₂) = {vec(fb2)} = {combo(r.text[0][1], r.text[1][1])}</span>
          {r.diagonal && <span className={f.line}><b>{t('diag').replace('{p}', r.text[0][0]).replace('{q}', r.text[1][1])}</b></span>}
        </> : <span className={f.line}><b>{t('none')}</b></span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'basis-view': () => <BasisView />,
};
