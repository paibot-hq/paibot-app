import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, N_MAX, rectangles, riemannSum, type Rule } from './definite-math';

// integral/definite's riemann demo (step 1): n rectangles under the car's speed v = 0.3t² (or y = x − 2), blue above the
// axis and red below (counted as negative). Change n with the slider or by scrubbing sideways; the sum heads for the
// definite integral.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: '区切りを細かくすると、長方形の面積の和はどこへ行く？',
    aria: (c: string, n: number, s: string) => `${c} のグラフと ${n} 本の長方形。面積の和 ${s}`,
    pieces: '区切りの数 n', rule: '高さの取り方',
    rules: { left: '左端', mid: '中点', right: '右端' } satisfies Record<Rule, string>,
    sum: '長方形の面積の和', carSum: '道のりの近似', exact: '定積分の値', diff: '差', car: '車', unit: ' m',
    hint: '図を横になぞっても n を変えられます。',
  },
  en: {
    c: ': ',
    title: 'Make the pieces finer: where does the sum of the rectangles go?',
    aria: (c: string, n: number, s: string) => `The graph of ${c} with ${n} rectangles. Sum of areas ${s}`,
    pieces: 'Number of pieces n', rule: 'Height taken at',
    rules: { left: 'Left end', mid: 'Midpoint', right: 'Right end' } satisfies Record<Rule, string>,
    sum: 'Sum of the rectangle areas', carSum: 'Approximate distance', exact: 'Definite integral', diff: 'Difference', car: 'Car', unit: ' m',
    hint: 'You can also slide sideways across the figure to change n.',
  },
  zh: {
    c: ': ',
    title: '分割得更细，长方形面积之和会去向哪里？',
    aria: (c: string, n: number, s: string) => `${c} 的图象和 ${n} 个长方形。面积之和 ${s}`,
    pieces: '分割数 n', rule: '高的取法',
    rules: { left: '左端点', mid: '中点', right: '右端点' } satisfies Record<Rule, string>,
    sum: '长方形面积之和', carSum: '路程的近似值', exact: '定积分的值', diff: '差', car: '汽车', unit: ' m',
    hint: '在图上横向滑动也能改变 n。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Riemann() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [n, setN] = useState(curve.n0);
  const [rule, setRule] = useState<Rule>('mid');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 30, r: 8, t: 8, b: 22 };
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (y - y0) / (y1 - y0) * (h - g.t - g.b);
  const rects = rectangles(curve, n, rule), sum = riemannSum(curve, n, rule);
  const isCar = curve.key === 'car', unit = isCar ? t.unit : '';
  let path = '';
  for (let i = 0; i <= 160; i++) {
    const x = curve.a + (curve.b - curve.a) * i / 160;
    path += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(curve.f(x)).toFixed(1)}`;
  }
  const thin = n > 30;
  const yTicks = isCar ? [0, 10, 20, 30] : [-2, -1, 0, 1, 2];
  const xTicks = isCar ? [0, 2, 4, 6, 8, 10] : [0, 1, 2, 3, 4];
  const sumText = fmt(sum, 4);

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; n0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setN(clamp(d.n0 + Math.round((event.clientX - d.x) / 6), 1, N_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const pick = (i: number) => { setWhich(i); setN(CURVES[i].n0); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, n0: n }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(curve.label, n, sumText)}>
          {yTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          {xTicks.map(v => <text key={v} x={X(v)} y={h - 6} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          {rects.map((r, i) => {
            if (Math.abs(r.h) < 1e-12) return <line key={i} x1={X(r.x)} x2={X(r.x + r.w)} y1={Y(0)} y2={Y(0)} className={f.sAccent} strokeWidth={2} />;
            const top = Y(Math.max(0, r.h)), bottom = Y(Math.min(0, r.h));
            const fill = r.h > 0 ? 'var(--accent)' : 'var(--error)';
            return <rect key={i} x={X(r.x)} y={top} width={Math.max(0.5, X(r.x + r.w) - X(r.x))} height={bottom - top}
              style={{ fill, fillOpacity: 0.35, stroke: thin ? 'none' : fill, strokeWidth: 1 }} />;
          })}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={g.t} y2={h - g.b} className={f.sMuted} />
          <path d={path} className={f.sText} strokeWidth={2} />
          <text x={w - g.r - 2} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>{curve.axes[0]}</text>
          <text x={X(0) + 5} y={g.t + 11} className={f.tMuted}>{curve.axes[1]}</text>
        </svg>
      </div>
      <DemoStepper label={t.pieces} valueText={String(n)} min={1} max={N_MAX} step={1} value={n} onChange={v => setN(clamp(v, 1, N_MAX))} />
      <div className={f.row} role="group" aria-label="f">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>
          {c.key === 'car' ? `${t.car} ${c.label}` : c.label}</button>)}
      </div>
      <div className={f.row} role="group" aria-label={t.rule}>
        {(['left', 'mid', 'right'] as const).map(r => <button key={r} type="button" className={f.button} aria-pressed={rule === r} onClick={() => setRule(r)}>{t.rules[r]}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>n = <b>{n}</b>　{t.rule}{t.c}<b>{t.rules[rule]}</b></span>
        <span className={f.big}>{isCar ? t.carSum : t.sum} = {sumText}{unit}</span>
        <span className={f.line}>{t.exact} ∫<sub>{curve.a}</sub><sup>{curve.b}</sup> {curve.integrand} = <b>{curve.exact}{unit}</b>　{t.diff} {fmt(sum - curve.exact, 4)}{unit}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'riemann': () => <Riemann />,
};
