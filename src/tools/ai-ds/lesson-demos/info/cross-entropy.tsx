import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';

// info/cross-entropy's demos, from the approved sample page. loss-curve (step 1): the penalty −ln q against the probability q
// given to the right answer; scrub the graph sideways, or tap forecaster A (0.02), B (0.30) or a perfect hit (1).

const Y_MAX = 7.2; // −ln 0.001 ≈ 6.91 fits
const Q_MIN = 0.001;
const MARKS = [['A', 0.02], ['B', 0.3]] as const;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function LossCurve() {
  const [q, setQ] = useState(0.3);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = Math.round(clamp(w * 0.62, 220, 320));
  const g = { l: 34, r: 14, t: 12, b: 42 };
  const X = (v: number) => g.l + v * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - (v / Y_MAX) * (h - g.t - g.b);
  let curve = '';
  for (let i = 0; i <= 240; i++) {
    const x = 10 ** (-3 + 3 * i / 240);
    curve += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(-Math.log(x)).toFixed(1)}`;
  }
  const loss = -Math.log(q);

  // A tap changes nothing; q follows the finger only once it has moved 6px sideways (and more than up or down).
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const follow = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setQ(clamp(Math.round(((event.clientX - rect.left - g.l) / (w - g.l - g.r)) * 1000) / 1000, Q_MIN, 1));
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    follow(event);
  };
  const stop = () => { drag.current = null; };

  return (
    <DemoCard title="罰 −ln q のグラフ">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>罰 = −ln {q.toFixed(3)} = {fmt(loss)} ナット</span>
        <span className={f.line}>底 2 で測ると {fmt(loss / Math.LN2)} ビット</span>
        {q < 0.05 && <span className={f.warnLine}>正解にほとんど確率を付けなかった領域です。ここから先は、少し動かすだけで罰が大きく跳ね上がります。</span>}
        {q > 0.9 && <span className={f.line}>ほぼ当たりです。罰はほとんど 0 です。</span>}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="正解に付けた確率 q と罰 −ln q のグラフ">
          {[0, 1, 2, 3, 4, 5, 6, 7].map(k => <g key={k}>
            <line x1={g.l} x2={w - g.r} y1={Y(k)} y2={Y(k)} className={f.sLine} />
            <text x={g.l - 6} y={Y(k) + 4} textAnchor="end" className={f.tMuted}>{k}</text>
          </g>)}
          {[0, 0.25, 0.5, 0.75, 1].map(v => <text key={v} x={X(v)} y={h - g.b + 17} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <text x={(g.l + w - g.r) / 2} y={h - 6} textAnchor="middle" className={f.tText}>正解に付けた確率 q</text>
          <text x={w - g.r} y={g.t + 14} textAnchor="end" className={f.tText}>罰 −ln q（ナット）</text>
          <path d={curve} className={f.sAccent} strokeWidth={2.5} />
          {MARKS.map(([name, v]) => <g key={name}>
            <circle cx={X(v)} cy={Y(-Math.log(v))} r={5} className={f.sMuted} strokeWidth={1.5} />
            <text x={X(v) + 9} y={Y(-Math.log(v)) - 7} className={f.tMuted}>{name}</text>
          </g>)}
          <line x1={X(q)} x2={X(q)} y1={Y(0)} y2={Y(loss)} className={f.sError} strokeWidth={5} strokeLinecap="round" />
          <circle cx={X(q)} cy={Y(loss)} r={8} className={f.fAccent} />
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setQ(0.02)}>予報士 A（0.02）</button>
        <button type="button" className={f.button} onClick={() => setQ(0.3)}>予報士 B（0.30）</button>
        <button type="button" className={f.button} onClick={() => setQ(1)}>完全に当てた（1）</button>
      </div>
      <details className={f.more}>
        <summary>スライダーで細かく動かす</summary>
        <label className={f.slider}>正解に付けた確率 q：<b>{q.toFixed(3)}</b>
          <input type="range" min={Q_MIN} max={1} step={0.001} value={q} onChange={event => setQ(clamp(Number(event.target.value), Q_MIN, 1))} />
        </label>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'loss-curve': () => <LossCurve />,
};
