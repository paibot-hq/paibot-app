import { useEffect, useState } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { UNITS_MAX, UNITS_MIN, clampUnits, countParams } from './perceptron-math';

// nn/perceptron's demos. param-counter (step 4): the units of each layer of a multilayer perceptron, and for each pair of
// neighbouring layers its weights n×m, biases m and subtotal (n+1)×m, the total, and each pair's share as a bar.

const COMMON = [2, 10, 64, 128, 256, 784];
const PRESETS = [
  { label: '30→50→20→2', input: 30, hidden: [50, 20], output: 2 },
  { label: '100→10', input: 100, hidden: [], output: 10 },
  { label: '784→128→64→10', input: 784, hidden: [128, 64], output: 10 },
];
const comma = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// A number box that may be empty while typing; the value is kept within 1-1024 once typed (and on leaving the box). A number
// typed outside that range is put back to the end it passed, so that the box shows what the table counts, and onClamp says so.
function UnitsField({ label, value, onChange, onFocus, onClamp }: {
  label: string; value: number; onChange: (x: number) => void; onFocus: () => void; onClamp: (typed: number | null) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return <input type="number" inputMode="numeric" min={UNITS_MIN} max={UNITS_MAX} step={1} value={draft} aria-label={`${label}のユニット数（1〜1024）`}
    style={{ width: '5.2em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', border: '1px solid var(--line)',
      borderRadius: 8, background: 'var(--bg)', color: 'var(--text)' }}
    onFocus={onFocus}
    onChange={e => {
      const text = e.target.value, x = Number(text);
      if (text === '' || !Number.isFinite(x)) { setDraft(text); return; }
      const c = clampUnits(x);
      setDraft(c === x ? text : String(c));
      onClamp(c === x ? null : x);
      onChange(c);
    }}
    onBlur={() => setDraft(String(value))} />;
}

function ParamCounter() {
  const [input, setInput] = useState(784);
  const [hidden, setHidden] = useState([128, 64, 32]);
  const [count, setCount] = useState(2); // hidden layers shown: 0-3
  const [output, setOutput] = useState(10);
  const [bias, setBias] = useState(true);
  const [sel, setSel] = useState(0); // the layer the common values go to: 0 is the input, count + 1 the output
  const [clamped, setClamped] = useState<{ layer: number; typed: number } | null>(null);

  const names = ['入力', ...hidden.slice(0, count).map((_, i) => `隠れ${i + 1}`), '出力'];
  const sizes = [input, ...hidden.slice(0, count), output];
  const { pairs, total } = countParams(sizes, bias);
  const at = Math.min(sel, count + 1);
  const setSize = (i: number, x: number) => {
    const v = clampUnits(x);
    if (i === 0) setInput(v);
    else if (i === count + 1) setOutput(v);
    else setHidden(list => list.map((y, j) => j === i - 1 ? v : y));
  };
  const load = (p: typeof PRESETS[number]) => {
    setInput(p.input); setOutput(p.output); setCount(p.hidden.length);
    setHidden(list => list.map((y, j) => p.hidden[j] ?? y));
    setSel(0); setClamped(null);
  };
  const cell = { padding: '.2rem .35rem', textAlign: 'right' as const, verticalAlign: 'top' as const };
  const small = { display: 'block', fontSize: '.78rem', color: 'var(--muted)', fontWeight: 400 };

  return (
    <DemoCard title="層のユニット数を変えて、パラメータの数を数える">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>合計 {comma(total)} 個</span>
        <span className={f.line}>{sizes.join(' → ')}（{bias ? '重みとバイアス' : '重みだけ（バイアスなし）'}）</span>
      </p>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.9rem' }}>隠れ層の数</span>
        {[0, 1, 2, 3].map(k => <button key={k} type="button" className={f.button} aria-pressed={count === k}
          onClick={() => { setCount(k); setSel(s => Math.min(s, k + 1)); setClamped(null); }}>{k}</button>)}
      </div>
      <div style={{ display: 'grid', gap: '.35rem', margin: '.4rem 0' }}>
        {sizes.map((x, i) => <div key={names[i]} className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
          <button type="button" className={f.button} aria-pressed={at === i} aria-label={`${names[i]}（よく使う値の入れ先にする）`}
            style={{ width: '4.8em', flex: '0 0 auto', padding: '0 .3rem', fontSize: '.9rem' }} onClick={() => setSel(i)}>{names[i]}</button>
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${names[i]}のユニット数を 1 減らす`} disabled={x <= UNITS_MIN}
            onClick={() => { setSel(i); setSize(i, x - 1); setClamped(null); }}>−</button>
          <UnitsField label={names[i]} value={x} onChange={v => setSize(i, v)} onFocus={() => setSel(i)}
            onClamp={typed => setClamped(typed === null ? (clamped?.layer === i ? null : clamped) : { layer: i, typed })} />
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${names[i]}のユニット数を 1 増やす`} disabled={x >= UNITS_MAX}
            onClick={() => { setSel(i); setSize(i, x + 1); setClamped(null); }}>＋</button>
        </div>)}
      </div>
      {clamped && clamped.layer <= count + 1 && <p className={f.readout} aria-live="polite">
        ユニット数は 1〜1024 の整数です（{names[clamped.layer]}は {clamped.typed} ではなく {clampUnits(clamped.typed)} として数えています）。
      </p>}
      <p className={f.readout}>よく使う値を入れる層：<b>{names[at]}</b>（層の名前を押して選ぶ）</p>
      <div className={`${f.row} ${f.strip}`}>
        {COMMON.map(v => <button key={v} type="button" className={f.button} aria-pressed={sizes[at] === v} onClick={() => { setSize(at, v); setClamped(null); }}>{v}</button>)}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={!bias} onChange={e => setBias(!e.target.checked)} style={{ width: 20, height: 20 }} />
        バイアスなし（小計が n×m になる）
      </label>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums' }}>
        <thead><tr style={{ borderBottom: '1px solid var(--line)' }}>
          <th style={{ ...cell, textAlign: 'left' }}>層の組</th><th style={cell}>重み n×m</th><th style={cell}>バイアス m</th>
          <th style={cell}>小計 {bias ? '(n+1)×m' : 'n×m'}</th>
        </tr></thead>
        <tbody>
          <tr><td style={{ ...cell, textAlign: 'left' }}>入力 {input}</td><td colSpan={3} style={{ ...cell, color: 'var(--muted)' }}>パラメータなし</td></tr>
          {pairs.map((p, i) => <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
            <td style={{ ...cell, textAlign: 'left' }}>{names[i]}→{names[i + 1]}</td>
            <td style={cell}><span style={small}>{p.from}×{p.to}</span>{comma(p.weights)}</td>
            <td style={cell}>{bias ? comma(p.biases) : '—'}</td>
            <td style={{ ...cell, fontWeight: 700 }}><span style={small}>{bias ? `${p.from + 1}×${p.to}` : `${p.from}×${p.to}`}</span>{comma(p.subtotal)}</td>
          </tr>)}
          <tr style={{ borderTop: '2px solid var(--line)' }}><td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>合計</td><td colSpan={3} style={{ ...cell, fontWeight: 700 }}>{comma(total)}</td></tr>
        </tbody>
      </table>
      <div style={{ display: 'grid', gap: '.3rem', margin: '.6rem 0' }} role="img"
        aria-label={`層の組ごとの割合：${pairs.map((p, i) => `${names[i]}→${names[i + 1]} ${(p.subtotal / total * 100).toFixed(1)}%`).join('、')}`}>
        {pairs.map((p, i) => {
          const pct = total ? p.subtotal / total * 100 : 0;
          return <div key={i} style={{ display: 'grid', gridTemplateColumns: '6.6em 1fr 3.6em', alignItems: 'center', gap: '.4rem', fontSize: '.85rem' }}>
            <span>{names[i]}→{names[i + 1]}</span>
            <span style={{ height: 14, background: 'var(--line)', borderRadius: 3, overflow: 'hidden' }}>
              <span style={{ display: 'block', height: '100%', width: `${Math.max(pct, pct > 0 ? 0.6 : 0)}%`, background: 'var(--accent)' }} />
            </span>
            <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{pct.toFixed(1)}%</span>
          </div>;
        })}
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label} type="button" className={f.button} onClick={() => load(p)}>{p.label}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'param-counter': () => <ParamCounter />,
};
