import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { gapArrow, meet, rightExit } from './equations-math';
import { dec, eqText, poly } from './kit/format';
import { Arrow, C, Card, Choice, Clipped, Label, Plane, Stepper, f, frame, lineAcross, useLoc, type T3 } from './kit/plane';

// linear-function/equations, step 4 (two-lines): two lines ℓ₁ (blue) and ℓ₂ (red), each set by its slope and intercept;
// they cross at the system's solution, never meet when parallel (the gap n₁ − n₂ shown on the y-axis, between the two
// intercepts), or are the same line.

const W = {
  title: { ja: '2本の直線と連立方程式の解', en: 'Two lines and the solution of the system', zh: '两条直线与方程组的解' },
  fig: { ja: '2本の直線 ℓ₁、ℓ₂ のグラフ', en: 'The graphs of the two lines ℓ₁ and ℓ₂', zh: '两条直线 ℓ₁、ℓ₂ 的图象' },
  slope: { ja: '傾き', en: 'slope', zh: '斜率' },
  icpt: { ja: '切片', en: 'y-intercept', zh: '截距' },
  one: { ja: '交点 {p}＝連立方程式の解 x {x}、y {y}', en: 'Intersection {p} = the solution of the system: x {x}, y {y}', zh: '交点 {p} = 方程组的解 x {x}，y {y}' },
  out: { ja: '交点は図の外 {p}（連立方程式の解 x {x}、y {y}）', en: 'The intersection is outside the figure: {p} (the solution: x {x}, y {y})', zh: '交点在图外 {p}（方程组的解 x {x}，y {y}）' },
  parallel: { ja: '平行：交点はない（連立方程式の解はない）', en: 'Parallel: no intersection (the system has no solution)', zh: '平行，没有交点（方程组无解）' },
  gap: { ja: '2本の縦のすき間 n₁ − n₂ = {g}', en: 'Vertical gap between them n₁ − n₂ = {g}', zh: '两条直线的竖直间距 n₁ − n₂ = {g}' },
  same: { ja: '同じ直線：直線上のすべての点が解（解は無数）', en: 'The same line: every point on it is a solution (infinitely many)', zh: '同一条直线，直线上的每个点都是解（无数个解）' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  p0: { ja: '最初の2本', en: 'First pair', zh: '最初的两条' },
  p1: { ja: 'y = 1.5x − 2 と y = −x + 3', en: 'y = 1.5x − 2 and y = −x + 3', zh: 'y = 1.5x − 2 与 y = −x + 3' },
  p2: { ja: '同じ直線 y = 0.5x − 1 を2本', en: 'The same line y = 0.5x − 1 twice', zh: '同一条直线 y = 0.5x − 1 两次' },
} satisfies Record<string, T3>;
const APPROX: T3 = { ja: '≒', en: '≈', zh: '≈' };
const PRESETS = [[1, 1, -2, 4], [1.5, -2, -1, 3], [0.5, -1, 0.5, -1]] as const;
const R = 6;
const fill = (s: string, map: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => map[k]);
const eq = (m: number, n: number) => `y = ${poly([[m, 'x'], [n, '']])}`;

function TwoLines() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [v, setV] = useState<[number, number, number, number]>([1, 1, -2, 4]);
  const [m1, n1, m2, n2] = v;
  const set = (i: number) => (x: number) => setV(old => old.map((y, j) => (j === i ? x : y)) as typeof v);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-R, R], y: [-R, R] }, Math.min(width, 420), { equal: true });
  const at = meet(m1, n1, m2, n2);
  const l1 = lineAcross(fr, m1, n1), l2 = lineAcross(fr, m2, n2);

  // The equations' labels, inside the right edge where each line leaves the window; ℓ₂'s 20px lower when they are close.
  const labelAt = (m: number, n: number) => {
    const e = rightExit(m, n, R);
    if (!e) return null;
    const y = fr.Y(e[1]);
    return { x: Math.min(fr.X(e[0]), fr.X(R)) - 4, y: Math.min(fr.h - 8, Math.max(16, y + (e[1] > 0 ? 14 : -6))) };
  };
  const a1 = labelAt(m1, n1), a2 = labelAt(m2, n2);
  if (a1 && a2 && at.kind !== 'same' && Math.abs(a1.y - a2.y) < 20) a2.y = a1.y + 20 > fr.h - 4 ? a1.y - 20 : a1.y + 20;

  const inside = at.kind === 'one' && Math.abs(at.x) <= R && Math.abs(at.y) <= R;
  let status: string, extra: string | null = null;
  if (at.kind === 'one') {
    const p = `(${dec(at.x)}, ${dec(at.y)})`;
    status = fill(t(inside ? 'one' : 'out'), { p, x: eqText(at.x, 2, APPROX[loc]), y: eqText(at.y, 2, APPROX[loc]) });
  } else if (at.kind === 'parallel') { status = t('parallel'); extra = fill(t('gap'), { g: dec(at.gap) }); } else status = t('same');

  const preset = PRESETS.findIndex(p => p.every((x, i) => x === v[i]));
  return (
    <Card title={t('title')}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b style={{ color: C.blue }}>ℓ₁: {eq(m1, n1)}</b></span>
        <span className={f.line}><b style={{ color: C.red }}>ℓ₂: {eq(m2, n2)}</b></span>
        <span className={f.big} style={{ fontSize: '1.02rem' }}>{status}</span>
        {extra && <span className={f.line}>{extra}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: ℓ₁ ${eq(m1, n1)}, ℓ₂ ${eq(m2, n2)}`}>
          <Clipped>
            <line {...l1} style={{ stroke: C.blue }} strokeWidth={2.5} />
            <line {...l2} style={{ stroke: C.red }} strokeWidth={at.kind === 'same' ? 2.5 : 2.5} strokeDasharray={at.kind === 'same' ? '7 6' : undefined} />
          </Clipped>
          {at.kind === 'parallel' && Math.abs(at.gap) > 0 && <>
            {(() => {
              const [[gx, g2], [, g1]] = gapArrow(m1, n1, n2);
              return <>
                <Arrow x1={fr.X(gx)} y1={fr.Y(g2)} x2={fr.X(gx)} y2={fr.Y(g1)} color={C.orange} width={2.5} head={9} />
                <Arrow x1={fr.X(gx)} y1={fr.Y(g1)} x2={fr.X(gx)} y2={fr.Y(g2)} color={C.orange} width={2.5} head={9} />
                <Label x={fr.X(gx) + 7} y={fr.Y((g1 + g2) / 2) + 4} color={C.orange} weight={700} size={12}>n₁ − n₂ = {dec(at.gap)}</Label>
              </>;
            })()}
          </>}
          {inside && at.kind === 'one' && <>
            <circle cx={fr.X(at.x)} cy={fr.Y(at.y)} r={5.5} style={{ fill: C.text }} />
            <Label x={fr.X(at.x) + (at.x > 3 ? -9 : 9)} y={fr.Y(at.y) + (at.y > 4.5 ? 18 : -9)} anchor={at.x > 3 ? 'end' : 'start'} weight={700} px={fr.X(at.x)} py={fr.Y(at.y)}>({dec(at.x)}, {dec(at.y)})</Label>
          </>}
          {a1 && <Label x={a1.x} y={a1.y} anchor="end" color={C.blue} weight={700}>{at.kind === 'same' ? `ℓ₁ = ℓ₂` : 'ℓ₁'}</Label>}
          {a2 && at.kind !== 'same' && <Label x={a2.x} y={a2.y} anchor="end" color={C.red} weight={700}>ℓ₂</Label>}
        </Plane>
      </div>
      <div>
        <Stepper label={`ℓ₁ ${t('slope')} m₁`} valueText={dec(m1)} value={m1} min={-3} max={3} step={0.5} onChange={set(0)} />
        <Stepper label={`ℓ₁ ${t('icpt')} n₁`} valueText={dec(n1)} value={n1} min={-5} max={5} step={1} onChange={set(1)} />
        <Stepper label={`ℓ₂ ${t('slope')} m₂`} valueText={dec(m2)} value={m2} min={-3} max={3} step={0.5} onChange={set(2)} />
        <Stepper label={`ℓ₂ ${t('icpt')} n₂`} valueText={dec(n2)} value={n2} min={-5} max={5} step={1} onChange={set(3)} />
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => setV([...PRESETS[i]])}
        options={[{ key: 0, label: t('p0') }, { key: 1, label: t('p1') }, { key: 2, label: t('p2') }]} />
    </Card>
  );
}

export const demos: LessonDemos = {
  'two-lines': () => <TwoLines />,
};
