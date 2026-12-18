import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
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
const PRESETS: { label: Record<Lang, string>; wh: number }[] = [
  { label: { ja: 'よく覚える（wₕ=0.9）', en: 'Remembers well (wₕ=0.9)', zh: '记得牢（wₕ=0.9）' }, wh: 0.9 },
  { label: { ja: 'すぐ忘れる（wₕ=0.2）', en: 'Forgets quickly (wₕ=0.2)', zh: '忘得快（wₕ=0.2）' }, wh: 0.2 },
];
const T = {
  ja: {
    plus: '＋', bars: (items: string[]) => `h_t の棒グラフ：${items.join('、')}`, notYet: '未計算',
    title: '1ステップずつ進めて、最初の入力がどれだけ残るかを見る',
    intro: '数を 1 個ずつにした RNN です（本文の Wₓₕ を wₓ、Wₕₕ を wₕ、bₕ を b と書きます）。',
    more: (x: string) => `${x} を 0.5 増やす`, less: (x: string) => `${x} を 0.5 減らす`,
    step: '1ステップ進む', all: '全部計算', reset: 'リセット', start: 'h₀ = 0 から始めます。「1ステップ進む」で h₁ から順に計算します。',
    same: 'どの時刻でも同じ ', sep: '、', lastSep: '、', end: ' を使います。', alsoChange: 'wₓ と b も変える',
  },
  en: {
    plus: '+', bars: (items: string[]) => `Bar chart of h_t: ${items.join(', ')}`, notYet: 'not computed',
    title: 'Step forward one at a time and see how much of the first input remains',
    intro: 'This is an RNN with a single number in each place (the text\'s Wₓₕ is written wₓ, Wₕₕ is wₕ, and bₕ is b).',
    more: (x: string) => `Increase ${x} by 0.5`, less: (x: string) => `Decrease ${x} by 0.5`,
    step: 'Step forward', all: 'Compute all', reset: 'Reset', start: 'Start from h₀ = 0. Press "Step forward" to compute from h₁ in order.',
    same: 'Every time step uses the same ', sep: ', ', lastSep: ', and ', end: '.', alsoChange: 'Also change wₓ and b',
  },
  zh: {
    plus: '+', bars: (items: string[]) => `h_t 的柱状图：${items.join('、')}`, notYet: '未计算',
    title: '逐步推进，看看第 1 个输入能保留多少',
    intro: '这是每处只有 1 个数的 RNN（正文中的 Wₓₕ 写作 wₓ，Wₕₕ 写作 wₕ，bₕ 写作 b）。',
    more: (x: string) => `将 ${x} 增加 0.5`, less: (x: string) => `将 ${x} 减少 0.5`,
    step: '前进 1 步', all: '全部计算', reset: '重置', start: '从 h₀ = 0 开始。按“前进 1 步”，从 h₁ 起依次计算。',
    same: '每个时刻都使用同样的 ', sep: '、', lastSep: '、', end: '。', alsoChange: '也改变 wₓ 和 b',
  },
} satisfies Record<Lang, {
  plus: string; bars: (items: string[]) => string; notYet: string; title: string; intro: string; more: (x: string) => string; less: (x: string) => string;
  step: string; all: string; reset: string; start: string; same: string; sep: string; lastSep: string; end: string; alsoChange: string;
}>;

function Bars({ hs }: { hs: (number | null)[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const t = T[useLang()];
  const w = width, h = 120, mid = h / 2, half = h / 2 - 14, col = w / hs.length;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.bars(hs.map((v, i) => `h${i + 1} ${v === null ? t.notYet : fmt(v, 3)}`))}>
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
  const lang = useLang(), tx = T[lang];
  const steps = unroll(wts, xs);
  const last = shown > 0 ? steps[shown - 1] : null;
  const set = (key: keyof Weights, lo: number, hi: number) => (x: number) => setWts(old => ({ ...old, [key]: Math.min(hi, Math.max(lo, Math.round(x * 10) / 10)) }));

  return (
    <DemoCard title={tx.title}>
      <p className={f.readout}>{tx.intro}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
        {xs.map((x, t) => <div key={t} style={{ display: 'grid', gap: 2, justifyItems: 'center' }}>
          <button type="button" className={f.button} style={{ padding: 0, width: '100%' }} aria-label={tx.more(`x${t + 1}`)} disabled={x >= 2}
            onClick={() => setXs(old => old.map((v, i) => (i === t ? bumpX(v, 1) : v)))}>{tx.plus}</button>
          <span className={f.readout} style={{ textAlign: 'center', lineHeight: 1.3 }}>x{sub(t + 1)}<br /><b>{n1(x)}</b></span>
          <button type="button" className={f.button} style={{ padding: 0, width: '100%' }} aria-label={tx.less(`x${t + 1}`)} disabled={x <= -2}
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
        <button type="button" className={f.button} disabled={shown >= 5} onClick={() => setShown(shown + 1)}>{tx.step}</button>
        <button type="button" className={f.button} disabled={shown >= 5} onClick={() => setShown(5)}>{tx.all}</button>
        <button type="button" className={f.button} onClick={() => setShown(0)}>{tx.reset}</button>
      </div>
      <div className={f.readout} aria-live="polite" style={{ minHeight: '6.5em' }}>
        {last ? <>
          <div><b>h{sub(shown)}</b> = tanh(<span style={{ color: C_WX }}>wₓ</span>·x{sub(shown)} + <span style={{ color: C_WH }}>wₕ</span>·h{sub(shown - 1)} + <span style={{ color: C_B }}>b</span>)</div>
          <div>= tanh({n1(wts.wx)}×{par(xs[shown - 1], 1)} + {par(wts.wh, 1)}×{par(last.prev, 3)} + {par(wts.b, 1)}) = tanh({fmt(last.pre, 3)}) = <b>{fmt(last.h, 3)}</b></div>
        </> : <div>{tx.start}</div>}
        <div>{tx.same}<span style={{ color: C_WX, fontWeight: 700 }}>wₓ = {n1(wts.wx)}</span>{tx.sep}<span style={{ color: C_WH, fontWeight: 700 }}>wₕ = {n1(wts.wh)}</span>{tx.lastSep}<span style={{ color: C_B, fontWeight: 700 }}>b = {n1(wts.b)}</span>{tx.end}</div>
      </div>
      <DemoStepper label="wₕ" valueText={n1(wts.wh)} min={-1.5} max={1.5} step={0.1} value={wts.wh} onChange={set('wh', -1.5, 1.5)} />
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.wh} type="button" className={f.button} aria-pressed={Math.abs(wts.wh - p.wh) < 1e-9} onClick={() => setWts(old => ({ ...old, wh: p.wh }))}>{p.label[lang]}</button>)}
      </div>
      <details className={f.more}>
        <summary>{tx.alsoChange}</summary>
        <DemoStepper label="wₓ" valueText={n1(wts.wx)} min={-2} max={2} step={0.1} value={wts.wx} onChange={set('wx', -2, 2)} />
        <DemoStepper label="b" valueText={n1(wts.b)} min={-1} max={1} step={0.1} value={wts.b} onChange={set('b', -1, 1)} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'unroll': () => <Unroll />,
};
