import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { START, X_START, bumpX, unroll, type Weights } from './rnn-math';

// arch/rnn's demos. unroll (step 0): a scalar RNN h_t = tanh(w_x x_t + w_h h_{t−1} + b) unrolled over five time steps.
// Each input has ＋ above and − below it (−2…2 by 0.5); "1ステップ進む" / "全部計算" / "リセット" fill the boxes with the inside
// of tanh and h_t, and a bar chart of h_t. The same w_x, w_h, b in every box, each always in its own colour.

const C_WX = 'var(--accent)', C_WH = 'var(--success)', C_B = 'var(--error)';
const n1 = (x: number) => fmt(x, 1);
// A number after + or ×: a negative one in brackets, "+(−0.5)×0.76".
const par = (x: number, digits: number) => { const t = fmt(x, digits); return t.startsWith('−') ? `(${t})` : t; };
// Subscript digits, as in h₁, x₁ (and the lesson's h₀).
const sub = (n: number) => String(n).replace(/[0-9]/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
const box: CSSProperties = {
  border: '1px solid var(--line)', borderRadius: 6, padding: '4px 3px', fontSize: '.72rem', lineHeight: 1.35, textAlign: 'center',
  fontVariantNumeric: 'tabular-nums', minHeight: '8.4em', overflowWrap: 'break-word',
};
const PRESETS = [{ label: 'よく覚える（wₕ=0.9）', wh: 0.9 }, { label: 'すぐ忘れる（wₕ=0.2）', wh: 0.2 }];

function Bars({ hs }: { hs: (number | null)[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 120, mid = h / 2, half = h / 2 - 14, col = w / hs.length;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`h_t の棒グラフ：${hs.map((v, i) => `h${i + 1} ${v === null ? '未計算' : fmt(v, 3)}`).join('、')}`}>
      <line x1={0} x2={w} y1={mid} y2={mid} className={f.sMuted} />
      <line x1={0} x2={w} y1={mid - half} y2={mid - half} className={`${f.sLine} ${f.dash}`} />
      <line x1={0} x2={w} y1={mid + half} y2={mid + half} className={`${f.sLine} ${f.dash}`} />
      <text x={2} y={mid - half - 3} className={f.tMuted}>1</text>
      <text x={2} y={mid + half + 12} className={f.tMuted}>−1</text>
      {hs.map((v, i) => v !== null && <rect key={i} x={i * col + col * 0.28} width={col * 0.44}
        y={v >= 0 ? mid - v * half : mid} height={Math.max(1, Math.abs(v) * half)} className={f.fAccent} />)}
    </svg>
  </div>;
}

function Unroll() {
  const [wts, setWts] = useState<Weights>(START);
  const [xs, setXs] = useState<number[]>(X_START);
  const [shown, setShown] = useState(0);
  const steps = unroll(wts, xs);
  const last = shown > 0 ? steps[shown - 1] : null;
  const set = (key: keyof Weights, lo: number, hi: number) => (x: number) => setWts(old => ({ ...old, [key]: Math.min(hi, Math.max(lo, Math.round(x * 10) / 10)) }));

  return (
    <DemoCard title="1ステップずつ進めて、最初の入力がどれだけ残るかを見る">
      <p className={f.readout}>数を 1 個ずつにした RNN です（本文の Wₓₕ を wₓ、Wₕₕ を wₕ、bₕ を b と書きます）。</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
        {xs.map((x, t) => <div key={t} style={{ display: 'grid', gap: 2, justifyItems: 'center' }}>
          <button type="button" className={f.button} style={{ padding: 0, width: '100%' }} aria-label={`x${t + 1} を 0.5 増やす`} disabled={x >= 2}
            onClick={() => setXs(old => old.map((v, i) => (i === t ? bumpX(v, 1) : v)))}>＋</button>
          <span className={f.readout} style={{ textAlign: 'center', lineHeight: 1.3 }}>x{sub(t + 1)}<br /><b>{n1(x)}</b></span>
          <button type="button" className={f.button} style={{ padding: 0, width: '100%' }} aria-label={`x${t + 1} を 0.5 減らす`} disabled={x <= -2}
            onClick={() => setXs(old => old.map((v, i) => (i === t ? bumpX(v, -1) : v)))}>−</button>
        </div>)}
        {steps.map((s, t) => <div key={`h${t}`} style={{ ...box, ...(t === shown - 1 ? { borderColor: 'var(--accent)', borderWidth: 2 } : null) }}>
          {t < shown ? <>
            <div>tanh(</div>
            <div><b style={{ color: C_WX }}>{n1(wts.wx)}</b>×<wbr />{par(xs[t], 1)}</div>
            <div>+<wbr /><b style={{ color: C_WH }}>{par(wts.wh, 1)}</b>×<wbr />{par(s.prev, 2)}</div>
            <div>+<wbr /><b style={{ color: C_B }}>{par(wts.b, 1)}</b>)</div>
            <div style={{ fontSize: '.8rem' }}><b>h{sub(t + 1)}</b> =</div>
            <div style={{ fontSize: '.8rem', whiteSpace: 'nowrap' }}><b>{fmt(s.h, 3)}</b></div>
          </> : <div style={{ color: 'var(--muted)', paddingTop: '1.6em' }}>h{sub(t + 1)} = ?</div>}
        </div>)}
      </div>
      <Bars hs={steps.map((s, t) => (t < shown ? s.h : null))} />
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} disabled={shown >= 5} onClick={() => setShown(shown + 1)}>1ステップ進む</button>
        <button type="button" className={f.button} disabled={shown >= 5} onClick={() => setShown(5)}>全部計算</button>
        <button type="button" className={f.button} onClick={() => setShown(0)}>リセット</button>
      </div>
      <div className={f.readout} aria-live="polite" style={{ minHeight: '6.5em' }}>
        {last ? <>
          <div><b>h{sub(shown)}</b> = tanh(<span style={{ color: C_WX }}>wₓ</span>·x{sub(shown)} + <span style={{ color: C_WH }}>wₕ</span>·h{sub(shown - 1)} + <span style={{ color: C_B }}>b</span>)</div>
          <div>= tanh({n1(wts.wx)}×{par(xs[shown - 1], 1)} + {par(wts.wh, 1)}×{par(last.prev, 3)} + {par(wts.b, 1)}) = tanh({fmt(last.pre, 3)}) = <b>{fmt(last.h, 3)}</b></div>
        </> : <div>h₀ = 0 から始めます。「1ステップ進む」で h₁ から順に計算します。</div>}
        <div>どの時刻でも同じ <span style={{ color: C_WX, fontWeight: 700 }}>wₓ = {n1(wts.wx)}</span>、<span style={{ color: C_WH, fontWeight: 700 }}>wₕ = {n1(wts.wh)}</span>、<span style={{ color: C_B, fontWeight: 700 }}>b = {n1(wts.b)}</span> を使います。</div>
      </div>
      <DemoStepper label="wₕ" valueText={n1(wts.wh)} min={-1.5} max={1.5} step={0.1} value={wts.wh} onChange={set('wh', -1.5, 1.5)} />
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={Math.abs(wts.wh - p.wh) < 1e-9} onClick={() => setWts(old => ({ ...old, wh: p.wh }))}>{p.label}</button>)}
      </div>
      <details className={f.more}>
        <summary>wₓ と b も変える</summary>
        <DemoStepper label="wₓ" valueText={n1(wts.wx)} min={-2} max={2} step={0.1} value={wts.wx} onChange={set('wx', -2, 2)} />
        <DemoStepper label="b" valueText={n1(wts.b)} min={-1} max={1} step={0.1} value={wts.b} onChange={set('b', -1, 1)} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'unroll': () => <Unroll />,
};
