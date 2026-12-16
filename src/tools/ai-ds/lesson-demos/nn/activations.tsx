import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { LOG_MIN, chain, logPos, sig2, slope, type Act } from './activations-math';

// nn/activations's demos. derivative-chain (step 3): n layers with the same input z; each layer's slope f'(z) as a bar and
// their product on a log scale, which for a sigmoid shrinks as 0.25ⁿ at best (the vanishing gradient).

const ACTS: { key: Act; label: string; formula: string }[] = [
  { key: 'sigmoid', label: 'シグモイド', formula: 'σ′(z) = σ(z)(1 − σ(z))' },
  { key: 'tanh', label: 'tanh', formula: 'tanh′(z) = 1 − tanh²(z)' },
  { key: 'relu', label: 'ReLU', formula: 'ReLU′(z) = 1（z > 0）、0（z < 0）' },
];
const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷'];

function DerivativeChain() {
  const [n, setN] = useState(4);
  const [act, setAct] = useState<Act>('sigmoid');
  const [z, setZ] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width);
  const d = slope(act, z);
  const prod = chain(act, z, n);
  const info = ACTS.find(a => a.key === act)!;

  // The slopes, one bar a layer, on a scale of 0 to 1.
  const h = 150, g = { l: 34, r: 8, t: 10, b: 24 };
  const slot = (w - g.l - g.r) / n, bw = Math.min(30, slot * 0.6);
  const Y = (v: number) => g.t + (1 - v) * (h - g.t - g.b);
  // The product on a log scale from 10⁻⁷ to 1.
  const lh = 64, lx0 = 14, lx1 = w - 14;
  const LX = (p: number) => lx0 + p * (lx1 - lx0);
  const lp = prod !== null && prod > 0 ? logPos(prod) : null;

  let status: string, tone: 'ok' | 'warn' | undefined;
  if (prod === null) { status = '原点では微分が定義されない（実装の規約で 0 か 1 を使う）'; tone = undefined; }
  else if (prod === 0) { status = '0（勾配が流れない）'; tone = 'warn'; }
  else if (prod >= 0.5) { status = `微分の積 = ${sig2(prod)}：勾配はほとんど縮みません。`; tone = 'ok'; }
  else { status = `微分の積 = ${sig2(prod)}${lp?.pinned ? '（10⁻⁷ より小さいので、目盛りの左端に張り付けています）' : ''}`; tone = prod < 0.01 ? 'warn' : undefined; }

  return (
    <DemoCard title="層の数と活性化関数を変えて、微分の積を見る">
      <div className={f.row}>
        {ACTS.map(a => <button key={a.key} type="button" className={f.button} aria-pressed={act === a.key} onClick={() => setAct(a.key)}>{a.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{info.formula}</span>
        <span className={f.line}><b>各層の微分 f′({fmt(z, 1)})</b> = {d === null ? '定義されない' : sig2(d)}　<b>{n} 層の積</b> = {prod === null ? '—' : d !== null && d > 0 ? `${sig2(d)}${n > 1 ? `^${n}` : ''} = ${sig2(prod)}` : '0'}</span>
      </p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${n} 層それぞれの微分 f′(z) の棒`}>
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {Array.from({ length: n }, (_, i) => {
            const cx = g.l + slot * (i + 0.5);
            return <g key={i}>
              {d !== null && d > 0 && <rect x={cx - bw / 2} y={Y(d)} width={bw} height={Y(0) - Y(d)} className={f.fAccent} />}
              {d === null && <text x={cx} y={Y(0) - 6} textAnchor="middle" className={f.tMuted}>?</text>}
              {d === 0 && <text x={cx} y={Y(0) - 6} textAnchor="middle" className={f.tMuted}>0</text>}
              <text x={cx} y={h - 6} textAnchor="middle" className={f.tMuted}>{n <= 6 ? `層${i + 1}` : i + 1}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className={f.svgWrap}>
        <svg width={w} height={lh} viewBox={`0 0 ${w} ${lh}`} role="img" aria-label={`微分の積の対数目盛：${prod === null ? '定義されない' : sig2(prod)}`}>
          <rect x={lx0} y={10} width={lx1 - lx0} height={16} className={f.sLine} />
          {lp && !lp.pinned && <rect x={lx0} y={10} width={Math.max(2, LX(lp.pos) - lx0)} height={16} className={f.fAccent} />}
          {lp?.pinned && <line x1={lx0 + 1} x2={lx0 + 1} y1={6} y2={30} className={f.sAccent} strokeWidth={3} />}
          {Array.from({ length: -LOG_MIN + 1 }, (_, k) => {
            const e = LOG_MIN + k, x = LX(k / -LOG_MIN);
            return <g key={e}>
              <line x1={x} x2={x} y1={26} y2={31} className={f.sMuted} />
              {(w >= 340 || k % 2 === 0 || e === 0) && <text x={x} y={46} textAnchor="middle" className={f.tMuted}>{e === 0 ? '1' : `10${'⁻' + SUP[-e]}`}</text>}
            </g>;
          })}
          <text x={lx1} y={lh - 3} textAnchor="end" className={f.tMuted}>微分の積（対数目盛）</text>
        </svg>
      </div>
      <DemoStepper label="層の数 n" valueText={`${n}`} min={1} max={10} step={1} value={n} onChange={setN} />
      <DemoStepper label="各層への入力 z" valueText={fmt(z, 1)} min={-4} max={4} step={0.1} value={z} onChange={x => setZ(Math.round(x * 10) / 10)} />
      <p className={f.readout}>
        <span className={f.line}>重みは考えず、活性化関数の微分だけを掛けています。</span>
        <span className={f.line}>ここでは全層の z をそろえていますが、実際には層ごとに z が違うので、積はここで見る最大値よりさらに小さくなりえます。</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'derivative-chain': () => <DerivativeChain />,
};
