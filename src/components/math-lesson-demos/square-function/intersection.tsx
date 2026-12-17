import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, exact, poly, snap } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, lineAcross, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { count, equation, points, viewOf } from './intersection-math';

// square-function/intersection, step 4 (line-slide): the parabola y = ax² (a = 1, 2, −1) and the line y = mx + n; the
// points they share (two, one where the line touches, or none), from ax² − mx − n = 0. m and n by the steppers; drag the
// line's y-intercept point to move n, or scrub the figure sideways to turn it (m).

const W = {
  title: { ja: '直線を動かして、交点の数を見る', en: 'Move the line and count the intersection points', zh: '移动直线，观察交点个数' },
  fig: { ja: '放物線と直線のグラフ', en: 'Graphs of the parabola and the line', zh: '抛物线与直线的图象' },
  para: { ja: '放物線', en: 'Parabola', zh: '抛物线' },
  m: { ja: '傾き m', en: 'Slope m', zh: '斜率 m' },
  n: { ja: '切片 n', en: 'y-intercept n', zh: '截距 n' },
  two: { ja: '交点 2 個', en: '2 intersection points', zh: '交点 2 个' },
  one: { ja: '接する（交点 1 個）', en: 'Tangent (1 point)', zh: '相切（交点 1 个）' },
  none: { ja: '交点なし', en: 'No intersection points', zh: '没有交点' },
  about: { ja: '約 ', en: '≈ ', zh: '约 ' },
  outside: { ja: '：表示範囲の外', en: ': outside the figure', zh: '，在图外' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  p2: { ja: '2点で交わる', en: 'Meets at 2 points', zh: '交于 2 点' },
  p1: { ja: '接する', en: 'Tangent', zh: '相切' },
  p0: { ja: '交わらない', en: 'Does not meet', zh: '不相交' },
  grip: { ja: '直線の切片の点（上下に動かすと n が変わる）', en: "The line's y-intercept point (move it up or down to change n)", zh: '直线的截距点（上下移动改变 n）' },
} satisfies Record<string, T3>;
const PRESETS = [[1, 1, 2], [1, 2, -1], [1, 1, -1]] as const;

function LineSlide() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[a, m, n], setV] = useState<[number, number, number]>([1, 0.5, 3]);
  const setM = (x: number) => setV(([aa, , nn]) => [aa, clamp(snap(x, 0.5), -4, 4), nn]);
  const setN = (x: number) => setV(([aa, mm]) => [aa, mm, clamp(snap(x, 0.5), -6, 8)]);
  const view = viewOf(a);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 400);
  const fr = frame(view, w, { h: w });
  const svgRef = useRef<SVGSVGElement>(null);
  const from = useRef(m);
  const handlers = useDrag(svgRef, fr, {
    onGrip: (_, __, y) => setN(y),
    onScrub: (dx, phase) => { if (phase === 'start') from.current = m; setM(from.current + dx / 16 * 0.5); },
  });
  const pts = points(a, m, n), c = count(a, m, n);
  const inView = (p: [number, number]) => Math.abs(p[0]) <= 4 && p[1] >= view.y[0] && p[1] <= view.y[1];
  const ptText = (p: [number, number]) => `${exact(p[0], 2) && exact(p[1], 2) ? '' : t('about')}(${dec(p[0])}, ${dec(p[1])})`;
  const { X, Y } = fr;
  const shown = pts.filter(inView);
  const close = shown.length === 2 && Math.hypot(X(shown[0][0]) - X(shown[1][0]), Y(shown[0][1]) - Y(shown[1][1])) < 40;
  const paraText = `y = ${poly([[a, 'x²']])}`;
  const preset = PRESETS.findIndex(p => p[0] === a && p[1] === m && p[2] === n);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}>
        <Plane fr={fr} label={`${t('fig')}: ${paraText}, y = ${poly([[m, 'x'], [n, '']])}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>
            <path d={curve(fr, x => a * x * x)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={2.5} />
            <line {...lineAcross(fr, m, n)} style={{ stroke: C.orange }} strokeWidth={2.5} />
          </Clipped>
          {shown.map((p, i) => {
            const below = close && i === 1;
            return <g key={i}>
              <circle cx={X(p[0])} cy={Y(p[1])} r={6} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
              <Label x={X(p[0]) + 9} y={Y(p[1]) + (below ? 20 : -10)} weight={700} px={X(p[0])} py={Y(p[1])}>{ptText(p)}</Label>
            </g>;
          })}
          <circle cx={X(0)} cy={Y(n)} r={5} style={{ fill: C.bg, stroke: C.orange }} strokeWidth={2.5} />
          <Grip id="n" cx={X(0)} cy={Y(n)} r={20} label={t('grip')} onNudge={(_, dy) => setN(n + dy * 0.5)} axis="y"
            value={{ now: n, min: -6, max: 8, text: `n = ${dec(n)}` }} />
        </Plane>
      </div>
      <Choice label={t('para')} value={a} onChange={k => setV([k, m, n])}
        options={[1, 2, -1].map(k => ({ key: k, label: `y = ${poly([[k, 'x²']])}` }))} />
      <div>
        <Stepper label={t('m')} valueText={dec(m)} value={m} min={-4} max={4} step={0.5} onChange={setM} />
        <Stepper label={t('n')} valueText={dec(n)} value={n} min={-6} max={8} step={0.5} onChange={setN} />
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => setV([...PRESETS[i]])}
        options={[{ key: 0, label: t('p2') }, { key: 1, label: t('p1') }, { key: 2, label: t('p0') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{paraText}, y = {poly([[m, 'x'], [n, '']])}</span>
        <span className={f.line}><b>{equation(a, m, n)}</b></span>
        <span className={f.big}>{t(c === 2 ? 'two' : c === 1 ? 'one' : 'none')}</span>
        {pts.map((p, i) => <span key={i} className={f.line}>{ptText(p)}{inView(p) ? '' : t('outside')}</span>)}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'line-slide': () => <LineSlide />,
};
