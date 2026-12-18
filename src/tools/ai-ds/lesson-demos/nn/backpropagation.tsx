import { useEffect, useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { V_MAX, V_MIN, backwardSteps, clampV, forward, graphLayout, inputGrads, num, placeLabels, type Edge, type GraphEdge, type Inputs, type Mode } from './backpropagation-math';

// nn/backpropagation's demos. graph-walker (step 2): the computational graph L = (x + y) × z. "順伝播" writes each edge's value
// above it; "逆伝播を1歩進める" goes back one node at a time from the output, writing each edge's gradient below it, with the
// rule used (an add passes it on, a multiply multiplies by the other input). "分岐を追加" makes it L = (x + y) × z + x × z, where
// x (and z) get two gradients back that add up.

const START: Inputs = { x: 1, y: 2, z: -3 };

interface Words {
  valueAria: (name: string) => string; title: string; branch: string; clamped: (name: string, typed: string, used: string) => string;
  formula: (basic: boolean) => string; redo: string; graphAria: (f: string) => string; legend: string; forward: string;
  stepBack: string; restart: string; pressFirst: string; forwardDone: string; colon: string; sep: string;
}
const T = {
  ja: {
    valueAria: n => `${n} の値（−5〜5）`,
    title: '計算グラフを、1ノードずつ逆伝播でたどる',
    branch: '分岐を追加',
    clamped: (n, typed, used) => `${n} は −5〜5 の範囲です（${typed} ではなく ${used} として計算しています）。`,
    formula: basic => basic ? 'L = (x + y) × z（a = x + y）' : 'L = (x + y) × z + x × z（a = x + y、b = a × z、c = x × z）',
    redo: '。値を変えると、表示を消して順伝播からやり直します。',
    graphAria: f => `計算グラフ ${f}。辺の上に値、下に勾配`,
    legend: '辺の上が順伝播の値、下（太字）が逆伝播で流れてきた勾配 ∂L/∂(その値) です。',
    forward: '順伝播', stepBack: '逆伝播を1歩進める', restart: '最初から',
    pressFirst: 'まず「順伝播」を押してください。', forwardDone: '順伝播', colon: '：', sep: '、',
  },
  en: {
    valueAria: n => `Value of ${n} (−5 to 5)`,
    title: 'Follow the backward pass through a computational graph, 1 node at a time',
    branch: 'Add a branch',
    clamped: (n, typed, used) => `${n} must be within −5 to 5 (it is computed as ${used}, not ${typed}).`,
    formula: basic => basic ? 'L = (x + y) × z (a = x + y)' : 'L = (x + y) × z + x × z (a = x + y, b = a × z, c = x × z)',
    redo: '. Changing a value clears the graph and starts again from the forward pass.',
    graphAria: f => `Computational graph ${f}. Values above the edges, gradients below`,
    legend: 'Above each edge is its value from the forward pass; below it (bold) is the gradient ∂L/∂(that value) that flowed back in the backward pass.',
    forward: 'Forward pass', stepBack: 'Backward 1 step', restart: 'Start over',
    pressFirst: 'Press "Forward pass" first.', forwardDone: 'Forward pass', colon: ': ', sep: ', ',
  },
  zh: {
    valueAria: n => `${n} 的值（−5～5）`,
    title: '在计算图上逐个节点地追踪反向传播',
    branch: '添加分支',
    clamped: (n, typed, used) => `${n} 的范围是 −5～5（按 ${used} 而不是 ${typed} 计算）。`,
    formula: basic => basic ? 'L = (x + y) × z（a = x + y）' : 'L = (x + y) × z + x × z（a = x + y，b = a × z，c = x × z）',
    redo: '。改变数值后，会清除显示，从前向传播重新开始。',
    graphAria: f => `计算图 ${f}。边的上方是值，下方是梯度`,
    legend: '边的上方是前向传播的值，下方（粗体）是反向传播传回来的梯度 ∂L/∂(该值)。',
    forward: '前向传播', stepBack: '反向传播前进 1 步', restart: '从头开始',
    pressFirst: '请先按“前向传播”。', forwardDone: '前向传播', colon: '：', sep: '，',
  },
} satisfies Record<Lang, Words>;

// A box for one input's value: typing may leave it empty for a moment; the value stays within −5 to 5. A number typed
// outside that range is put back to the end it passed (the box then shows what the graph computes with), and onClamp says so.
function ValueField({ name, ariaLabel, value, onChange, onClamp }: {
  name: string; ariaLabel: string; value: number; onChange: (v: number) => void; onClamp: (typed: number | null) => void;
}) {
  const [draft, setDraft] = useState(num(value).replace('−', '-'));
  useEffect(() => setDraft(num(value).replace('−', '-')), [value]);
  return <label style={{ display: 'flex', alignItems: 'center', gap: '.3rem', fontSize: '.95rem' }}>
    <b>{name}</b> =
    <input type="number" inputMode="numeric" min={V_MIN} max={V_MAX} step={1} value={draft} aria-label={ariaLabel}
      style={{ width: '4.2em', minHeight: 44, font: 'inherit', padding: '0 .4rem', border: '1px solid var(--line)', borderRadius: 8,
        background: 'var(--bg)', color: 'var(--text)' }}
      onChange={e => {
        const text = e.target.value, v = Math.round(Number(text));
        if (text.trim() === '' || !Number.isFinite(v)) { setDraft(text); return; }
        const c = clampV(v);
        setDraft(c === Number(text) ? text : num(c).replace('−', '-'));
        onClamp(c === v ? null : Number(text));
        onChange(c);
      }}
      onBlur={() => setDraft(num(value).replace('−', '-'))} />
  </label>;
}

function GraphWalker() {
  const lang = useLang(), t: Words = T[lang];
  const [v, setV] = useState<Inputs>(START);
  const [mode, setMode] = useState<Mode>('basic');
  const [shown, setShown] = useState(false); // forward done
  const [step, setStep] = useState(0); // backward steps shown
  const [clamped, setClamped] = useState<{ name: string; typed: number } | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(300, Math.min(width, 560));
  const reset = () => { setShown(false); setStep(0); };
  const setInput = (key: keyof Inputs, x: number) => { if (x !== v[key]) { setV({ ...v, [key]: x }); reset(); } };

  const fwd = forward(mode, v);
  const steps = backwardSteps(mode, v, lang);
  const grads: Partial<Record<Edge, number>> = Object.assign({}, ...steps.slice(0, step).map(s => s.grads));
  const done = step >= steps.length;
  const totals = inputGrads(mode, v);
  const { nodes, edges, h } = graphLayout(mode, w);
  const at = (id: string) => nodes.find(n => n.id === id)!.at;
  const r = 15;
  // The node that the last step went through, drawn stronger.
  const lastEdges = step > 0 ? Object.keys(steps[step - 1].grads) : [];
  const allGrads: Partial<Record<Edge, number>> = Object.assign({}, ...steps.map(s => s.grads));
  const valueText = (e: GraphEdge) => `${e.name} = ${num(fwd.values[e.id] ?? 0)}`;
  const spots = placeLabels(nodes, edges, {
    value: Object.fromEntries(edges.filter(e => fwd.values[e.id] !== undefined).map(e => [e.id, valueText(e)])),
    grad: Object.fromEntries(edges.filter(e => allGrads[e.id] !== undefined).map(e => [e.id, num(allGrads[e.id]!)])),
  }, r);

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'basic'} onClick={() => { setMode('basic'); reset(); }}>L = (x + y) × z</button>
        <button type="button" className={f.button} aria-pressed={mode === 'branch'} onClick={() => { setMode('branch'); reset(); }}>{t.branch}</button>
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        {(['x', 'y', 'z'] as const).map(k => <ValueField key={k} name={k} ariaLabel={t.valueAria(k)} value={v[k]} onChange={x => setInput(k, x)}
          onClamp={typed => setClamped(typed === null ? (clamped?.name === k ? null : clamped) : { name: k, typed })} />)}
      </div>
      {clamped && <p className={f.readout} aria-live="polite">
        {t.clamped(clamped.name, num(clamped.typed), num(clampV(clamped.typed)))}
      </p>}
      <p className={f.readout}>{t.formula(mode === 'basic')}{t.redo}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.graphAria(mode === 'basic' ? 'L = (x + y) × z' : 'L = (x + y) × z + x × z')}>
          {edges.map(e => {
            const p = at(e.from), q = at(e.to);
            const len = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
            const x1 = p.x + ux * r, y1 = p.y + uy * r, x2 = q.x - ux * (r + 2), y2 = q.y - uy * (r + 2);
            const val = fwd.values[e.id], grad = grads[e.id], vAt = spots.value[e.id], gAt = spots.grad[e.id];
            const hot = lastEdges.includes(e.id);
            return <g key={e.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className={f.sMuted} strokeWidth={1.5} />
              <polygon points={`${q.x - ux * r},${q.y - uy * r} ${q.x - ux * (r + 8) + uy * 4},${q.y - uy * (r + 8) - ux * 4} ${q.x - ux * (r + 8) - uy * 4},${q.y - uy * (r + 8) + ux * 4}`} className={f.fMuted} />
              {shown && val !== undefined && vAt && <text x={vAt.x} y={vAt.y + 4} textAnchor="middle" className={f.tText}>
                {valueText(e)}</text>}
              {grad !== undefined && gAt && <text x={gAt.x} y={gAt.y + 4} textAnchor="middle"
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
      <p className={f.readout}>{t.legend}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={shown} onClick={() => setShown(true)}>{t.forward}</button>
        <button type="button" className={f.button} disabled={!shown || done} onClick={() => setStep(step + 1)}>{t.stepBack}</button>
        <button type="button" className={f.button} disabled={!shown} onClick={reset}>{t.restart}</button>
      </div>
      <div className={f.readout} aria-live="polite">
        {!shown && <p className={f.status}>{t.pressFirst}</p>}
        {shown && <span className={f.line}><b>{t.forwardDone}</b>{t.colon}L = {num(fwd.L)}</span>}
        {steps.slice(0, step).map((s, i) => <span key={i} className={f.line} style={i === step - 1 ? { color: 'var(--text)', fontWeight: 600 } : undefined}>
          {i + 1}. {s.rule}</span>)}
        {done && <p className={f.status} data-tone="ok">
          ∂L/∂x = {num(totals.dx)}{t.sep}∂L/∂y = {num(totals.dy)}{t.sep}∂L/∂z = {num(totals.dz)}
        </p>}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'graph-walker': () => <GraphWalker />,
};
