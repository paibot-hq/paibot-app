import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, eqText, poly, snap } from './kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, f, frame, lineAcross, useDrag, useLoc, type T3 } from './kit/plane';

// linear-function/slope, step 2 (ab-line): y = ax + b with its slope triangle from (0, b) — right 1, up a — and the
// intercept marked. a and b by the steppers, or by dragging the triangle's top corner (a) and the intercept point (b).

const W = {
  title: { ja: '傾き a と切片 b を動かす', en: 'Move the slope a and the y-intercept b', zh: '改变斜率 a 和截距 b' },
  fig: { ja: '直線のグラフ', en: 'Graph of the line', zh: '直线的图象' },
  a: { ja: '傾き a', en: 'Slope a', zh: '斜率 a' },
  b: { ja: '切片 b', en: 'y-intercept b', zh: '截距 b' },
  bLabel: { ja: '切片 b', en: 'y-intercept b', zh: '截距 b' },
  up: { ja: '右上がり', en: 'rising to the right', zh: '向右上升' },
  down: { ja: '右下がり', en: 'falling to the right', zh: '向右下降' },
  flat: { ja: '傾き 0：y = b は一次関数ではない（x 軸に平行な直線）', en: 'Slope 0: y = b is not a linear function (a line parallel to the x-axis)', zh: '斜率为 0，y = b 不是一次函数（与 x 轴平行的直线）' },
  xcut: { ja: 'x 軸との交点 x {v}', en: 'Meets the x-axis at x {v}', zh: '与 x 轴的交点 x {v}' },
  xout: { ja: 'x 軸との交点は図の外（x {v}）', en: 'Meets the x-axis outside the figure (x {v})', zh: '与 x 轴的交点在图外（x {v}）' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初', en: 'Start', zh: '最初' },
  gripA: { ja: '三角形の上の角（上下に動かすと傾きが変わる）', en: 'Top corner of the triangle (move it up or down to change the slope)', zh: '三角形的上顶点（上下移动改变斜率）' },
  gripB: { ja: '切片の点（上下に動かすと切片が変わる）', en: 'y-intercept point (move it up or down to change the y-intercept)', zh: '截距点（上下移动改变截距）' },
} satisfies Record<string, T3>;
const APPROX: T3 = { ja: '≒', en: '≈', zh: '≈' };
const SEP: T3 = { ja: '、', en: ', ', zh: '，' };
const PRESETS = [[1, 2], [0.5, -2], [-1.5, 4]] as const;

function AbLine() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[a, b], setAB] = useState<[number, number]>([1, 2]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 420);
  const fr = frame({ x: [-6, 6], y: [-9, 9] }, w, { h: Math.round(Math.min(w * 1.15, 440)) });
  const setA = (x: number) => setAB([clamp(snap(x, 0.5), -3, 3), b]);
  const setB = (y: number) => setAB([a, clamp(snap(y, 1), -5, 5)]);
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: (key, _, y) => (key === 'a' ? setA(y - b) : setB(y)) });

  const eq = `y = ${poly([[a, 'x'], [b, '']])}`;
  const x0 = a === 0 ? null : -b / a;
  const X = fr.X, Y = fr.Y;
  const fill = (s: string, v: string) => s.replace('{v}', v);
  const preset = PRESETS.findIndex(p => p[0] === a && p[1] === b);
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')} ${eq}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2, yLabel: 3 }}>
          <Clipped><line {...lineAcross(fr, a, b)} style={{ stroke: C.blue }} strokeWidth={2.5} /></Clipped>
          <path d={`M${X(0)},${Y(b)}L${X(1)},${Y(b)}L${X(1)},${Y(b + a)}${a === 0 ? '' : 'Z'}`} style={{ fill: a === 0 ? 'none' : C.orange, fillOpacity: 0.22, stroke: C.orange }} strokeWidth={2.5} strokeLinejoin="round" />
          <Label x={X(0.5)} y={Y(b) + (a > 0 ? 16 : -7)} anchor="middle" color={C.orange} weight={700}>1</Label>
          {a !== 0 && <Label x={X(1) + 6} y={Y(b + a / 2) + 4} color={C.orange} weight={700}>{dec(a)}</Label>}
          <circle cx={X(0)} cy={Y(b)} r={6} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />
          <Label x={X(-0.4)} y={Y(b) + 4} anchor="end" weight={700} px={X(0)}>{t('bLabel')} = {dec(b)}</Label>
          <circle cx={X(1)} cy={Y(b + a)} r={5} style={{ fill: C.orange }} />
          {x0 !== null && Math.abs(x0) <= 6 && <circle cx={X(x0)} cy={Y(0)} r={4.5} style={{ fill: C.bg, stroke: C.blue }} strokeWidth={2} />}
          <Grip id="b" cx={X(0)} cy={Y(b)} r={18} label={t('gripB')} onNudge={(_, dy) => setB(b + dy)} axis="y"
            value={{ now: b, min: -5, max: 5, text: `b = ${dec(b)}` }} />
          <Grip id="a" cx={X(1)} cy={Y(b + a)} r={18} label={t('gripA')} onNudge={(_, dy) => setA(a + dy * 0.5)} axis="y"
            value={{ now: a, min: -3, max: 3, text: `a = ${dec(a)}` }} />
        </Plane>
      </div>
      <div>
        <Stepper label={t('a')} valueText={dec(a)} value={a} min={-3} max={3} step={0.5} onChange={setA} />
        <Stepper label={t('b')} valueText={dec(b)} value={b} min={-5} max={5} step={1} onChange={setB} />
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{eq}</span>
        <span className={f.line}>{t('a')} = <b>{dec(a)}</b>{SEP[loc]}{t('b')} = <b>{dec(b)}</b>{a !== 0 && <>{SEP[loc]}{t(a > 0 ? 'up' : 'down')}</>}</span>
        {a === 0 ? <span className={f.line}>{t('flat')}</span>
          : <span className={f.line}>{fill(t(Math.abs(x0!) > 6 ? 'xout' : 'xcut'), `${eqText(x0!, 2, APPROX[loc])}`)}</span>}
      </p>
      <Choice label={t('presets')} value={preset} onChange={i => setAB([...PRESETS[i]])}
        options={PRESETS.map((p, i) => ({ key: i, label: i === 0 ? `${t('first')}: a = 1, b = 2` : `a = ${dec(p[0])}, b = ${dec(p[1])}` }))} />
    </Card>
  );
}

export const demos: LessonDemos = {
  'ab-line': () => <AbLine />,
};
