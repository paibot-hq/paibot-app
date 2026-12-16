import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, exact } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Label, Mat, Plane, Stepper, f, frame, lineAcross, useLoc, type Frame, type T3 } from '../linear-function/kit/plane';
import { solve } from './solutions-math';

// linear-system/solutions, step 2 (two-lines): ① x + 2y = 3 (blue) and ② 2x + ky = c (orange); k and c change ②, and
// the readout compares rank A with rank [A | b]: one solution, none (parallel) or infinitely many (the same line).

const W = {
  title: { ja: '2つの階数を比べると、解の個数がわかる', en: 'Compare the two ranks to count the solutions', zh: '比较两个秩，就知道解的个数' },
  fig: { ja: '①と②の直線', en: 'The lines ① and ②', zh: '直线①与②' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初', en: 'Start', zh: '最初' },
  parallel: { ja: '平行', en: 'Parallel', zh: '平行' },
  same: { ja: '重なる', en: 'Same line', zh: '重合' },
  unknowns: { ja: '未知数の数', en: 'Unknowns', zh: '未知数个数' },
  one: { ja: 'ただ1組', en: 'Exactly one', zh: '只有一组' },
  none: { ja: '解なし（平行）', en: 'No solution (parallel)', zh: '无解（平行）' },
  many: { ja: '無数：x = 3 − 2t, y = t', en: 'Infinitely many: x = 3 − 2t, y = t', zh: '无数组：x = 3 − 2t, y = t' },
  both: { ja: '①と②が重なる', en: '① and ② coincide', zh: '①与②重合' },
  outside: { ja: '交点は図の外です', en: 'The intersection is outside the figure', zh: '交点在图外' },
} satisfies Record<string, T3>;

// Where the line a x + b y = c leaves the window to the right (or at the top or bottom), 12px inside.
function labelAt(fr: Frame, a: number, b: number, c: number): [number, number] {
  if (b === 0) return [fr.X(c / a) - 6, fr.Y(fr.y1) + 16];
  const yr = (c - a * fr.x1) / b;
  if (yr >= fr.y0 && yr <= fr.y1) return [fr.X(fr.x1) - 12, fr.Y(yr) + (yr > fr.y1 - 0.5 ? 16 : -6)];
  const edge = yr > fr.y1 ? fr.y1 : fr.y0;
  return [fr.X((c - b * edge) / a) - 12, fr.Y(edge) + (edge === fr.y1 ? 16 : -8)];
}

const PRESETS = [[1, 3], [4, 2], [4, 6]] as const;

function TwoLines() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [k, setK] = useState(1);
  const [c, setC] = useState(3);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-4, 8], y: [-4, 4] }, Math.min(width, 480), { equal: true });
  const { X, Y } = fr;
  const s = solve(k, c);
  const inside = s.kind === 'one' && s.x >= fr.x0 && s.x <= fr.x1 && s.y >= fr.y0 && s.y <= fr.y1;
  const l2 = k === 0 ? { x1: X(c / 2), y1: Y(fr.y0 - 1), x2: X(c / 2), y2: Y(fr.y1 + 1) } : lineAcross(fr, -2 / k, c / k);
  const p1 = labelAt(fr, 1, 2, 3), p2 = labelAt(fr, 2, k, c);
  if (Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) < 24) p2[1] += 24;
  const preset = PRESETS.findIndex(([pk, pc]) => pk === k && pc === c);
  const num = (x: number) => (exact(x, 2) ? '=' : '≈');
  const point = s.kind === 'one' ? `(x, y) ${num(s.x) === '=' && num(s.y) === '=' ? '=' : '≈'} (${dec(s.x)}, ${dec(s.y)})` : '';
  const kText = k < 0 ? `(${dec(k)})` : dec(k);
  return (
    <Card title={t('title')}>
      <p className={f.readout}>
        <span className={f.line} style={{ color: C.blue }}>① x + 2y = 3</span>
        <span className={f.line} style={{ color: C.orange }}>② 2x + {kText}y = {dec(c)}</span>
        <span className={f.line}>[A | b] = <Mat rows={[['1', '2', '3'], ['2', dec(k), dec(c)]]} bar={2} /></span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: k = ${dec(k)}, c = ${dec(c)}`} grid={{ label: 2 }}>
          <Clipped>
            <line {...lineAcross(fr, -0.5, 1.5)} style={{ stroke: C.blue }} strokeWidth={s.kind === 'many' ? 6 : 3} />
            <line {...l2} style={{ stroke: C.orange }} strokeWidth={3} strokeDasharray={s.kind === 'many' ? '8 6' : undefined} />
          </Clipped>
          {s.kind === 'many'
            ? <Label x={p1[0]} y={p1[1]} anchor="end" weight={700}>{t('both')}</Label>
            : <>
              <Label x={p1[0]} y={p1[1]} anchor="end" color={C.blue} weight={700}>①</Label>
              <Label x={p2[0]} y={p2[1]} anchor="end" color={C.orange} weight={700}>②</Label>
            </>}
          {inside && s.kind === 'one' && <circle cx={X(s.x)} cy={Y(s.y)} r={6} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />}
        </Plane>
      </div>
      <Stepper label="k" valueText={dec(k)} value={k} min={-2} max={6} step={0.5} onChange={setK} />
      <Stepper label="c" valueText={dec(c)} value={c} min={-2} max={8} step={0.5} onChange={setC} />
      <Choice label={t('presets')} value={preset} onChange={i => { setK(PRESETS[i][0]); setC(PRESETS[i][1]); }} options={[{ key: 0, label: t('first') }, { key: 1, label: t('parallel') }, { key: 2, label: t('same') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>rank A = {s.rankA}, rank [A | b] = {s.rankAb}, {t('unknowns')} = 2</span>
        <span className={f.big}>{s.kind === 'one' ? `${t('one')}: ${point}` : s.kind === 'none' ? t('none') : t('many')}</span>
        {s.kind === 'one' && !inside && <span className={f.line}>{t('outside')}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'two-lines': () => <TwoLines />,
};
