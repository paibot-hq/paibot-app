import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, eqText, frac, snap } from './kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, useDrag, useLoc, type T3 } from './kit/plane';
import { A_RANGE, TABLE_X, skipZero, yOf, type PropMode } from './proportion-math';

// linear-function/proportion, steps 2 and 4 (a-slider): y = ax (a line through the origin) or y = a/x (a hyperbola), the
// constant a set by the stepper, by dragging the marked point (1, a) or (2, a/2) up and down, or by scrubbing the figure
// sideways; 0 is skipped. ":inverse" starts on y = 12/x and puts the line saying where the branches are in bold.

const W = {
  title: { ja: '比例定数 a を動かす', en: 'Move the constant of proportionality a', zh: '改变比例系数 a' },
  fig: { ja: 'グラフ', en: 'Graph of', zh: '图象' },
  mode: { ja: '関数の種類', en: 'Kind of function', zh: '函数类型' },
  direct: { ja: '比例', en: 'Direct proportion', zh: '正比例' },
  inverse: { ja: '反比例', en: 'Inverse proportion', zh: '反比例' },
  a: { ja: '比例定数 a', en: 'Constant of proportionality a', zh: '比例系数 a' },
  up: { ja: '原点を通る直線・右上がり', en: 'A line through the origin, rising to the right', zh: '过原点的直线，向右上升' },
  down: { ja: '原点を通る直線・右下がり', en: 'A line through the origin, falling to the right', zh: '过原点的直线，向右下降' },
  q13: { ja: '双曲線・曲線は右上と左下', en: 'A hyperbola: the branches are upper right and lower left', zh: '双曲线，曲线在右上和左下' },
  q24: { ja: '双曲線・曲線は左上と右下', en: 'A hyperbola: the branches are upper left and lower right', zh: '双曲线，曲线在左上和右下' },
  out2: { ja: 'x = 2 の点は図の外', en: 'The point at x = 2 is outside the figure', zh: 'x = 2 的点在图外' },
  near: { ja: '曲線は軸に近づきますが、交わりません', en: 'The curve comes close to the axes but never meets them', zh: '曲线靠近坐标轴，但不相交' },
  none: { ja: 'なし', en: 'none', zh: '无' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  grip: { ja: 'グラフ上の点（上下に動かすと a が変わる）', en: 'Point on the graph (move it up or down to change a)', zh: '图象上的点（上下移动改变 a）' },
} satisfies Record<string, T3>;
const APPROX: T3 = { ja: '≒', en: '≈', zh: '≈' };
const VIEW = { x: [-6, 6], y: [-8, 8] } as const;

const formula = (mode: PropMode, a: number) => {
  if (mode === 'direct') return `y = ${a === 1 ? '' : a === -1 ? '−' : dec(a)}x`;
  return a < 0 ? `y = −${frac(-a, 1)}/x` : `y = ${a}/x`;
};

function Proportion({ start }: { start: PropMode }) {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [mode, setMode] = useState<PropMode>(start);
  const [a, setA] = useState(A_RANGE[start].start);
  const rg = A_RANGE[mode];
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 420);
  const fr = frame(VIEW, w, { h: w });

  const set = (x: number, dir: number) => {
    const v = skipZero(Math.min(rg.max, Math.max(rg.min, snap(x, rg.step))), dir, rg.step, a);
    if (v !== a) setA(v);
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const scrubFrom = useRef(a);
  const handlers = useDrag(svgRef, fr, {
    onGrip: (_, __, y) => set(mode === 'direct' ? y : 2 * y, Math.sign((mode === 'direct' ? y : 2 * y) - a)),
    onScrub: (dx, phase) => {
      if (phase === 'start') scrubFrom.current = a;
      const per = mode === 'direct' ? 0.5 / 14 : 1 / 8; // a step every 14px (direct) or 8px (inverse)
      set(scrubFrom.current + dx * per, Math.sign(dx));
    },
  });

  const px = mode === 'direct' ? 1 : 2, py = mode === 'direct' ? a : a / 2;
  const pointIn = Math.abs(py) <= VIEW.y[1];
  const where = mode === 'direct' ? t(a > 0 ? 'up' : 'down') : t(a > 0 ? 'q13' : 'q24');
  const thick = mode === 'inverse' && Math.abs(a) <= 2;
  const cell = { padding: '2px 8px', borderBottom: '1px solid var(--line)', textAlign: 'right' as const, whiteSpace: 'nowrap' as const };

  return (
    <Card title={t('title')}>
      <Choice label={t('mode')} value={mode} onChange={m => { setMode(m); setA(A_RANGE[m].start); }}
        options={[{ key: 'direct', label: t('direct') }, { key: 'inverse', label: t('inverse') }]} />
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}>
        <Plane fr={fr} label={`${t('fig')} ${formula(mode, a)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          <Clipped>
            {mode === 'direct'
              ? <path d={curve(fr, x => a * x, VIEW.x[0], VIEW.x[1], 2)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={2.5} />
              : <>
                <path d={curve(fr, x => a / x, VIEW.x[0], -0.05, 300)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={thick ? 3.5 : 2.5} />
                <path d={curve(fr, x => a / x, 0.05, VIEW.x[1], 300)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={thick ? 3.5 : 2.5} />
              </>}
          </Clipped>
          {pointIn && <>
            <circle cx={fr.X(px)} cy={fr.Y(py)} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
            <Label x={fr.X(px) + 10} y={fr.Y(py) + (py > 6 ? 16 : -8)} weight={700} px={fr.X(px)} py={fr.Y(py)}>({px}, {dec(py)})</Label>
            <Grip id="p" cx={fr.X(px)} cy={fr.Y(py)} label={t('grip')} onNudge={(_, dy) => set(a + dy * rg.step, dy)} axis="y"
              value={{ now: a, min: rg.min, max: rg.max, text: formula(mode, a) }} />
          </>}
        </Plane>
      </div>
      <Stepper label={t('a')} valueText={dec(a)} value={a} min={rg.min} max={rg.max} step={rg.step} onChange={setA}
        fix={(x, dir) => skipZero(x, dir, rg.step, a)} />
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{formula(mode, a)}</span>
        <span className={f.line} style={start === 'inverse' && mode === 'inverse' ? { fontWeight: 700, color: 'var(--text)' } : undefined}>{where}</span>
        {mode === 'inverse' && !pointIn && <span className={f.line}>{t('out2')}</span>}
        {thick && <span className={f.line}>{t('near')}</span>}
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums' }}>
          <tbody>
            <tr><th style={{ ...cell, textAlign: 'left' }}>x</th>{TABLE_X.map(x => <td key={x} style={cell}>{dec(x)}</td>)}</tr>
            <tr><th style={{ ...cell, textAlign: 'left' }}>y</th>{TABLE_X.map(x => {
              const y = yOf(mode, a, x);
              return <td key={x} style={cell}>{y === null ? t('none') : eqText(y, 2, APPROX[loc]).replace(/^= /, '')}</td>;
            })}</tr>
          </tbody>
        </table>
      </div>
      <Choice label={t('presets')} value={a} onChange={setA}
        options={(mode === 'direct' ? [1.5, 0.5] : [12, 1]).map(v => ({ key: v, label: `a = ${v}` }))} />
    </Card>
  );
}

export const demos: LessonDemos = {
  'a-slider': () => <Proportion start="direct" />,
  'a-slider:inverse': () => <Proportion start="inverse" />,
};
