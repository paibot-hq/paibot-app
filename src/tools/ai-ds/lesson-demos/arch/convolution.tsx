import { useEffect, useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { BIAS, FILTERS, INPUT, K, SIZE, allZero, convolve, numText, outSize, pad, shiftRight, shiftText, termText, weightText, windowTerms, type FilterKey, type Grid } from './convolution-math';

// arch/convolution's demos. slide (step 0): a 3×3 filter slides over a 6×6 input (a vertical edge), left to right and then
// down a row; each "次へ" frames the window on the input, writes its nine products and their sum, and fills that output
// cell. Padding 0/1 and stride 1/2 rebuild the output; "入力を 1 マス右へずらす" compares the outputs before and after the
// shift, cells of the same value in the same colour.

// The same value, the same colour: negative ones blue, positive ones red, deeper the larger.
function tint(v: number, max: number): CSSProperties {
  if (Math.abs(v) < 1e-9 || max < 1e-9) return {};
  const pct = Math.round(18 + 52 * Math.min(1, Math.abs(v) / max));
  return { background: `color-mix(in srgb, ${v < 0 ? 'var(--accent)' : 'var(--error)'} ${pct}%, transparent)` };
}
const maxAbs = (...grids: Grid[]) => Math.max(0, ...grids.flat(2).map(Math.abs));

const cell: CSSProperties = {
  minWidth: 38, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)',
  borderRadius: 4, fontVariantNumeric: 'tabular-nums', fontSize: '.88rem', padding: '0 3px',
};

function OutputTable({ name, out, filled, current, max }: { name: string; out: Grid; filled: number; current?: number; max: number }) {
  const n = out.length;
  return <div style={{ display: 'grid', gap: 4 }}>
    <span className={f.readout}><b>{name}</b>（{n}×{n}）</span>
    <div role="img" aria-label={`${name}：${out.map(r => r.map(numText).join(' ')).join(' ／ ')}`} style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, auto)`, gap: 3, justifyContent: 'start' }}>
      {out.flatMap((r, i) => r.map((v, j) => {
        const k = i * n + j, on = k <= filled;
        return <span key={k} style={{ ...cell, ...(on ? tint(v, max) : null), ...(k === current ? { borderColor: 'var(--accent)', borderWidth: 2, fontWeight: 700 } : null) }}>{on ? numText(v) : ''}</span>;
      }))}
    </div>
  </div>;
}

// The (padded) input with the window framed on it.
function InputFigure({ x, p, s, at }: { x: Grid; p: number; s: number; at: [number, number] | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const xp = pad(x, p), n = xp.length;
  const c = Math.floor(Math.min(40, Math.max(26, (Math.min(width, 360) - 4) / n))), size = c * n + 4;
  const isPad = (i: number, j: number) => i < p || j < p || i >= n - p || j >= n - p;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${SIZE}×${SIZE} の入力${p ? '（周りに 0 を1マス足したもの）' : ''}と、フィルタの窓`}>
      {xp.flatMap((r, i) => r.map((v, j) => <g key={`${i}-${j}`}>
        <rect x={2 + j * c} y={2 + i * c} width={c} height={c} className={isPad(i, j) ? `${f.sLine} ${f.fMuted}` : f.sLine}
          fillOpacity={isPad(i, j) ? 0.18 : undefined} style={isPad(i, j) ? undefined : { fill: v ? 'color-mix(in srgb, var(--text) 10%, transparent)' : 'none' }} />
        <text x={2 + j * c + c / 2} y={2 + i * c + c / 2 + 4} textAnchor="middle" className={isPad(i, j) ? f.tMuted : f.tText}>{numText(v)}</text>
      </g>))}
      {at && <rect x={2 + at[1] * s * c} y={2 + at[0] * s * c} width={K * c} height={K * c} rx={3} className={f.sAccent} strokeWidth={3} />}
    </svg>
  </div>;
}

function Slide() {
  const [filter, setFilter] = useState<FilterKey>('vertical');
  const [p, setP] = useState(0);
  const [s, setS] = useState(1);
  const [shifted, setShifted] = useState(false);
  const [step, setStep] = useState(-1); // the last output cell filled (row by row); −1 before the first
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();
  const w = FILTERS[filter].w;
  const x = shifted ? shiftRight(INPUT) : INPUT;
  const n = outSize(SIZE, p, K, s), total = n * n;
  const out = convolve(x, w, p, s);
  const at: [number, number] | null = step >= 0 ? [Math.floor(step / n), step % n] : null;
  const t = at && windowTerms(x, w, p, s, at[0], at[1]);

  useEffect(() => {
    if (!playing || reduced) return;
    const id = setInterval(() => setStep(k => (k + 1 < total ? k + 1 : k)), 700);
    return () => clearInterval(id);
  }, [playing, reduced, total]);
  useEffect(() => { if (step >= total - 1) setPlaying(false); }, [step, total]);
  const resize = (np: number, ns: number) => { setP(np); setS(ns); setStep(-1); setPlaying(false); };

  const before = convolve(INPUT, w, p, s), after = convolve(shiftRight(INPUT), w, p, s);
  const max = maxAbs(before, after, out);
  const lines = t ? [t.terms.slice(0, 3), t.terms.slice(3, 6), t.terms.slice(6, 9)].map(l => l.map(termText).join(' + ')) : [];

  return (
    <DemoCard title="「次へ」で窓を動かし、出力のマスを1つずつ埋める">
      <div className={f.row} role="group" aria-label="フィルタ">
        {(Object.keys(FILTERS) as FilterKey[]).map(key => <button key={key} type="button" className={f.button} aria-pressed={filter === key} onClick={() => setFilter(key)}>{FILTERS[key].label}</button>)}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span className={f.readout}><b>フィルタ</b></span>
        <div role="img" aria-label={`フィルタ：${w.map(r => r.map(weightText).join(' ')).join(' ／ ')}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', gap: 2 }}>
          {w.flat().map((v, i) => <span key={i} style={{ ...cell, minWidth: 34, height: 26, fontSize: '.8rem' }}>{weightText(v)}</span>)}
        </div>
        <span className={f.readout}>バイアス {BIAS}</span>
      </div>
      <InputFigure x={x} p={p} s={s} at={at} />
      <div className={f.readout} aria-live="polite" style={{ minHeight: '8.2em' }}>
        {t && at ? <>
          <div><b>出力 ({at[0] + 1}, {at[1] + 1})</b> =</div>
          {lines.map((l, i) => <div key={i}>{l}{i < 2 ? ' +' : ''}</div>)}
          <div>＋ バイアス {BIAS} = <b>{numText(t.sum)}</b></div>
        </> : <div>「次へ」を押すと、窓が左上から動きます。</div>}
      </div>
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} disabled={step >= total - 1} onClick={() => { setPlaying(false); setStep(step + 1); }}>次へ</button>
        {!reduced && <button type="button" className={f.button} disabled={step >= total - 1 && !playing} onClick={() => setPlaying(!playing)}>{playing ? '止める' : '自動再生'}</button>}
        <button type="button" className={f.button} onClick={() => { setPlaying(false); setStep(-1); }}>最初から</button>
      </div>
      <OutputTable name="出力（特徴マップ）" out={out} filled={step} current={step} max={max} />
      {filter === 'horizontal' && allZero(out) && <p className={f.readout}>この画像には横の境目がないので、横エッジのフィルタの出力はすべて 0 です。</p>}
      <p className={f.readout}>出力の1辺 = ⌊(H + 2p − K) / s⌋ + 1 = ⌊({SIZE} + 2×{p} − {K}) / {s}⌋ + 1 = <b>{n}</b></p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={p === 0} onClick={() => resize(0, s)}>パディング 0</button>
        <button type="button" className={f.button} aria-pressed={p === 1} onClick={() => resize(1, s)}>パディング 1</button>
        <button type="button" className={f.button} aria-pressed={s === 1} onClick={() => resize(p, 1)}>ストライド 1</button>
        <button type="button" className={f.button} aria-pressed={s === 2} onClick={() => resize(p, 2)}>ストライド 2</button>
      </div>
      <button type="button" className={f.button} aria-pressed={shifted} onClick={() => setShifted(!shifted)}>{shifted ? '元に戻す' : '入力を 1 マス右へずらす'}</button>
      {shifted && <>
        <OutputTable name="ずらす前の出力" out={before} filled={total} max={max} />
        <OutputTable name="ずらした後の出力" out={after} filled={total} max={max} />
        <p className={f.readout}>{shiftText(before, after, s)}</p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slide': () => <Slide />,
};
