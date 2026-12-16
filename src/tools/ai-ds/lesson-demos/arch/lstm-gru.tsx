import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { angle, angleBetween, clipByNorm, clipByValue, norm, type V2 } from './lstm-gru-math';

// arch/lstm-gru's demos. clip (step 5): a 2-D gradient g (two sliders, −15…15) on the plane, the circle of radius θ, the
// original arrow (grey) and the clipped one (coloured). By the norm, g longer than θ is scaled by θ/‖g‖ (the direction
// kept); element by element, each component is cut to [−θ, θ] (the square), which can turn the arrow.

const LIM = 15;

function Arrow({ from, to, className, fillClass, width }: { from: [number, number]; to: [number, number]; className: string; fillClass: string; width: number }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy);
  if (L < 1) return null;
  const ux = dx / L, uy = dy / L, hl = Math.min(13, L * 0.45), hw = hl * 0.5, bx = to[0] - ux * hl, by = to[1] - uy * hl;
  return <g>
    <line x1={from[0]} y1={from[1]} x2={bx} y2={by} className={className} strokeWidth={width} strokeLinecap="round" />
    <polygon points={`${to[0]},${to[1]} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={fillClass} />
  </g>;
}

function Clip() {
  const [g1, setG1] = useState(9);
  const [g2, setG2] = useState(12);
  const [theta, setTheta] = useState(5);
  const [mode, setMode] = useState<'norm' | 'value'>('norm');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(200, Math.min(width, 400)), sc = (size / 2 - 6) / LIM, c = size / 2;
  const P = (v: V2): [number, number] => [c + v[0] * sc, c - v[1] * sc];
  const g: V2 = [g1, g2], n = norm(g);
  const byNorm = clipByNorm(g, theta), byValue = clipByValue(g, theta);
  const out = mode === 'norm' ? byNorm.g : byValue.g;
  const clipped = mode === 'norm' ? byNorm.clipped : byValue.clipped;
  const a0 = angle(g), a1 = angle(out), turn = angleBetween(g, out);
  const int = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? fmt(Math.round(v), 0) : fmt(v));

  return (
    <DemoCard title="矢印を円の外に出して、クリッピング後の向きを見る">
      <div className={f.row} role="group" aria-label="クリッピングのやり方">
        <button type="button" className={f.button} aria-pressed={mode === 'norm'} onClick={() => setMode('norm')}>ノルムで縮める</button>
        <button type="button" className={f.button} aria-pressed={mode === 'value'} onClick={() => setMode('value')}>要素ごとに切る</button>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>g</b> = ({int(g1)}, {int(g2)})　<b>‖g‖</b> = {fmt(n)}　<b>θ</b> = {theta}</div>
        {mode === 'norm'
          ? <div>{clipped ? <>倍率 θ/‖g‖ = {theta}/{fmt(n)} = <b>{fmt(byNorm.scale)}</b>　→ クリッピング後 <b>({int(out[0])}, {int(out[1])})</b></>
            : <>‖g‖ ≤ θ なので<b>そのまま</b>：({int(out[0])}, {int(out[1])})</>}</div>
          : <div>{clipped ? <>各成分を [−{theta}, {theta}] に切る → <b>({int(out[0])}, {int(out[1])})</b></> : <>どの成分も [−{theta}, {theta}] の中なので<b>そのまま</b></>}</div>}
        <div>向き：元 {a0 === null ? '—' : `${fmt(a0, 1)}°`}　クリッピング後 {a1 === null ? '—' : `${fmt(a1, 1)}°`}
          {mode === 'value' && clipped && turn > 0.05 && <span style={{ color: 'var(--error)' }}>（向きが {fmt(turn, 1)}° 変わりました）</span>}
          {mode === 'norm' && clipped && '（同じ向き）'}</div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`勾配 (${g1}, ${g2}) とクリッピング後 (${fmt(out[0])}, ${fmt(out[1])})、半径 ${theta} の円`}>
          {[-10, -5, 5, 10].map(v => <g key={v}>
            <line x1={P([v, 0])[0]} y1={0} x2={P([v, 0])[0]} y2={size} className={f.sLine} />
            <line x1={0} y1={P([0, v])[1]} x2={size} y2={P([0, v])[1]} className={f.sLine} />
            <text x={P([v, 0])[0] + 2} y={c + 13} className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={0} y1={c} x2={size} y2={c} className={f.sMuted} strokeWidth={0.8} />
          <line x1={c} y1={0} x2={c} y2={size} className={f.sMuted} strokeWidth={0.8} />
          <circle cx={c} cy={c} r={theta * sc} className={`${f.sAccent} ${f.fSoft}`} strokeWidth={1.5} />
          {mode === 'value' && <rect x={c - theta * sc} y={c - theta * sc} width={2 * theta * sc} height={2 * theta * sc} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} />}
          <Arrow from={[c, c]} to={P(g)} className={f.sMuted} fillClass={f.fMuted} width={clipped ? 3 : 6} />
          <Arrow from={[c, c]} to={P(out)} className={mode === 'norm' ? f.sAccent : f.sOk} fillClass={mode === 'norm' ? f.fAccent : f.fOk} width={3} />
          <text x={6} y={16} className={f.tMuted}>灰色：元の g</text>
          <text x={6} y={32} className={mode === 'norm' ? f.tAccent : f.tOk}>{mode === 'norm' ? '青：ノルムで縮めた g' : '緑：要素ごとに切った g'}</text>
        </svg>
      </div>
      <p className={f.status} data-tone={clipped ? undefined : 'ok'}>{clipped ? (mode === 'norm' ? '円の外なので、向きはそのままで長さを θ に縮めました。' : '要素ごとに切ったので、四角の中に収まりましたが向きが変わることがあります。') : 'しきい値以下なので、そのまま使います（2本の矢印が重なります）。'}</p>
      <DemoStepper label="g₁" valueText={int(g1)} min={-LIM} max={LIM} step={1} value={g1} onChange={x => setG1(Math.round(x))} />
      <DemoStepper label="g₂" valueText={int(g2)} min={-LIM} max={LIM} step={1} value={g2} onChange={x => setG2(Math.round(x))} />
      <details className={f.more}>
        <summary>しきい値 θ を変える</summary>
        <DemoStepper label="θ" valueText={String(theta)} min={1} max={10} step={1} value={theta} onChange={x => setTheta(Math.min(10, Math.max(1, Math.round(x))))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clip': () => <Clip />,
};
