import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { K0, K_MAX, STRETCHES, bOf, endText, epsOf, fixedEnd, interval, type Stretch } from './improper-math';

// improper-integral/improper's stretch demo (step 1): the area under (1/3)e^(−x/3) from 0 to b, and four more (x^(−3/2) and
// 1/x from 1 to b, x^(−1/2) and 1/x from ε to 1). Stretch b to the right (or ε towards 0) on a log scale with the slider or
// by scrubbing sideways; the area settles (1, 2) or grows without bound, also shown as a bar.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: '端を伸ばすと、面積はどこへ行く？',
    aria: (s: string, a: string) => `${s} のグラフと、積分する範囲の塗り。面積 ${a}`,
    range: (s: Stretch) => (s.end === 'upper' ? `${fixedEnd(s)} から b まで` : 'ε から 1 まで'),
    interval: '区間', area: '面積', goes: '行き先',
    goal: (l: number | null) => (l === null ? '限りなく大きくなる（発散）' : `${l} に近づく（収束）`),
    right: (b: string) => `→ x = ${b} まで続く`, up: '↑ 上へどこまでも続く',
    hint: '図を横になぞっても端を動かせます（目盛りは対数）。',
  },
  en: {
    c: ': ',
    title: 'Stretch the end: where does the area go?',
    aria: (s: string, a: string) => `The graph of ${s}, the range of integration shaded. Area ${a}`,
    range: (s: Stretch) => (s.end === 'upper' ? `from ${fixedEnd(s)} to b` : 'from ε to 1'),
    interval: 'Interval', area: 'Area', goes: 'Heading for',
    goal: (l: number | null) => (l === null ? 'Grows without bound (diverges)' : `Approaches ${l} (converges)`),
    right: (b: string) => `→ continues to x = ${b}`, up: '↑ goes up without end',
    hint: 'You can also slide sideways across the figure to move the end (log scale).',
  },
  zh: {
    c: '：',
    title: '把端点拉长，面积会去向哪里？',
    aria: (s: string, a: string) => `${s} 的图象及积分范围的涂色。面积 ${a}`,
    range: (s: Stretch) => (s.end === 'upper' ? `从 ${fixedEnd(s)} 到 b` : '从 ε 到 1'),
    interval: '区间', area: '面积', goes: '去向',
    goal: (l: number | null) => (l === null ? '无限增大（发散）' : `趋近于 ${l}（收敛）`),
    right: (b: string) => `→ 一直延续到 x = ${b}`, up: '↑ 向上无限延伸',
    hint: '在图上横向滑动也能移动端点（刻度为对数）。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const MARKS = ['①', '②', '③', '④', '⑤'];

function Stretching() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const s = STRETCHES[which];
  const [k, setK] = useState(K0);
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [barRef, barWidth] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 30, r: 8, t: 20, b: 20 };
  const { x: [x0, x1], y: [y0, y1] } = s.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (clamp(y, y0, y1) - y0) / (y1 - y0) * (h - g.t - g.b);
  const [lo, hi] = interval(s, k), area = s.area(k);
  const endValue = s.end === 'upper' ? bOf(k) : epsOf(k);
  const endName = s.end === 'upper' ? 'b' : 'ε';
  const start = Math.max(x0 + (x1 - x0) / 400, 1e-4);
  let curve = '';
  for (let i = 0; i <= 300; i++) {
    const x = start + (x1 - start) * i / 300;
    curve += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(s.f(x)).toFixed(1)}`;
  }
  let fill = '';
  const right = Math.min(hi, x1);
  if (hi - lo > 1e-12) {
    // Densest near the left end, where 1/x and x^(−1/2) climb fastest.
    for (let i = 0; i <= 200; i++) {
      const x = lo + (right - lo) * (i / 200) ** 2;
      fill += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(s.f(x)).toFixed(1)}`;
    }
    fill += `L${X(right)},${Y(0)}L${X(lo)},${Y(0)}Z`;
  }
  const areaText = fmt(area, 4);
  const xTicks = s.view.x[1] > 2 ? [0, 4, 8, 12, 16] : [0, 0.5, 1];
  const yTicks = s.view.y[1] <= 0.4 ? [0, 0.2, 0.4] : s.view.y[1] <= 1.1 ? [0, 0.5, 1] : [0, 5, 10];

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    // b grows to the right; ε shrinks towards 0, which is to the left.
    const dk = Math.round((event.clientX - d.x) * 1.2);
    setK(clamp(d.k0 + (s.end === 'upper' ? dk : -dk), 0, K_MAX));
  };
  const stop = () => { drag.current = null; };

  const bw = barWidth, BX = (v: number) => 2 + Math.min(1, v / s.barMax) * (bw - 4);

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(s.label, areaText)}>
          <defs><clipPath id={ids}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          {yTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {xTicks.map(v => <text key={v} x={X(v)} y={h - 5} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <g clipPath={`url(#${ids})`}>
            {fill && <path d={fill} style={{ fill: 'var(--accent)', fillOpacity: 0.3, stroke: 'none' }} />}
            <path d={curve} className={f.sText} strokeWidth={2} />
          </g>
          {hi - lo > 1e-12 && hi <= x1 && <line x1={X(hi)} x2={X(hi)} y1={Y(0)} y2={Y(s.f(hi))} className={f.sAccent} strokeWidth={2} />}
          {s.end === 'lower' && hi - lo > 1e-12 && <line x1={X(lo)} x2={X(lo)} y1={Y(0)} y2={Y(s.f(lo))} className={f.sAccent} strokeWidth={2} />}
          {hi > x1 && <text x={w - g.r} y={Y(0) - 8} textAnchor="end" className={f.tAccent}>{t.right(endText(hi))}</text>}
          {s.end === 'lower' && <text x={g.l + 6} y={g.t - 6} className={f.tMuted}>{t.up}</text>}
        </svg>
      </div>
      <div role="group" aria-label="f(x)" className={f.row}>
        {STRETCHES.map((st, i) => <button key={st.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => setWhich(i)}>
          {MARKS[i]} {st.label}, {t.range(st)}</button>)}
      </div>
      <DemoStepper label={endName} valueText={endText(endValue)} min={0} max={K_MAX} step={1} value={k} onChange={v => setK(clamp(v, 0, K_MAX))} />
      <div className={f.readout} aria-live="polite">
        <span className={f.line}>{t.interval}{t.c}<b>{s.end === 'upper' ? fixedEnd(s) : endText(lo)} ≤ x ≤ {s.end === 'upper' ? endText(hi) : '1'}</b></span>
        <span className={f.big}>{t.area} = {areaText}</span>
        <div ref={barRef} style={{ width: '100%' }}>
          <svg width={bw} height={26} viewBox={`0 0 ${bw} 26`} role="img" aria-label={`${t.area} ${areaText}`}>
            <rect x={2} y={4} width={bw - 4} height={18} rx={3} style={{ fill: 'var(--line)' }} />
            <rect x={2} y={4} width={Math.max(0, BX(area) - 2)} height={18} rx={3} className={f.fAccent} />
            {s.limit !== null && <line x1={BX(s.limit)} x2={BX(s.limit)} y1={0} y2={26} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />}
          </svg>
        </div>
        <span className={s.limit === null ? f.warnLine : f.line}>{t.goes}{t.c}<b>{t.goal(s.limit)}</b></span>
        <span className={f.line}>{t.hint}</span>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'stretch': () => <Stretching />,
};
