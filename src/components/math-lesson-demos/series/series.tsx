import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { N_MAX, SERIES, partialSums, ticks } from './series-math';

// series/series's partial-sums demo (step 1): the partial sums S₁ … S_N of Σ1/k², Σ1/k, Σ(−1)^(k+1)/k or Σ0.9^k as joined
// dots, with the sum as a dashed line when the series converges. Change N with the slider or by scrubbing sideways.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

// A whole number as subscript digits (10 → "₁₀"), for S₁₀ in the spoken text.
const sub = (n: number) => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

const T = {
  ja: {
    title: '部分和 Sₙ の行き先を比べる',
    aria: (s: string, n: number, v: string) => `${s} の部分和 S₁〜S${sub(n)} の点のグラフ。S${sub(n)} = ${v}`,
    terms: '項の数 N', term: '第 N 項', sum: '和', diff: '和との差', none: '和はない（発散）', from1: '（k = 1 から）',
    hint: '図を横になぞっても N を変えられます。',
  },
  en: {
    title: 'Compare where the partial sums Sₙ are heading',
    aria: (s: string, n: number, v: string) => `Dots of the partial sums S₁ to S${sub(n)} of ${s}. S${sub(n)} = ${v}`,
    terms: 'Number of terms N', term: 'Term N', sum: 'Sum', diff: 'Difference from the sum', none: 'No sum (diverges)', from1: ' (from k = 1)',
    hint: 'You can also slide sideways across the figure to change N.',
  },
  zh: {
    title: '比较部分和 Sₙ 的去向',
    aria: (s: string, n: number, v: string) => `${s} 的部分和 S₁～S${sub(n)} 的点图。S${sub(n)} = ${v}`,
    terms: '项数 N', term: '第 N 项', sum: '和', diff: '与和的差', none: '没有和（发散）', from1: '（从 k = 1 起）',
    hint: '在图上横向滑动也能改变 N。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function PartialSums() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const series = SERIES[which];
  const [n, setN] = useState(10);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 34, r: 12, t: 10, b: 22 };
  const X = (k: number) => (n === 1 ? (g.l + w - g.r) / 2 : g.l + 6 + (k - 1) / (n - 1) * (w - g.l - g.r - 12));
  const Y = (v: number) => h - g.b - v / series.yMax * (h - g.t - g.b);
  const sums = partialSums(series, n), sN = sums[n - 1], aN = series.term(n);
  const r = n > 40 ? 2 : 3.5;
  const line = sums.map((s, i) => `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)},${Y(s).toFixed(1)}`).join('');
  const yTicks = series.yMax <= 1.1 ? [0, 0.5, 1] : series.yMax <= 2 ? [0, 0.5, 1, 1.5, 2] : series.yMax <= 6 ? [0, 2, 4, 6] : [0, 2, 4, 6, 8, 10];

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
    setN(clamp(d.n0 + Math.round((event.clientX - d.x) / 4), 1, N_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, n0: n }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(series.label, n, fmt(sN, 6))}>
          {yTicks.map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {ticks(n).map(k => <text key={k} x={X(k)} y={h - 6} textAnchor="middle" className={f.tMuted}>{k}</text>)}
          {series.sum !== null && <>
            <line x1={g.l} x2={w - g.r} y1={Y(series.sum)} y2={Y(series.sum)} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} />
            <text x={w - g.r} y={Y(series.sum) - 5} textAnchor="end" className={f.tOk}>{series.sumText} ≈ {fmt(series.sum, 4)}</text>
          </>}
          {n > 1 && <path d={line} className={f.sAccent} strokeWidth={1} strokeOpacity={0.7} />}
          {sums.map((s, i) => <circle key={i} cx={X(i + 1)} cy={Y(s)} r={r} className={f.fAccent} />)}
        </svg>
      </div>
      <DemoStepper label={t.terms} valueText={String(n)} min={1} max={N_MAX} step={1} value={n} onChange={v => setN(clamp(v, 1, N_MAX))} />
      <div className={f.row} role="group" aria-label="Σ">
        {SERIES.map((s, i) => <button key={s.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => setWhich(i)}>
          {s.label}{s.key === 'geometric' ? t.from1 : ''}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>N = <b>{n}</b>　{t.term} a<sub>N</sub> = <b>{fmt(aN, 6)}</b></span>
        <span className={f.big}>S<sub>N</sub> = {fmt(sN, 6)}</span>
        {series.sum === null ? <span className={f.warnLine}>{t.none}</span>
          : <span className={f.line}>{t.sum} = <b>{fmt(series.sum, 4)}</b>　{t.diff} {fmt(sN - series.sum, 6)}</span>}
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'partial-sums': () => <PartialSums />,
};
