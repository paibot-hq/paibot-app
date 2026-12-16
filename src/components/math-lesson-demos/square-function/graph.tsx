import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, snap } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';

// square-function/graph, step 3 (a-slider): y = ax² with a in −5…5 (0 skipped); the points at x = ±1 sit at height a, and
// one shape can be kept as a faint dashed copy to compare how wide two parabolas open. a by the stepper, by dragging the
// point (1, a) up and down, or by scrubbing the figure sideways.

const W = {
  title: { ja: 'a を動かして、放物線の開き方を見る', en: 'Move a and watch how wide the parabola opens', zh: '改变 a，观察抛物线的开口' },
  fig: { ja: '放物線のグラフ', en: 'Graph of the parabola', zh: '抛物线的图象' },
  a: { ja: '比例定数 a', en: 'Constant of proportionality a', zh: '比例系数 a' },
  up: { ja: '上に開く（y ≥ 0、原点で最小）', en: 'Opens upward (y ≥ 0, least at the origin)', zh: '开口向上（y ≥ 0，在原点取最小值）' },
  down: { ja: '下に開く（y ≤ 0、原点で最大）', en: 'Opens downward (y ≤ 0, greatest at the origin)', zh: '开口向下（y ≤ 0，在原点取最大值）' },
  at1: { ja: 'x = 1 のとき y = a = {v}', en: 'At x = 1, y = a = {v}', zh: 'x = 1 时 y = a = {v}' },
  at2: { ja: 'x = 2 のとき y = 4a = {v}', en: 'At x = 2, y = 4a = {v}', zh: 'x = 2 时 y = 4a = {v}' },
  out2: { ja: 'x = 2 の点は図の外', en: 'The point at x = 2 is outside the figure', zh: 'x = 2 的点在图外' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  fall: { ja: '4.9（落下）', en: '4.9 (falling)', zh: '4.9（下落）' },
  keep: { ja: 'いまの形を残す', en: 'Keep this shape', zh: '保留当前形状' },
  clear: { ja: '消す', en: 'Clear', zh: '清除' },
  kept: { ja: '点線：残した y = {v}', en: 'Dashed: the kept y = {v}', zh: '虚线为保留的 y = {v}' },
  grip: { ja: '点 (1, a)（上下に動かすと a が変わる）', en: 'Point (1, a) (move it up or down to change a)', zh: '点 (1, a)（上下移动改变 a）' },
} satisfies Record<string, T3>;
const fill = (s: string, v: string) => s.replace('{v}', v);
const eq = (a: number) => `${a === 1 ? '' : a === -1 ? '−' : dec(a, 1)}x²`;
// a stepped by 0.1 inside −5…5; landing on 0 goes on to ±0.1 the way it was moving.
const fixA = (x: number, dir: number, old: number) => {
  const v = clamp(snap(x, 0.1), -5, 5);
  return v !== 0 ? v : (dir || (old < 0 ? 1 : -1)) > 0 ? 0.1 : -0.1;
};

function ASlider() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [a, setA] = useState(3);
  const [kept, setKept] = useState<number | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 420);
  const fr = frame({ x: [-4, 4], y: [-10, 10] }, w, { h: Math.round(Math.min(w * 1.15, 440)) });
  const set = (x: number) => setA(old => fixA(x, Math.sign(x - old), old));
  const svgRef = useRef<SVGSVGElement>(null);
  const from = useRef(a);
  const handlers = useDrag(svgRef, fr, {
    onGrip: (_, __, y) => set(y),
    onScrub: (dx, phase) => { if (phase === 'start') from.current = a; set(from.current + dx / 12 * 0.1); },
  });
  const { X, Y } = fr;
  const in2 = Math.abs(a) <= 2.5;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}>
        <Plane fr={fr} label={`${t('fig')} y = ${eq(a)}`} svgRef={svgRef} handlers={handlers} grid={{ yStep: 1, yLabel: 2 }}>
          <Clipped>
            {kept !== null && <path d={curve(fr, x => kept * x * x)} style={{ stroke: C.muted, fill: 'none' }} strokeWidth={2} strokeDasharray="3 4" />}
            <path d={curve(fr, x => a * x * x)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={2.5} />
          </Clipped>
          {[-1, 1].map(x => <circle key={x} cx={X(x)} cy={Y(a)} r={5.5} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />)}
          {in2 && [-2, 2].map(x => <circle key={x} cx={X(x)} cy={Y(4 * a)} r={4.5} style={{ fill: C.bg, stroke: C.blue }} strokeWidth={2} />)}
          <Label x={X(1) + 10} y={Y(a) + (a > 0 ? 14 : -6)} weight={700} px={X(1)} py={Y(a)}>(1, {dec(a, 1)})</Label>
          <Grip id="a" cx={X(1)} cy={Y(a)} r={20} label={t('grip')} onNudge={(_, dy) => set(a + dy * 0.1)} axis="y"
            value={{ now: a, min: -5, max: 5, text: `a = ${dec(a, 1)}` }} />
        </Plane>
      </div>
      <Stepper label={t('a')} valueText={dec(a, 1)} value={a} min={-5} max={5} step={0.1} onChange={setA} fix={(x, dir) => fixA(x, dir, a)} />
      <Choice label={t('presets')} value={a} onChange={setA}
        options={[{ key: 3, label: '3' }, { key: 4.9, label: t('fall') }, { key: 0.2, label: '0.2' }, { key: -0.6, label: '−0.6' }]} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setKept(a)}>{t('keep')}</button>
        <button type="button" className={f.button} disabled={kept === null} onClick={() => setKept(null)}>{t('clear')}</button>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>y = {eq(a)}</span>
        <span className={f.line}>{t(a > 0 ? 'up' : 'down')}</span>
        <span className={f.line}>{fill(t('at1'), dec(a, 1))}</span>
        <span className={f.line}>{fill(t('at2'), dec(4 * a, 1))}</span>
        {!in2 && <span className={f.line}>{t('out2')}</span>}
        {kept !== null && <span className={f.line}>{fill(t('kept'), eq(kept))}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'a-slider': () => <ASlider />,
};
