import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { ENTROPY_PRESETS, cellText, cellsAddUp, chainAddsUp, compareText, entropies, table, type Joint, type Preset } from './entropy-math';

// info/entropy's demos. joint-table (step 4): the 2×2 joint distribution of X (rows) and Y (columns), made from P(X=1),
// P(Y=1 | X=0) and P(Y=1 | X=1) (sliders folded away, presets out), with H(Y | X = x) beside each row, and a band
// H(X) + H(Y|X) = H(X, Y) over a grey H(Y). A preset keeps its exact values (3/8, 1/5, 2/3) until a slider moves that one
// axis to its 0.01 step. The table, the sliders and the presets are also info/mutual-information's (./mutual-information.tsx).

const T_JA = {
  sliders: '確率をスライダーで変える',
  table: '同時確率 p(x, y) の表',
  fraction: (x: string) => `（${x}）`,
  undefinedRow: '—（p(x) = 0 なので定義しない）',
  bits: (v: string) => `${v} ビット`,
  cellsNote: '四捨五入のため、4マスの合計が 1 にならないことがあります。',
  title: '表の確率を変えて、H(X) + H(Y|X) = H(X, Y) を帯で確かめる',
  aria: (hx: string, hyx: string, hxy: string, hy: string) => `H(X) ${hx} と H(Y|X) ${hyx} を積んだ帯（全体 H(X, Y) ${hxy}）と、H(Y) ${hy} の帯`,
  hyCompare: 'H(Y)（比べる用）',
  sep: '　', unit: '（単位はビット）',
  chainNote: '（数字は四捨五入なので、足すと 0.001 ずれることがあります）',
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    sliders: 'Change the probabilities with sliders',
    table: 'Table of the joint probabilities p(x, y)',
    fraction: (x: string) => `(${x})`,
    undefinedRow: '— (not defined, since p(x) = 0)',
    bits: (v: string) => `${v} bits`,
    cellsNote: 'Because of rounding, the 4 cells may not add up to exactly 1.',
    title: 'Change the probabilities in the table and check H(X) + H(Y|X) = H(X, Y) with the bars',
    aria: (hx: string, hyx: string, hxy: string, hy: string) => `A bar of H(X) ${hx} and H(Y|X) ${hyx} stacked (total H(X, Y) ${hxy}), and a bar of H(Y) ${hy}`,
    hyCompare: 'H(Y) (for comparison)',
    sep: '\u2003', unit: ' (in bits)',
    chainNote: ' (the numbers are rounded, so the sum may be off by 0.001)',
  },
  zh: {
    sliders: '用滑块改变概率',
    table: '联合概率 p(x, y) 的表',
    fraction: (x: string) => `（${x}）`,
    undefinedRow: '—（p(x) = 0，因此不定义）',
    bits: (v: string) => `${v} 比特`,
    cellsNote: '由于四舍五入，4 个格子的合计可能不等于 1。',
    title: '改变表中的概率，用条带确认 H(X) + H(Y|X) = H(X, Y)',
    aria: (hx: string, hyx: string, hxy: string, hy: string) => `由 H(X) ${hx} 与 H(Y|X) ${hyx} 叠成的条带（整体 H(X, Y) ${hxy}），以及 H(Y) ${hy} 的条带`,
    hyCompare: 'H(Y)（用于比较）',
    sep: '　', unit: '（单位：比特）',
    chainNote: '（数字经过四舍五入，相加可能相差 0.001）',
  },
};

const AXES = [
  { key: 'a', label: 'P(X=1)' },
  { key: 'b0', label: 'P(Y=1 | X=0)' },
  { key: 'b1', label: 'P(Y=1 | X=1)' },
] as const;

// The joint distribution and the preset it is still exactly at (null once a slider has moved).
export function useJoint(presets: Preset[], first: number) {
  const [j, setJ] = useState<Joint>(presets[first].j);
  const [preset, setPreset] = useState<number | null>(first);
  return {
    j, preset,
    load: (index: number) => { setJ(presets[index].j); setPreset(index); },
    setAxis: (key: keyof Joint, x: number) => { setJ(old => ({ ...old, [key]: Math.min(1, Math.max(0, Math.round(x * 100) / 100)) })); setPreset(null); },
  };
}
export type JointState = ReturnType<typeof useJoint>;

export function JointPresets({ presets, state }: { presets: Preset[]; state: JointState }) {
  const lang = useLang();
  return <div className={f.row}>
    {presets.map((p, i) => <button key={p.label.ja} type="button" className={f.button} aria-pressed={state.preset === i} onClick={() => state.load(i)}>{p.label[lang]}</button>)}
  </div>;
}

export function JointSliders({ state }: { state: JointState }) {
  const tx = T[useLang()];
  return <details className={f.more}>
    <summary>{tx.sliders}</summary>
    {AXES.map(({ key, label }) => {
      const shown = Math.round(state.j[key] * 100) / 100;
      return <DemoStepper key={key} label={label} valueText={shown.toFixed(2)} min={0} max={1} step={0.01} value={shown} onChange={x => state.setAxis(key, x)} />;
    })}
  </details>;
}

const th: CSSProperties = { padding: '4px 6px', fontWeight: 600, color: 'var(--muted)', fontSize: '.82rem', textAlign: 'center' };
const td: CSSProperties = { padding: '4px 6px', border: '1px solid var(--line)', textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: 'var(--text)' };

// The table p(x, y); `rowEntropy` adds H(Y | X = x) on the right; `fractions` (while a preset is exact) under each value.
export function JointTable({ j, fractions, rowEntropy }: { j: Joint; fractions?: [[string, string], [string, string]]; rowEntropy?: boolean }) {
  const tx = T[useLang()];
  const t = table(j), e = entropies(j);
  return <><table style={{ borderCollapse: 'collapse', fontSize: '.92rem' }} aria-label={tx.table}>
    <thead><tr>
      <th style={th} />
      <th style={th} scope="col">Y = 0</th>
      <th style={th} scope="col">Y = 1</th>
      {rowEntropy && <th style={th} scope="col">H(Y | X = x)</th>}
    </tr></thead>
    <tbody>{[0, 1].map(x => <tr key={x}>
      <th style={th} scope="row">X = {x}</th>
      {[0, 1].map(y => <td key={y} style={td}>
        <b>{cellText(t[x][y])}</b>
        {fractions && <span style={{ display: 'block', fontSize: '.78rem', color: 'var(--muted)' }}>{tx.fraction(fractions[x][y])}</span>}
      </td>)}
      {rowEntropy && <td style={{ ...td, fontSize: e.rowH[x] === null ? '.75rem' : undefined, maxWidth: '8.5em' }}>
        {e.rowH[x] === null ? tx.undefinedRow : tx.bits(fmt(e.rowH[x]!, 3))}
      </td>}
    </tr>)}</tbody>
  </table>
  {!cellsAddUp(j) && <p style={{ margin: '2px 0 0', fontSize: '.8rem', color: 'var(--muted)' }}>{tx.cellsNote}</p>}
  </>;
}

export const bitsMax = 2;
export const purple = 'color-mix(in srgb, var(--accent) 55%, var(--error))';
export const swatch = (background: string): CSSProperties => ({ display: 'inline-block', width: 12, height: 12, borderRadius: 2, verticalAlign: -1, margin: '0 4px 0 0', background });

// A 0-2 bit scale under a band: ticks at 0, 0.5, …, 2.
export function BitScale({ X, y, w }: { X: (v: number) => number; y: number; w: number }) {
  return <>{[0, 0.5, 1, 1.5, 2].map(v => <g key={v}>
    <line x1={X(v)} x2={X(v)} y1={y - 4} y2={y} className={f.sMuted} />
    <text x={Math.min(Math.max(X(v), 8), w - 8)} y={y + 13} textAnchor="middle" className={f.tMuted}>{v}</text>
  </g>)}</>;
}

// Segments laid end to end on a band, those of length 0 left out.
export function Segments({ parts, X, y, h }: { parts: { v: number; fill: string; key: string }[]; X: (v: number) => number; y: number; h: number }) {
  let at = 0;
  const out: ReactNode[] = [];
  for (const p of parts) {
    if (p.v > 1e-9) out.push(<rect key={p.key} x={X(at)} y={y} width={Math.max(0, X(at + p.v) - X(at))} height={h} style={{ fill: p.fill }} />);
    at += p.v;
  }
  return <>{out}</>;
}

function JointTableDemo() {
  const lang = useLang(), tx = T[lang];
  const state = useJoint(ENTROPY_PRESETS, 0);
  const e = entropies(state.j);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = width, pad = 10, X = (v: number) => pad + Math.min(v, bitsMax) / bitsMax * (w - 2 * pad);
  return (
    <DemoCard title={tx.title}>
      <JointPresets presets={ENTROPY_PRESETS} state={state} />
      <div style={{ overflowX: 'auto' }}>
        <JointTable j={state.j} fractions={state.preset !== null ? ENTROPY_PRESETS[state.preset].fractions : undefined} rowEntropy />
      </div>
      <div ref={ref} className={f.svgWrap}>
        <svg width={w} height={96} viewBox={`0 0 ${w} 96`} role="img"
          aria-label={tx.aria(fmt(e.hx, 3), fmt(e.hyGx, 3), fmt(e.hxy, 3), fmt(e.hy, 3))}>
          <text x={pad} y={13} className={f.tText}>H(X, Y)</text>
          <rect x={X(0)} y={18} width={X(bitsMax) - X(0)} height={22} rx={3} style={{ fill: 'var(--line)' }} />
          <Segments parts={[{ key: 'hx', v: e.hx, fill: 'var(--accent)' }, { key: 'hyx', v: e.hyGx, fill: 'var(--error)' }]} X={X} y={18} h={22} />
          <text x={pad} y={57} className={f.tText}>{tx.hyCompare}</text>
          <rect x={X(0)} y={62} width={X(bitsMax) - X(0)} height={12} rx={3} style={{ fill: 'var(--line)' }} />
          {e.hy > 1e-9 && <rect x={X(0)} y={62} width={X(e.hy) - X(0)} height={12} className={f.fMuted} />}
          <BitScale X={X} y={80} w={w} />
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><span style={swatch('var(--accent)')} /><b>H(X)</b> = {fmt(e.hx, 3)}{tx.sep}<span style={swatch('var(--error)')} /><b>H(Y|X)</b> = {fmt(e.hyGx, 3)}</div>
        <div><b>H(X, Y)</b> = {fmt(e.hxy, 3)}{tx.sep}<span style={swatch('var(--muted)')} /><b>H(Y)</b> = {fmt(e.hy, 3)}{tx.unit}</div>
        <div>H(X) + H(Y|X) = {fmt(e.hx, 3)} + {fmt(e.hyGx, 3)} = {fmt(e.hxy, 3)} = H(X, Y){!chainAddsUp(e) && tx.chainNote}</div>
        <div>{compareText(state.j, e, lang)}</div>
      </div>
      <JointSliders state={state} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'joint-table': () => <JointTableDemo />,
};
