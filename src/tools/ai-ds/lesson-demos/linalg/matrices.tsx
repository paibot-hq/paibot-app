import { useId, useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { A_START, B_START, SQUARE, TENSOR_CHOICES, expansion, fill, matmul, tensorTimes, thousands, type Mat } from './matrices-math';

// linalg/matrices' demos. shape-checker (step 2): the shapes of a matrix product. "行列 × 行列": A (m×k) and B (k'×n) sized by
// ± buttons (1-5), filled with fixed small integers; when k = k' the product AB is a grid whose cells, tapped, colour the row
// of A and the column of B and spell the inner product out; "順番を入れ替えて BA" checks BA the same way. "テンソル × 行列":
// (B, L, d) times (d', d_k) chosen by buttons, the output's shape and size, and a sketch with the vanishing d hatched.

const minus = (x: number) => (x < 0 ? `−${-x}` : String(x));
const hl: CSSProperties = { background: 'color-mix(in srgb, var(--accent) 22%, transparent)', borderColor: 'var(--accent)' };
const cellBase: CSSProperties = {
  minWidth: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)',
  borderRadius: 4, fontVariantNumeric: 'tabular-nums', fontSize: '.9rem', padding: '0 2px',
};

// A matrix as a grid of numbers; `row`/`col` are coloured; `onPick` makes the cells buttons (the product).
function Grid({ name, m, row, col, pick, onPick }: {
  name: string; m: Mat; row?: number; col?: number; pick?: [number, number]; onPick?: (i: number, j: number) => void;
}) {
  const cols = m[0]?.length ?? 0;
  return (
    <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
      <span className={f.readout}><b>{name}</b>（{m.length}×{cols}）</span>
      <div role={onPick ? 'group' : 'img'} aria-label={`${name} の成分`} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, auto)`, gap: 3 }}>
        {m.flatMap((r, i) => r.map((x, j) => {
          const on = i === row || j === col;
          const chosen = pick && pick[0] === i && pick[1] === j;
          const style: CSSProperties = { ...cellBase, ...(on ? hl : null), ...(chosen ? { borderColor: 'var(--accent)', borderWidth: 2, fontWeight: 700 } : null) };
          return onPick
            ? <button key={`${i}-${j}`} type="button" className={f.button} aria-pressed={!!chosen} aria-label={`${name} の ${i + 1} 行 ${j + 1} 列`}
              style={{ ...style, minWidth: 44, minHeight: 44, height: 44, padding: 0 }} onClick={() => onPick(i, j)}>{minus(x)}</button>
            : <span key={`${i}-${j}`} style={style}>{minus(x)}</span>;
        }))}
      </div>
    </div>
  );
}

// "− 3 ＋" for one size (1-5).
function Size({ label, value, onChange }: { label: string; value: number; onChange: (x: number) => void }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <span className={f.readout} style={{ minWidth: '1.4em', textAlign: 'right' }}>{label}</span>
      <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${label} を 1 減らす`} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
      <b style={{ minWidth: '1.2em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{value}</b>
      <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${label} を 1 増やす`} disabled={value >= 5} onClick={() => onChange(value + 1)}>＋</button>
    </span>
  );
}

type Pick = { prod: 'AB' | 'BA'; i: number; j: number } | null;

function MatrixMode() {
  const [m, setM] = useState(3);
  const [k, setK] = useState(2);
  const [k2, setK2] = useState(2);
  const [n, setN] = useState(4);
  const [square, setSquare] = useState(false); // 例題2's values instead of the sequence
  const [showBA, setShowBA] = useState(false);
  const [pick, setPick] = useState<Pick>(null);
  const A = square ? SQUARE.A : fill(m, k, A_START);
  const B = square ? SQUARE.B : fill(k2, n, B_START);
  const AB = matmul(A, B), BA = matmul(B, A);
  const resize = (set: (x: number) => void) => (x: number) => { set(Math.min(5, Math.max(1, x))); setSquare(false); setPick(null); };
  const load = (sq: boolean) => {
    setSquare(sq); setPick(null);
    if (sq) { setM(2); setK(2); setK2(2); setN(2); setShowBA(true); } else { setM(3); setK(2); setK2(2); setN(4); setShowBA(false); }
  };

  // Which row and column to colour: AB's (i, j) is A's row i and B's column j; BA's is B's row i and A's column j.
  const aRow = pick?.prod === 'AB' ? pick.i : undefined, bCol = pick?.prod === 'AB' ? pick.j : undefined;
  const bRow = pick?.prod === 'BA' ? pick.i : undefined, aCol = pick?.prod === 'BA' ? pick.j : undefined;
  const live = pick && (pick.prod === 'AB' ? AB : BA);
  const sub = (i: number, j: number) => <sub>{i + 1}{j + 1}</sub>;

  return <>
    <div className={f.row} style={{ alignItems: 'center' }}>
      <span className={f.readout} style={{ minWidth: '1.2em' }}><b>A</b></span>
      <Size label="m" value={m} onChange={resize(setM)} />
      <Size label="k" value={k} onChange={resize(setK)} />
    </div>
    <div className={f.row} style={{ alignItems: 'center' }}>
      <span className={f.readout} style={{ minWidth: '1.2em' }}><b>B</b></span>
      <Size label="k′" value={k2} onChange={resize(setK2)} />
      <Size label="n" value={n} onChange={resize(setN)} />
    </div>
    <div className={f.row} style={{ alignItems: 'flex-start', gap: '1rem' }}>
      <Grid name="A" m={A} row={aRow} col={aCol} />
      <Grid name="B" m={B} row={bRow} col={bCol} />
    </div>
    <div className={f.row} style={{ alignItems: 'flex-start', gap: '1rem' }}>
      {AB ? <Grid name="AB" m={AB} pick={pick?.prod === 'AB' ? [pick.i, pick.j] : undefined} onPick={(i, j) => setPick({ prod: 'AB', i, j })} />
        : <p className={f.status} data-tone="warn">掛けられません：A の列数（{k}）と B の行数（{k2}）が違います</p>}
      {showBA && (BA ? <Grid name="BA" m={BA} pick={pick?.prod === 'BA' ? [pick.i, pick.j] : undefined} onPick={(i, j) => setPick({ prod: 'BA', i, j })} />
        : <p className={f.status} data-tone="warn">BA は掛けられません：B の列数（{n}）と A の行数（{m}）が違います</p>)}
    </div>
    <p className={f.readout} aria-live="polite">
      {pick && live ? <span className={f.big} style={{ fontSize: '1.05rem', overflowWrap: 'anywhere' }}>
        C{sub(pick.i, pick.j)} = {pick.prod === 'AB' ? expansion(A, B, pick.i, pick.j) : expansion(B, A, pick.i, pick.j)}
        <span className={f.line} style={{ fontSize: '.88rem', fontWeight: 400 }}>
          {pick.prod === 'AB' ? `A の ${pick.i + 1} 行目と B の ${pick.j + 1} 列目の内積` : `B の ${pick.i + 1} 行目と A の ${pick.j + 1} 列目の内積`}（C = {pick.prod}）
        </span>
      </span> : AB || (showBA && BA) ? '積のマスをタップすると、どの行とどの列の内積かが出ます。' : ''}
      {AB && <span className={f.line}>形：({m}, {k}) と ({k2}, {n}) の積は ({m}, {n})。内側の {k} がそろっています。</span>}
      {showBA && AB && BA && AB.some((r, i) => r.some((x, j) => x !== BA[i]?.[j])) && AB.length === BA.length && AB[0].length === BA[0].length &&
        <span className={f.line}>AB と BA は同じ形でも、値が違います（AB ≠ BA）。</span>}
    </p>
    <div className={f.row}>
      <button type="button" className={f.button} aria-pressed={showBA} onClick={() => { setShowBA(!showBA); if (pick?.prod === 'BA') setPick(null); }}>
        {showBA ? 'BA を隠す' : '順番を入れ替えて BA'}
      </button>
      <button type="button" className={f.button} aria-pressed={!square && m === 3 && k === 2 && k2 === 2 && n === 4} onClick={() => load(false)}>3×2 と 2×4</button>
      <button type="button" className={f.button} aria-pressed={square} onClick={() => load(true)}>2×2 どうし</button>
    </div>
  </>;
}

// The tensor sketch: a box (B, L, d), a plate (d', d_k), the output box (B, L, d_k). The edge along d (the box's top, d
// across) and the plate's side along d' are hatched: that dimension is multiplied and summed away.
function TensorSketch({ t, w, ok }: { t: readonly [number, number, number]; w: readonly [number, number]; ok: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const hatch = `hatch${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const W = Math.max(260, Math.min(width, 440)), H = 150, s = W / 300;
  const box = (x: number, y: number, bw: number, bh: number, depth: number, band: boolean) => {
    const dx = depth * 0.7, dy = -depth * 0.5;
    // Fill and outline drawn apart: in one element .fSoft's "stroke: none" would win over the stroke class.
    const top = `M${x},${y} l${dx},${dy} h${bw} l${-dx},${-dy} Z`, side = `M${x + bw},${y} l${dx},${dy} v${bh} l${-dx},${-dy} Z`;
    return <g>
      <path d={top} className={f.fSoft} />
      <path d={top} className={f.sMuted} strokeWidth={1.2} />
      <path d={side} className={f.fSoft} style={{ fillOpacity: 0.24 }} />
      <path d={side} className={f.sMuted} strokeWidth={1.2} />
      <rect x={x} y={y} width={bw} height={bh} className={f.fSoft} />
      <rect x={x} y={y} width={bw} height={bh} className={f.sAccent} strokeWidth={1.5} />
      {band && <rect x={x} y={y} width={bw} height={10} style={{ fill: `url(#${hatch})` }} />}
    </g>;
  };
  return <div ref={ref} className={f.svgWrap}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`形 (${t.join(', ')}) のテンソルと (${w.join(', ')}) の行列の模式図`}>
      <defs>
        <pattern id={hatch} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={5} style={{ stroke: 'var(--error)', strokeWidth: 2 }} />
        </pattern>
      </defs>
      {box(10 * s, 54, 70 * s, 56, 26 * s, ok)}
      <text x={45 * s} y={128} textAnchor="middle" className={f.tText}>({t[0]}, {t[1]}, {t[2]})</text>
      <text x={45 * s} y={20} textAnchor="middle" className={ok ? f.tError : f.tMuted}>d = {t[2]}</text>
      <text x={100 * s} y={88} textAnchor="middle" className={f.tText}>×</text>
      <rect x={114 * s} y={48} width={40 * s} height={62} className={f.fSoft} />
      <rect x={114 * s} y={48} width={40 * s} height={62} className={f.sAccent} strokeWidth={1.5} />
      {ok && <rect x={114 * s} y={48} width={10} height={62} style={{ fill: `url(#${hatch})` }} />}
      <text x={134 * s} y={128} textAnchor="middle" className={f.tText}>({w[0]}, {w[1]})</text>
      <text x={134 * s} y={38} textAnchor="middle" className={ok ? f.tError : f.tMuted}>d′ = {w[0]}</text>
      <text x={172 * s} y={88} textAnchor="middle" className={f.tText}>→</text>
      {ok ? <>
        {box(190 * s, 54, 50 * s, 56, 26 * s, false)}
        <text x={225 * s} y={128} textAnchor="middle" className={f.tAccent}>({t[0]}, {t[1]}, {w[1]})</text>
      </> : <text x={230 * s} y={88} textAnchor="middle" className={f.tError}>掛けられない</text>}
      <text x={W / 2} y={146} textAnchor="middle" className={f.tMuted}>{ok ? '斜線の次元（d と d′）は掛けて足し合わされ、消えます' : 'd と d′ がそろっていません'}</text>
    </svg>
  </div>;
}

function Choice({ label, options, value, onChange }: { label: string; options: readonly number[]; value: number; onChange: (x: number) => void }) {
  return (
    <div className={f.row} role="group" aria-label={label} style={{ alignItems: 'center', gap: '.35rem' }}>
      <span className={f.readout} style={{ minWidth: '2.2em' }}>{label}</span>
      {options.map(x => <button key={x} type="button" className={f.button} style={{ padding: '0 .5rem' }} aria-pressed={x === value} onClick={() => onChange(x)}>{x}</button>)}
    </div>
  );
}

function TensorMode() {
  const [B, setB] = useState(16);
  const [L, setL] = useState(64);
  const [d, setD] = useState(256);
  const [d2, setD2] = useState(256);
  const [dk, setDk] = useState(32);
  const t = [B, L, d] as const, w = [d2, dk] as const;
  const r = tensorTimes(t, w);
  return <>
    <p className={f.readout} aria-live="polite">
      <span className={f.big} style={{ fontSize: '1.05rem' }}>({B}, {L}, {d}) × ({d2}, {dk}) {r ? `→ (${r.out.join(', ')})` : ''}</span>
      {r ? <span className={f.line}>全要素数 = {B} × {L} × {dk} = <b>{thousands(r.count)}</b></span>
        : <span className={f.warnLine}>最後の次元 d と重みの行数 d′ がそろっていません（{d} と {d2}）</span>}
    </p>
    <TensorSketch t={t} w={w} ok={!!r} />
    <Choice label="B" options={TENSOR_CHOICES.B} value={B} onChange={setB} />
    <Choice label="L" options={TENSOR_CHOICES.L} value={L} onChange={setL} />
    <Choice label="d" options={TENSOR_CHOICES.d} value={d} onChange={setD} />
    <Choice label="d′" options={TENSOR_CHOICES.d} value={d2} onChange={setD2} />
    <Choice label="d_k" options={TENSOR_CHOICES.dk} value={dk} onChange={setDk} />
  </>;
}

function ShapeChecker() {
  const [mode, setMode] = useState<'mm' | 'tm'>('mm');
  return (
    <DemoCard title="形がそろうと掛けられる：積のマスをタップする">
      <div className={f.row} role="group" aria-label="切り替え">
        <button type="button" className={f.button} aria-pressed={mode === 'mm'} onClick={() => setMode('mm')}>行列 × 行列</button>
        <button type="button" className={f.button} aria-pressed={mode === 'tm'} onClick={() => setMode('tm')}>テンソル × 行列</button>
      </div>
      {mode === 'mm' ? <MatrixMode /> : <TensorMode />}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'shape-checker': () => <ShapeChecker />,
};
