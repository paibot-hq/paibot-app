import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { LABELS, T_FIRST, T_LAST, T_START, allSplits, bestThresholds, fractionValue, fractionText, split, type Node } from './trees-ensembles-math';

// ml/trees-ensembles's demo. split-picker (step 2): twelve labelled points on a line and a threshold between two of them; the
// two children's counts and Gini impurities, their weighted mean and the decrease ΔG, with ΔG for every threshold as bars.

const r3 = fractionText; // 3 decimals, or exact with 4 (0.4375, 0.0625)
const clampT = (t: number) => Math.min(T_LAST, Math.max(T_FIRST, Math.round(t - 0.5) + 0.5));

function counts(name: string, n: Node) {
  return <span className={f.line}><b>{name}</b>：A {n.a} 個・B {n.b} 個　G = {r3(n.gini)}</span>;
}

function SplitPicker() {
  const [t, setT] = useState(T_START);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width;
  const s = split(t), splits = allSplits(), best = bestThresholds();
  const isBest = best.includes(t), zero = s.gain.num === 0;
  const tiny = s.left.n === 1 || s.right.n === 1;

  // The number line.
  const g = { l: 16, r: 16 };
  const X = (v: number) => g.l + (v - 0.5) / 12 * (w - g.l - g.r);
  const h1 = 96, axisY = 62;
  // The ΔG bars.
  const maxGain = Math.max(...splits.map(x => fractionValue(x.gain)), 1e-9);
  const h2 = 120, gb = { t: 18, b: 22 };
  const barTop = (v: number) => h2 - gb.b - v / maxGain * (h2 - gb.t - gb.b);

  // Scrubbing the number line sideways moves the threshold; a tap changes nothing.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    setT(clampT(0.5 + (x - g.l) / (w - g.l - g.r) * 12));
  };
  const stop = () => { drag.current = null; };

  let status: string, tone: 'ok' | 'warn' | undefined;
  if (isBest) { status = 'この特徴量ではいちばん良い分割'; tone = 'ok'; }
  else if (zero) { status = '分けても純粋になりません（左右とも A と B が半々で、ΔG = 0）'; tone = 'warn'; }
  else if (tiny) status = '片方の子ノードが 1 点だけです。その子が純粋でも、重みが 1/12 なので ΔG は小さくなります。';
  else status = 'しきい値を動かして、ΔG がいちばん大きい位置を探してください。';

  return (
    <DemoCard title="しきい値を動かして、不純度の減少量 ΔG を比べる">
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label="数直線上の 12 個の点（A と B）と、しきい値の縦線">
          <rect x={g.l} y={4} width={Math.max(0, X(t) - g.l)} height={axisY + 8} fill="var(--accent)" fillOpacity={0.06} />
          <line x1={g.l} x2={w - g.r} y1={axisY} y2={axisY} className={f.sMuted} />
          {LABELS.map((label, i) => {
            const cx = X(i + 1), cy = axisY - 22;
            return <g key={i}>
              {label === 'A'
                ? <circle cx={cx} cy={cy} r={8} className={f.fAccent} />
                : <rect x={cx - 7} y={cy - 7} width={14} height={14} className={f.fText} />}
              <text x={cx} y={cy - 13} textAnchor="middle" className={f.tMuted}>{label}</text>
              <text x={cx} y={axisY + 16} textAnchor="middle" className={f.tMuted}>{i + 1}</text>
            </g>;
          })}
          <line x1={X(t)} x2={X(t)} y1={4} y2={axisY + 4} className={isBest ? f.sOk : f.sText} strokeWidth={2.5} />
          <text x={Math.min(w - 50, Math.max(50, X(t)))} y={axisY + 32} textAnchor="middle" className={f.tText}>x &lt; {t}｜x &gt; {t}</text>
        </svg>
      </div>
      <p className={f.readout}>
        {counts(`左（x < ${t}、${s.left.n} 個）`, s.left)}
        {counts(`右（x > ${t}、${s.right.n} 個）`, s.right)}
        <span className={f.line}><b>重み付き平均</b> = {s.left.n}/12 × {r3(s.left.gini)} + {s.right.n}/12 × {r3(s.right.gini)} = {r3(s.weighted)}</span>
        <span className={f.big}>ΔG = {r3(s.parent.gini)} − {r3(s.weighted)} = {r3(s.gain)}</span>
      </p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label="しきい値ごとの ΔG の棒グラフ">
          <text x={g.l} y={12} className={f.tMuted}>しきい値ごとの ΔG</text>
          <line x1={g.l} x2={w - g.r} y1={h2 - gb.b} y2={h2 - gb.b} className={f.sMuted} />
          {splits.map(x => {
            const cx = X(x.threshold), bw = Math.max(6, (w - g.l - g.r) / 12 * 0.7), v = fractionValue(x.gain), on = x.threshold === t;
            return <g key={x.threshold}>
              <rect x={cx - bw / 2} y={barTop(v)} width={bw} height={Math.max(0, h2 - gb.b - barTop(v))}
                className={on ? f.fAccent : f.fMuted} fillOpacity={on ? 1 : 0.45} />
              {on && <rect x={cx - bw / 2 - 2} y={gb.t - 2} width={bw + 4} height={h2 - gb.b - gb.t + 4} className={f.sAccent} strokeWidth={1.5} rx={3} />}
              {(w >= 480 || (x.threshold - 1.5) % 2 === 0) && <text x={cx} y={h2 - 6} textAnchor="middle" className={f.tMuted}>{x.threshold.toFixed(1)}</text>}
            </g>;
          })}
        </svg>
      </div>
      {/* The slider counts the gaps (1 to 11), since its own rounding would not keep the halves. */}
      <DemoStepper label="しきい値" valueText={t.toFixed(1)} min={T_FIRST - 0.5} max={T_LAST - 0.5} step={1} value={t - 0.5} onChange={k => setT(clampT(k + 0.5))} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={isBest} onClick={() => setT(best[0])}>いちばん良い分割へ</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'split-picker': () => <SplitPicker />,
};
