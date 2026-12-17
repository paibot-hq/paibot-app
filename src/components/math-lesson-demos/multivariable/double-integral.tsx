import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { H, N_MAX, SCALE, VOLUME, W, pieces, volumeSum, type Mode } from './double-integral-math';

// multivariable/double-integral's slices demo (step 1): the base 0 ≤ x ≤ 2, 0 ≤ y ≤ 3 seen from above, cut into n × n cells
// (each shaded by the height 1 + xy at its lower-left corner), or into n slabs across x or across y (shaded by the
// cross-section's area at the left edge). Change n with the slider or by scrubbing sideways; every way heads for 15.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '柱や板の体積の和は、15 に近づく',
    aria: (m: string, n: number, s: string) => `底面の長方形を真上から見た図（${m}、n = ${n}）。和 ${s}`,
    modes: { grid: 'マスに分ける', x: 'x で薄切り', y: 'y で薄切り' } satisfies Record<Mode, string>,
    legend: { grid: '高さ', x: '切り口の面積', y: '切り口の面積' } satisfies Record<Mode, string>,
    sum: { grid: '柱の体積の和 Σ f(xᵢ, yⱼ)ΔxΔy', x: '板の体積の和 Σ A(xᵢ)Δx', y: '板の体積の和 Σ B(yⱼ)Δy' } satisfies Record<Mode, string>,
    pieces: '分ける数 n', exact: '本当の体積', diff: '差', hint: '図を横になぞっても n を変えられます。',
    shade: '色の濃さ：', how: '分け方',
  },
  en: {
    title: 'The total volume of the columns or slabs approaches 15',
    aria: (m: string, n: number, s: string) => `The base rectangle seen from above (${m}, n = ${n}). Sum ${s}`,
    modes: { grid: 'Split into cells', x: 'Slice across x', y: 'Slice across y' } satisfies Record<Mode, string>,
    legend: { grid: 'Height', x: 'Cross-section area', y: 'Cross-section area' } satisfies Record<Mode, string>,
    sum: { grid: 'Total volume of the columns Σ f(xᵢ, yⱼ)ΔxΔy', x: 'Total volume of the slabs Σ A(xᵢ)Δx', y: 'Total volume of the slabs Σ B(yⱼ)Δy' } satisfies Record<Mode, string>,
    pieces: 'Number of divisions n', exact: 'True volume', diff: 'Difference', hint: 'You can also slide sideways across the figure to change n.',
    shade: 'Shade: ', how: 'How to divide',
  },
  zh: {
    title: '柱或板的体积之和趋近于 15',
    aria: (m: string, n: number, s: string) => `从正上方看底面矩形的图（${m}，n = ${n}）。和 ${s}`,
    modes: { grid: '分成小格', x: '沿 x 切薄片', y: '沿 y 切薄片' } satisfies Record<Mode, string>,
    legend: { grid: '高', x: '截面面积', y: '截面面积' } satisfies Record<Mode, string>,
    sum: { grid: '柱的体积之和 Σ f(xᵢ, yⱼ)ΔxΔy', x: '板的体积之和 Σ A(xᵢ)Δx', y: '板的体积之和 Σ B(yⱼ)Δy' } satisfies Record<Mode, string>,
    pieces: '分割数 n', exact: '真实的体积', diff: '差', hint: '在图上横向滑动也能改变 n。',
    shade: '颜色深浅: ', how: '分割方式',
  },
};

// What the shade stands for, as a symbol (the legend's heading, narrow enough for its column) and in full (under the figure).
const SYMBOL: Record<Mode, string> = { grid: 'z', x: 'A(x)', y: 'B(y)' };
const FORMULA: Record<Mode, string> = { grid: 'z = 1 + xy', x: 'A(x) = 3 + 4.5x', y: 'B(y) = 2 + 2y' };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const shade = (v: number, [lo, hi]: [number, number]) => 0.08 + 0.77 * clamp((v - lo) / (hi - lo), 0, 1);

function Slices() {
  const t = T[useLang()];
  const [mode, setMode] = useState<Mode>('grid');
  const [n, setN] = useState(2);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [barRef, barWidth] = useElementWidth<HTMLDivElement>();
  const legendW = 64, g = { l: 22, t: 22, b: 22 }; // room above for the axis name y, clear of the tick 3
  const plotH = Math.min(330, (width - legendW - g.l - 8) * H / W);
  const s = plotH / H, plotW = W * s;
  const left = g.l + Math.max(0, (width - legendW - g.l - plotW) / 2);
  const svgH = plotH + g.t + g.b;
  const X = (x: number) => left + x * s, Y = (y: number) => g.t + plotH - y * s;
  const scale = SCALE[mode], list = pieces(mode, n), sum = volumeSum(mode, n);
  const fine = n > 8;
  const lx = width - legendW + 14, lh = Math.min(160, plotH), steps = 20;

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
    setN(clamp(d.n0 + Math.round((event.clientX - d.x) / 10), 1, N_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const BX = (v: number) => 2 + Math.min(1, v / VOLUME) * (barWidth - 4);

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, n0: n }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={width} height={svgH} viewBox={`0 0 ${width} ${svgH}`} role="img" aria-label={t.aria(t.modes[mode], n, fmt(sum, 4))}>
          {list.map((p, i) => <rect key={i} x={X(p.x)} y={Y(p.y + p.h)} width={p.w * s} height={p.h * s}
            style={{ fill: 'var(--accent)', fillOpacity: shade(p.v, scale), stroke: 'var(--bg)', strokeWidth: fine ? 0.6 : 1.2 }} />)}
          <rect x={X(0)} y={Y(H)} width={plotW} height={plotH} className={f.sText} strokeWidth={1.2} />
          {[0, 1, 2].map(v => <text key={`x${v}`} x={X(v)} y={svgH - 6} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          {[0, 1, 2, 3].map(v => <text key={`y${v}`} x={X(0) - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>)}
          <text x={X(W) + 12} y={svgH - 6} className={f.tMuted}>x</text>
          <text x={X(0) - 5} y={g.t - 8} textAnchor="end" className={f.tMuted}>y</text>
          <text x={lx} y={g.t + 10} className={f.tMuted}>{SYMBOL[mode]}</text>
          {Array.from({ length: steps }, (_, i) => {
            const v = scale[0] + (scale[1] - scale[0]) * (i + 0.5) / steps;
            return <rect key={i} x={lx} y={g.t + 18 + lh - (i + 1) * lh / steps} width={14} height={lh / steps + 0.5} style={{ fill: 'var(--accent)', fillOpacity: shade(v, scale), stroke: 'none' }} />;
          })}
          <rect x={lx} y={g.t + 18} width={14} height={lh} className={f.sLine} />
          <text x={lx + 18} y={g.t + 18 + 10} className={f.tMuted}>{scale[1]}</text>
          <text x={lx + 18} y={g.t + 18 + lh} className={f.tMuted}>{scale[0]}</text>
        </svg>
      </div>
      <div className={f.row} role="group" aria-label={t.how}>
        {(['grid', 'x', 'y'] as const).map(m => <button key={m} type="button" className={f.button} aria-pressed={mode === m} onClick={() => setMode(m)}>{t.modes[m]}</button>)}
      </div>
      <DemoStepper label={t.pieces} valueText={String(n)} min={1} max={N_MAX} step={1} value={n} onChange={v => setN(clamp(v, 1, N_MAX))} />
      <div className={f.readout} aria-live="polite">
        <span className={f.line}>{t.sum[mode]}</span>
        <span className={f.big}>= {fmt(sum, 4)}</span>
        <span className={f.line}>{t.exact} <b>15</b>　{t.diff} {fmt(sum - VOLUME, 4)}</span>
        <div ref={barRef} style={{ width: '100%' }}>
          <svg width={barWidth} height={26} viewBox={`0 0 ${barWidth} 26`} aria-hidden="true">
            <rect x={2} y={4} width={barWidth - 4} height={18} rx={3} style={{ fill: 'var(--line)' }} />
            <rect x={2} y={4} width={Math.max(0, BX(sum) - 2)} height={18} rx={3} className={f.fAccent} />
          </svg>
        </div>
        <span className={f.line}>{t.shade}{t.legend[mode]} {FORMULA[mode]}</span>
        <span className={f.line}>{t.hint}</span>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slices': () => <Slices />,
};
