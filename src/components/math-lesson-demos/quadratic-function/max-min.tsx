import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, snap } from '../linear-function/kit/format';
import { C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { CASE_BANDS, FNS, extremes, slide, value, type Fn, type Where } from './max-min-math';

// quadratic-function/max-min, steps 3 and 4 (window): y = a(x − p)² + q over a closed interval s ≤ x ≤ t (the band), the
// greatest (●) and least (○) values on it. Drag the band's ends (their handles sit in a strip under the plot, clear of
// the curve and the axis numbers), or scrub inside the band to slide it; the steppers set s and the width. ":cases" starts on y = x² − 4x + 1 and adds three buttons that put the axis left of, in, or right of
// the interval.

const W = {
  title: { ja: '範囲を動かして、最大と最小を探す', en: 'Move the range and find the maximum and minimum', zh: '移动范围，寻找最大值和最小值' },
  titleCases: { ja: '軸が範囲のどこにあるかで場合分け', en: 'Cases by where the axis is relative to the range', zh: '按对称轴相对于范围的位置分类' },
  fig: { ja: '放物線と範囲（帯）', en: 'The parabola and the range (band)', zh: '抛物线与范围（色带）' },
  fn: { ja: '関数', en: 'Function', zh: '函数' },
  bed: { ja: '花壇 y = −x² + 10x', en: 'Flower bed y = −x² + 10x', zh: '花坛 y = −x² + 10x' },
  up: { ja: '下に凸 y = x² − 4x + 1', en: 'Opens up y = x² − 4x + 1', zh: '开口向上 y = x² − 4x + 1' },
  down: { ja: '上に凸 y = −x² + 2x + 3', en: 'Opens down y = −x² + 2x + 3', zh: '开口向下 y = −x² + 2x + 3' },
  s: { ja: '左の端 s', en: 'Left end s', zh: '左端 s' },
  width: { ja: '幅', en: 'Width', zh: '宽度' },
  axis: { ja: '軸', en: 'Axis', zh: '对称轴' },
  range: { ja: '範囲', en: 'Range', zh: '范围' },
  mid: { ja: '範囲の中央', en: 'Middle of the range', zh: '范围中点' },
  max: { ja: '最大', en: 'max', zh: '最大' },
  min: { ja: '最小', en: 'min', zh: '最小' },
  maxV: { ja: '最大値 {y}（x = {x} のとき）', en: 'Maximum {y} (at x = {x})', zh: '最大值 {y}（x = {x} 时）' },
  minV: { ja: '最小値 {y}（x = {x} のとき）', en: 'Minimum {y} (at x = {x})', zh: '最小值 {y}（x = {x} 时）' },
  bothMax: { ja: '両端で最大（同じ値 {y}、x = {x}）', en: 'Maximum at both ends (the same value {y}, x = {x})', zh: '两端都取最大（同一个值 {y}，x = {x}）' },
  bothMin: { ja: '両端で最小（同じ値 {y}、x = {x}）', en: 'Minimum at both ends (the same value {y}, x = {x})', zh: '两端都取最小（同一个值 {y}，x = {x}）' },
  left: { ja: '軸が範囲の左の外', en: 'The axis is left of the range', zh: '对称轴在范围左侧之外' },
  in: { ja: '軸が範囲の中', en: 'The axis is inside the range', zh: '对称轴在范围之内' },
  right: { ja: '軸が範囲の右の外', en: 'The axis is right of the range', zh: '对称轴在范围右侧之外' },
  cases: { ja: '軸の位置', en: 'Where the axis is', zh: '对称轴的位置' },
  cLeft: { ja: '軸が左の外', en: 'Axis left, outside', zh: '轴在左侧外' },
  cIn: { ja: '軸が中', en: 'Axis inside', zh: '轴在中间' },
  cRight: { ja: '軸が右の外', en: 'Axis right, outside', zh: '轴在右侧外' },
  gripS: { ja: '範囲の左の端', en: 'Left end of the range', zh: '范围的左端' },
  gripT: { ja: '範囲の右の端', en: 'Right end of the range', zh: '范围的右端' },
} satisfies Record<string, T3>;
const OR: T3 = { ja: '、', en: ', ', zh: '、' };
const STRIP = 40; // px under the plot for the two handles

function Window({ cases }: { cases?: boolean }) {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [key, setKey] = useState<Fn['key']>(cases ? 'up' : 'bed');
  const fn = FNS[key];
  const [[s, e], setBand] = useState<readonly [number, number]>(fn.band);
  const width = e - s;
  const maxWidth = Math.min(8, fn.lim[1] - fn.lim[0]);
  const [wrapRef, w0] = useElementWidth<HTMLDivElement>();
  const w = Math.min(w0, 420);
  const fr = frame(fn.view, w, { h: Math.round(Math.min(w * 0.95, 380)) + STRIP, below: STRIP });
  const { X, Y } = fr;
  const setEnd = (which: string, x: number) => setBand(([s0, e0]) => {
    const v = snap(x, 0.5);
    if (which === 's') return [Math.min(Math.max(v, fn.lim[0]), e0 - 0.5), e0];
    return [s0, Math.max(Math.min(v, fn.lim[1]), s0 + 0.5)];
  });
  const svgRef = useRef<SVGSVGElement>(null);
  const start = useRef<number | null>(null);
  // When the band is narrow, the handles stand 15px to either side of their ends (taken off again while dragging).
  const close = width < 1.5, off = (k: string) => (close ? (k === 's' ? -15 : 15) : 0);
  const handlers = useDrag(svgRef, fr, {
    onGrip: (k, x) => setEnd(k, x - off(k) / fr.sx),
    onScrub: (dx, phase, at) => {
      if (phase === 'start') start.current = at[0] >= s - 0.25 && at[0] <= e + 0.25 ? s : null;
      if (start.current === null) return;
      setBand(slide(fn.lim, snap(start.current + dx / fr.sx, 0.5), width));
    },
  });
  const choose = (k: Fn['key']) => { setKey(k); setBand(cases ? CASE_BANDS[k as 'up' | 'down'].right : FNS[k].band); };
  const r = extremes(fn, s, e);
  const xsText = (xs: number[]) => xs.map(x => dec(x)).join(OR[loc]);
  const fill = (k: keyof typeof W, ex: { xs: number[]; y: number }) => t(k).replace('{y}', dec(ex.y)).replace('{x}', xsText(ex.xs));
  const caseKey: Record<Where, keyof typeof W> = { left: 'left', in: 'in', right: 'right' };
  const caseNow = cases ? (Object.entries(CASE_BANDS[key as 'up' | 'down']) as [Where, readonly [number, number]][]).find(([, b]) => b[0] === s && b[1] === e)?.[0] ?? null : null;
  const yStep = key === 'bed' ? 5 : 2;
  // The handles in the strip under the plot (s's 30px to the left of t's middle when the band is narrow).
  const bottom = Y(fn.view.y[0]), gy = bottom + STRIP / 2 + 2;
  // ● max with its label above, ○ min with its label below, or beside it when the plot's bottom edge is near.
  const dots = (ex: { xs: number[]; y: number }, max: boolean) => ex.xs.map(x => {
    const cx = X(x), cy = Y(ex.y), side = !max && cy + 20 > bottom - 2;
    return <g key={`${max}${x}`}>
      <circle cx={cx} cy={cy} r={6} style={max ? { fill: C.red, stroke: C.bg } : { fill: C.bg, stroke: C.red }} strokeWidth={2.5} />
      <Label x={side ? cx + 10 : cx} y={side ? cy + 4 : cy + (max ? -11 : 20)} anchor={side ? 'start' : 'middle'} color={C.red} weight={700} size={12} px={cx} py={cy}>{t(max ? 'max' : 'min')}</Label>
    </g>;
  });
  return (
    <Card title={t(cases ? 'titleCases' : 'title')}>
      {cases && <Choice label={t('cases')} value={caseNow} onChange={(c: Where) => setBand(CASE_BANDS[key as 'up' | 'down'][c])}
        options={[{ key: 'left', label: t('cLeft') }, { key: 'in', label: t('cIn') }, { key: 'right', label: t('cRight') }]} />}
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}>
        <Plane fr={fr} label={`${t('fig')}: ${s} ≤ x ≤ ${e}`} svgRef={svgRef} handlers={handlers} grid={{ yStep, label: key === 'bed' ? 2 : 1 }}>
          <rect x={X(s)} y={fr.pad} width={X(e) - X(s)} height={bottom - fr.pad} className={f.fSoft} />
          <Clipped>
            <line x1={X(fn.p)} x2={X(fn.p)} y1={Y(fn.view.y[0])} y2={Y(fn.view.y[1])} style={{ stroke: C.muted }} strokeWidth={1} strokeDasharray="2 4" />
            <path d={curve(fr, x => value(fn, x))} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={1.4} strokeDasharray="3 4" />
            <path d={curve(fr, x => value(fn, x), s, e, 120)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={3.2} />
          </Clipped>
          {r.where === 'in' && <circle cx={X(fn.p)} cy={Y(fn.q)} r={3} style={{ fill: C.text }} />}
          {dots(r.max, true)}
          {dots(r.min, false)}
          {[['s', s], ['t', e]].map(([k, x]) => {
            const hx = X(x as number) + off(k as string);
            return <g key={k as string}>
              <line x1={X(x as number)} x2={X(x as number)} y1={fr.pad} y2={gy - 12} style={{ stroke: C.blue }} strokeWidth={1.5} />
              {close && <line x1={X(x as number)} x2={hx} y1={gy - 12} y2={gy - 6} style={{ stroke: C.blue }} strokeWidth={1.5} />}
              <rect x={hx - 9} y={gy - 12} width={18} height={24} rx={5} style={{ fill: C.blue }} />
              <Grip id={k as string} cx={hx} cy={gy} r={16} label={t(k === 's' ? 'gripS' : 'gripT')} onNudge={d => setEnd(k as string, (x as number) + d * 0.5)} axis="x"
                value={{ now: x as number, min: fn.lim[0], max: fn.lim[1], text: `${k === 's' ? 's' : 't'} = ${dec(x as number)}` }} />
            </g>;
          })}
        </Plane>
      </div>
      <Choice label={t('fn')} value={key} onChange={choose}
        options={(cases ? (['up', 'down'] as const) : (['bed', 'up', 'down'] as const)).map(k => ({ key: k, label: t(k) }))} />
      <div>
        <Stepper label={t('s')} valueText={dec(s)} value={s} min={fn.lim[0]} max={fn.lim[1] - width} step={0.5} onChange={x => setBand([x, x + width])} />
        <Stepper label={t('width')} valueText={dec(width)} value={width} min={0.5} max={maxWidth} step={0.5} onChange={x => setBand(slide(fn.lim, s, x))} />
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t('axis')} x = {dec(fn.p)} · {t('range')} {dec(s)} ≤ x ≤ {dec(e)} · {t('mid')} m = {dec(r.mid)}</span>
        <span className={f.big}>{r.max.xs.length > 1 ? fill('bothMax', r.max) : fill('maxV', r.max)}</span>
        <span className={f.big}>{r.min.xs.length > 1 ? fill('bothMin', r.min) : fill('minV', r.min)}</span>
        <span className={f.line} style={cases ? { fontWeight: 700, color: 'var(--text)' } : undefined}>{t(caseKey[r.where])}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'window': () => <Window />,
  'window:cases': () => <Window cases />,
};
