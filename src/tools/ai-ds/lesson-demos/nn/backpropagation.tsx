import { useEffect, useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { V_MAX, V_MIN, backwardSteps, clampV, forward, inputGrads, num, type Edge, type Inputs, type Mode } from './backpropagation-math';

// nn/backpropagation's demos. graph-walker (step 2): the computational graph L = (x + y) × z. "順伝播" writes each edge's value
// above it; "逆伝播を1歩進める" goes back one node at a time from the output, writing each edge's gradient below it, with the
// rule used (an add passes it on, a multiply multiplies by the other input). "分岐を追加" makes it L = (x + y) × z + x × z, where
// x (and z) get two gradients back that add up.

const START: Inputs = { x: 1, y: 2, z: -3 };

interface P { x: number; y: number }
interface GraphNode { id: string; label: string; at: P; kind: 'in' | 'op' | 'out' }
interface GraphEdge { id: Edge; from: string; to: string; name: string }

// The layout as fractions of the width (x) and pixels (y).
function layout(mode: Mode, w: number) {
  if (mode === 'basic') {
    const c = [0.08, 0.4, 0.7, 0.93].map(v => v * w);
    const nodes: GraphNode[] = [
      { id: 'x', label: 'x', at: { x: c[0], y: 40 }, kind: 'in' },
      { id: 'y', label: 'y', at: { x: c[0], y: 140 }, kind: 'in' },
      { id: 'add', label: '+', at: { x: c[1], y: 90 }, kind: 'op' },
      { id: 'z', label: 'z', at: { x: c[1], y: 185 }, kind: 'in' },
      { id: 'mul', label: '×', at: { x: c[2], y: 130 }, kind: 'op' },
      { id: 'L', label: 'L', at: { x: c[3], y: 130 }, kind: 'out' },
    ];
    const edges: GraphEdge[] = [
      { id: 'x', from: 'x', to: 'add', name: 'x' }, { id: 'y', from: 'y', to: 'add', name: 'y' },
      { id: 'a', from: 'add', to: 'mul', name: 'a' }, { id: 'z', from: 'z', to: 'mul', name: 'z' },
      { id: 'L', from: 'mul', to: 'L', name: 'L' },
    ];
    return { nodes, edges, h: 225 };
  }
  const c = [0.07, 0.32, 0.57, 0.8, 0.95].map(v => v * w);
  const nodes: GraphNode[] = [
    { id: 'x', label: 'x', at: { x: c[0], y: 40 }, kind: 'in' },
    { id: 'y', label: 'y', at: { x: c[0], y: 215 }, kind: 'in' },
    { id: 'z', label: 'z', at: { x: c[1], y: 110 }, kind: 'in' },
    { id: 'add1', label: '+', at: { x: c[1], y: 175 }, kind: 'op' },
    { id: 'mul2', label: '×', at: { x: c[2], y: 40 }, kind: 'op' },
    { id: 'mul1', label: '×', at: { x: c[2], y: 190 }, kind: 'op' },
    { id: 'add2', label: '+', at: { x: c[3], y: 115 }, kind: 'op' },
    { id: 'L', label: 'L', at: { x: c[4], y: 115 }, kind: 'out' },
  ];
  const edges: GraphEdge[] = [
    { id: 'x2', from: 'x', to: 'mul2', name: 'x' }, { id: 'x1', from: 'x', to: 'add1', name: 'x' },
    { id: 'y', from: 'y', to: 'add1', name: 'y' }, { id: 'z2', from: 'z', to: 'mul2', name: 'z' },
    { id: 'z1', from: 'z', to: 'mul1', name: 'z' }, { id: 'a', from: 'add1', to: 'mul1', name: 'a' },
    { id: 'c', from: 'mul2', to: 'add2', name: 'c' }, { id: 'b', from: 'mul1', to: 'add2', name: 'b' },
    { id: 'L', from: 'add2', to: 'L', name: 'L' },
  ];
  return { nodes, edges, h: 250 };
}

// A box for one input's value: typing may leave it empty for a moment; the value stays within −5 to 5.
function ValueField({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState(num(value).replace('−', '-'));
  useEffect(() => setDraft(num(value).replace('−', '-')), [value]);
  return <label style={{ display: 'flex', alignItems: 'center', gap: '.3rem', fontSize: '.95rem' }}>
    <b>{name}</b> =
    <input type="number" inputMode="decimal" min={V_MIN} max={V_MAX} step={1} value={draft} aria-label={`${name} の値（−5〜5）`}
      style={{ width: '4.2em', minHeight: 44, font: 'inherit', padding: '0 .4rem', border: '1px solid var(--line)', borderRadius: 8,
        background: 'var(--bg)', color: 'var(--text)' }}
      onChange={e => { setDraft(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(clampV(v)); }}
      onBlur={() => setDraft(num(value).replace('−', '-'))} />
  </label>;
}

function GraphWalker() {
  const [v, setV] = useState<Inputs>(START);
  const [mode, setMode] = useState<Mode>('basic');
  const [shown, setShown] = useState(false); // forward done
  const [step, setStep] = useState(0); // backward steps shown
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(300, Math.min(width, 560));
  const reset = () => { setShown(false); setStep(0); };
  const setInput = (key: keyof Inputs, x: number) => { if (x !== v[key]) { setV({ ...v, [key]: x }); reset(); } };

  const fwd = forward(mode, v);
  const steps = backwardSteps(mode, v);
  const grads: Partial<Record<Edge, number>> = Object.assign({}, ...steps.slice(0, step).map(s => s.grads));
  const done = step >= steps.length;
  const totals = inputGrads(mode, v);
  const { nodes, edges, h } = layout(mode, w);
  const at = (id: string) => nodes.find(n => n.id === id)!.at;
  const r = 15;
  // The node that the last step went through, drawn stronger.
  const lastEdges = step > 0 ? Object.keys(steps[step - 1].grads) : [];

  return (
    <DemoCard title="計算グラフを、1ノードずつ逆伝播でたどる">
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'basic'} onClick={() => { setMode('basic'); reset(); }}>L = (x + y) × z</button>
        <button type="button" className={f.button} aria-pressed={mode === 'branch'} onClick={() => { setMode('branch'); reset(); }}>分岐を追加</button>
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        {(['x', 'y', 'z'] as const).map(k => <ValueField key={k} name={k} value={v[k]} onChange={x => setInput(k, x)} />)}
      </div>
      <p className={f.readout}>{mode === 'basic' ? 'L = (x + y) × z（a = x + y）' : 'L = (x + y) × z + x × z（a = x + y、b = a × z、c = x × z）'}。値を変えると、表示を消して順伝播からやり直します。</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`計算グラフ ${mode === 'basic' ? 'L = (x + y) × z' : 'L = (x + y) × z + x × z'}。辺の上に値、下に勾配`}>
          {edges.map(e => {
            const p = at(e.from), q = at(e.to);
            const len = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
            const x1 = p.x + ux * r, y1 = p.y + uy * r, x2 = q.x - ux * (r + 2), y2 = q.y - uy * (r + 2);
            const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
            // Labels off the line, on its upper and lower side.
            const nx = uy, ny = -ux, side = ny <= 0 ? 1 : -1;
            const val = fwd.values[e.id], grad = grads[e.id];
            const hot = lastEdges.includes(e.id);
            return <g key={e.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className={f.sMuted} strokeWidth={1.5} />
              <polygon points={`${q.x - ux * r},${q.y - uy * r} ${q.x - ux * (r + 8) + uy * 4},${q.y - uy * (r + 8) - ux * 4} ${q.x - ux * (r + 8) - uy * 4},${q.y - uy * (r + 8) + ux * 4}`} className={f.fMuted} />
              {shown && val !== undefined && <text x={mx + nx * side * 12} y={my + ny * side * 12 + 4} textAnchor="middle" className={f.tText}>
                {e.name} = {num(val)}</text>}
              {grad !== undefined && <text x={mx - nx * side * 13} y={my - ny * side * 13 + 4} textAnchor="middle"
                className={f.tAccent} style={{ fontWeight: hot ? 800 : 600 }}>{num(grad)}</text>}
            </g>;
          })}
          {nodes.map(n => <g key={n.id}>
            <circle cx={n.at.x} cy={n.at.y} r={r} className={n.kind === 'op' ? f.sText : f.sMuted} strokeWidth={n.kind === 'op' ? 2 : 1.5}
              style={{ fill: 'var(--bg)' }} />
            <text x={n.at.x} y={n.at.y + 5} textAnchor="middle" className={n.kind === 'op' ? f.tText : f.tMuted} style={{ fontSize: n.kind === 'op' ? 16 : 13, fontWeight: 700 }}>{n.label}</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout}>辺の上が順伝播の値、下（太字）が逆伝播で流れてきた勾配 ∂L/∂(その値) です。</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={shown} onClick={() => setShown(true)}>順伝播</button>
        <button type="button" className={f.button} disabled={!shown || done} onClick={() => setStep(step + 1)}>逆伝播を1歩進める</button>
        <button type="button" className={f.button} disabled={!shown} onClick={reset}>最初から</button>
      </div>
      <div className={f.readout} aria-live="polite">
        {!shown && <p className={f.status}>まず「順伝播」を押してください。</p>}
        {shown && <span className={f.line}><b>順伝播</b>：L = {num(fwd.L)}</span>}
        {steps.slice(0, step).map((s, i) => <span key={i} className={f.line} style={i === step - 1 ? { color: 'var(--text)', fontWeight: 600 } : undefined}>
          {i + 1}. {s.rule}</span>)}
        {done && <p className={f.status} data-tone="ok">
          ∂L/∂x = {num(totals.dx)}、∂L/∂y = {num(totals.dy)}、∂L/∂z = {num(totals.dz)}
        </p>}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'graph-walker': () => <GraphWalker />,
};
