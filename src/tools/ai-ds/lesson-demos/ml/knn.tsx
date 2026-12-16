import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { B_MAX, B_MIN, L_MAX, L_MIN, THETA_MAX, candidateProbability, lsh } from './knn-math';

// ml/knn's demo. lsh-curve (step 4): random-hyperplane LSH with b bits a table and L tables; the probability that two vectors
// at angle θ become candidates, 1 − (1 − p^b)^L with p = 1 − θ/180°, as a curve over θ with the current θ marked.

const PRESETS = [[1, 1], [4, 3], [8, 10]] as const;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function LshCurve() {
  const [theta, setTheta] = useState(30);
  const [b, setB] = useState(4);
  const [L, setL] = useState(3);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = Math.round(clamp(w * 0.62, 210, 300));
  const g = { l: 40, r: 14, t: 14, b: 42 };
  const X = (v: number) => g.l + v / THETA_MAX * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - v * (h - g.t - g.b);
  let curve = '';
  for (let i = 0; i <= 180; i++) curve += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(candidateProbability(i, b, L)).toFixed(1)}`;
  const now = lsh(theta, b, L), far = lsh(90, b, L);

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
    setTheta(clamp(Math.round((x - g.l) / (w - g.l - g.r) * THETA_MAX / 5) * 5, 0, THETA_MAX));
  };
  const stop = () => { drag.current = null; };

  return (
    <DemoCard title="角度・ビット数・表の数を変えて、候補になる確率を比べる">
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>ハッシュの1ビットが一致する確率</b> p = 1 − {theta}°/180° = {fmt(now.p, 3)}</span>
        <span className={f.line}><b>1つの表で同じ箱（バケット）に入る確率</b> p<sup>b</sup> = {fmt(now.key, 3)}（b = {b} ビットが全部一致）</span>
        <span className={f.big}>候補になる確率 = 1 − (1 − p<sup>b</sup>)<sup>L</sup> = {fmt(now.candidate, 3)}</span>
        <span className={f.line}>（L = {L} 個の表のどれかで同じ箱に入れば候補になります）</span>
        <span className={f.line}>比べると：同じ b = {b}、L = {L} で θ = 90° なら {fmt(far.candidate, 3)}</span>
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="なす角 θ と候補になる確率の曲線">
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, 45, 90, 135, 180].map(v => <text key={v} x={X(v)} y={h - g.b + 17} textAnchor="middle" className={f.tMuted}>{v}°</text>)}
          <text x={(g.l + w - g.r) / 2} y={h - 6} textAnchor="middle" className={f.tText}>なす角 θ</text>
          <text x={w - g.r} y={g.t + 12} textAnchor="end" className={f.tText}>候補になる確率</text>
          <line x1={X(90)} x2={X(90)} y1={Y(0)} y2={Y(1)} className={`${f.sMuted} ${f.dash}`} />
          <path d={curve} className={f.sAccent} strokeWidth={2.5} />
          <circle cx={X(90)} cy={Y(far.candidate)} r={4} className={f.fMuted} />
          <line x1={X(theta)} x2={X(theta)} y1={Y(0)} y2={Y(now.candidate)} className={f.sText} strokeWidth={1.5} />
          <circle cx={X(theta)} cy={Y(now.candidate)} r={7} className={f.fAccent} />
        </svg>
      </div>
      <p className={f.readout}>b を上げると曲線が急になって遠い点が候補から外れやすくなり、L を上げると近い点を取りこぼしにくくなります。</p>
      <DemoStepper label="なす角 θ" valueText={`${theta}°`} min={0} max={THETA_MAX} step={5} value={theta} onChange={x => setTheta(clamp(x, 0, THETA_MAX))} />
      <div className={f.row}>
        {PRESETS.map(([bits, tables]) => <button key={`${bits}-${tables}`} type="button" className={f.button} aria-pressed={b === bits && L === tables}
          onClick={() => { setB(bits); setL(tables); }}>b = {bits}, L = {tables}</button>)}
      </div>
      <details className={f.more}>
        <summary>ビット数 b と表の数 L を細かく変える</summary>
        <DemoStepper label="ビット数 b" valueText={`${b}`} min={B_MIN} max={B_MAX} step={1} value={b} onChange={x => setB(clamp(Math.round(x), B_MIN, B_MAX))} />
        <DemoStepper label="表の数 L" valueText={`${L}`} min={L_MIN} max={L_MAX} step={1} value={L} onChange={x => setL(clamp(Math.round(x), L_MIN, L_MAX))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'lsh-curve': () => <LshCurve />,
};
