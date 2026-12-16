import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  LEAF_COUNT, MAZE_MAIN, MAZE_OTHER, clampLeaf, gameTrace, minText, rootText, searchTrace, stepText,
  type GameMethod, type Maze, type SearchKind,
} from './search-math';

// history/search's demos. bfs-dfs (step 1): breadth-first and depth-first search on a small maze, one node taken out a
// step, with the queue or the stack beside it. alphabeta (step 3): Mini-Max and αβ on a two-level tree, one leaf a step.

const chip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '2em', height: '2em', padding: '0 .4em',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 6, fontWeight: 700, color: 'var(--text)', background: 'var(--surface)',
};

// Where each node is drawn, as fractions of the width (x) and in rows (y). A is left of S and C left of A, so that "the
// left one first" is also what the eye sees.
const LAYOUT: Record<'main' | 'other', Record<string, [number, number]>> = {
  main: { S: [0.5, 0], A: [0.3, 1], B: [0.74, 1], C: [0.13, 2], D: [0.44, 2], G: [0.74, 2.9] },
  other: { S: [0.5, 0], A: [0.27, 1], B: [0.73, 1], C: [0.27, 2], E: [0.73, 2], D: [0.27, 3], G: [0.62, 3.8] },
};

function BfsDfs() {
  const [kind, setKind] = useState<SearchKind>('bfs');
  const [which, setWhich] = useState<'main' | 'other'>('main');
  const [step, setStep] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const maze: Maze = which === 'main' ? MAZE_MAIN : MAZE_OTHER;
  const states = searchTrace(maze, kind);
  const s = states[Math.min(step, states.length - 1)];
  const last = step >= states.length - 1;

  const rows = which === 'main' ? 2.9 : 3.8;
  const w = Math.max(260, Math.min(width, 460)), rowH = 64, pad = 26, h = Math.round(rows * rowH + 2 * pad);
  const P = (n: string) => { const [x, y] = LAYOUT[which][n]; return [pad + x * (w - 2 * pad), pad + y * rowH] as const; };
  const edges = maze.nodes.flatMap(a => maze.children[a].map(b => [a, b] as const));
  const onPath = (a: string, b: string) => !!s.path && s.path.some((n, i) => n === a && s.path![i + 1] === b);

  const choose = (k: SearchKind) => { setKind(k); setStep(0); };
  const frontierName = kind === 'bfs' ? 'キュー（左から取り出す）' : 'スタック（上から取り出す）';
  let status = '';
  if (s.found && s.path) status = `調べた順：${s.visited.join(', ')}／道：${s.path.join('→')}（${s.path.length - 1}手）`;
  else if (s.taken) status = stepText(maze, kind, s);
  else status = `最初は S だけが${kind === 'bfs' ? 'キュー' : 'スタック'}に入っています。`;

  return (
    <DemoCard title="迷路">
      <div className={f.row} role="group" aria-label="探索のしかた">
        <button type="button" className={f.button} aria-pressed={kind === 'bfs'} onClick={() => choose('bfs')}>幅優先</button>
        <button type="button" className={f.button} aria-pressed={kind === 'dfs'} onClick={() => choose('dfs')}>深さ優先</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`迷路。S がスタート、G がゴール。調べた順：${s.visited.join('、') || 'まだなし'}`}>
          {edges.map(([a, b]) => {
            const [x1, y1] = P(a), [x2, y2] = P(b), on = onPath(a, b);
            return <line key={a + b} x1={x1} y1={y1} x2={x2} y2={y2} className={on ? f.sOk : f.sMuted} strokeWidth={on ? 6 : 2} strokeLinecap="round" />;
          })}
          {maze.nodes.map(n => {
            const [x, y] = P(n), order = s.visited.indexOf(n), inFrontier = s.frontier.includes(n);
            return <g key={n}>
              <circle cx={x} cy={y} r={17} className={order >= 0 ? f.fAccent : f.fSoft} />
              <circle cx={x} cy={y} r={17} className={n === s.taken ? f.sText : inFrontier ? `${f.sAccent} ${f.dash}` : f.sLine} strokeWidth={n === s.taken ? 3 : 1.5} />
              <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={order >= 0 ? { fill: 'var(--surface)', fontWeight: 700 } : { fontWeight: 700 }}>{n}</text>
              {order >= 0 && <text x={x + 19} y={y - 13} className={f.tAccent}>{order + 1}</text>}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.status} data-tone={s.found ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div><b>{frontierName}</b>{s.frontier.length === 0 && '：空'}</div>
        {kind === 'bfs'
          ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>{s.frontier.map(n => <span key={n} style={chip}>{n}</span>)}</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, alignItems: 'flex-start' }}>
            {[...s.frontier].reverse().map((n, i) => <span key={n} style={chip}>{n}{i === 0 ? <small style={{ fontWeight: 400, marginLeft: 6, color: 'var(--muted)' }}>← 上</small> : null}</span>)}
          </div>}
        <div style={{ marginTop: 4 }}>塗った丸は調べたノード（数字は調べた順）、点線の丸は{kind === 'bfs' ? 'キュー' : 'スタック'}の中にあるノードです。</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(step + 1)}>1手進む</button>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(states.length - 1)}>最後まで</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>最初から</button>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={which === 'main'} onClick={() => { setWhich('main'); setStep(0); }}>最初の迷路</button>
        <button type="button" className={f.button} aria-pressed={which === 'other'} onClick={() => { setWhich('other'); setStep(0); }}>別の迷路</button>
      </div>
    </DemoCard>
  );
}

const NAMES = ['P', 'Q', 'R'];
const GAME_PRESETS: { label: string; leaves: number[] }[] = [
  { label: '最初の値', leaves: [3, 5, 2, 9, 6, 1] },
  { label: 'よい手が先', leaves: [6, 7, 2, 9, 1, 8] },
  { label: 'よい手が後', leaves: [1, 8, 2, 9, 6, 7] },
];

function AlphaBeta() {
  const [method, setMethod] = useState<GameMethod>('minimax');
  const [leaves, setLeaves] = useState<number[]>(GAME_PRESETS[0].leaves);
  const [step, setStep] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const states = gameTrace(leaves, method);
  const s = states[Math.min(step, states.length - 1)];
  const last = step >= states.length - 1;
  const ab = method === 'alphabeta';

  const w = Math.max(280, Math.min(width, 480)), h = 250;
  const leafX = (k: number) => w * (k + 0.5) / LEAF_COUNT;
  const minX = (m: number) => (leafX(2 * m) + leafX(2 * m + 1)) / 2;
  const rootY = 40, minY = 120, leafY = 200;

  const setLeaf = (k: number, v: number) => { const next = [...leaves]; next[k] = clampLeaf(v); setLeaves(next); setStep(0); };
  const load = (values: number[]) => { setLeaves(values); setStep(0); };
  const choose = (m: GameMethod) => { setMethod(m); setStep(0); };

  let status: string;
  if (s.rootDone) status = `根の値 ${s.root}・選ぶ手 ${NAMES[s.choice!]}・調べた末端 ${s.examined}/${LEAF_COUNT}`;
  else if (s.last === null) status = '左の末端から順に調べます。「1手進む」を押してください。';
  else {
    const m = s.active!;
    status = `${NAMES[m]} の末端 ${leaves[s.last]} を調べた。${NAMES[m]} ${minText(s, m)}`;
    if (s.cut !== null) status += `。α = ${s.alpha} ≥ β = ${s.beta} なので、${NAMES[s.cut]} の残りの末端は調べずに刈る`;
  }

  return (
    <DemoCard title="Mini-Max 法と αβ 法で、末端を左から調べる">
      <div className={f.row} role="group" aria-label="方法">
        <button type="button" className={f.button} aria-pressed={!ab} onClick={() => choose('minimax')}>Mini-Max 法</button>
        <button type="button" className={f.button} aria-pressed={ab} onClick={() => choose('alphabeta')}>αβ 法</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`ゲームの木。根は MAX、その下に MIN ノード P, Q, R。根 ${rootText(s)}`}>
          {[0, 1, 2].map(m => <g key={m}>
            <line x1={w / 2} y1={rootY} x2={minX(m)} y2={minY} className={s.rootDone && s.choice === m ? f.sOk : f.sMuted} strokeWidth={s.rootDone && s.choice === m ? 5 : 1.5} />
            {[0, 1].map(j => {
              const k = 2 * m + j;
              return <line key={k} x1={minX(m)} y1={minY} x2={leafX(k)} y2={leafY} className={`${f.sMuted} ${s.leaf[k] === 'pruned' ? f.dash : ''}`} strokeWidth={1.5} />;
            })}
          </g>)}
          {/* the root (MAX) */}
          <rect x={w / 2 - 34} y={rootY - 18} width={68} height={36} rx={6} className={f.fSoft} />
          <rect x={w / 2 - 34} y={rootY - 18} width={68} height={36} rx={6} className={s.rootDone ? f.sOk : f.sAccent} strokeWidth={2} />
          <text x={w / 2} y={rootY + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{rootText(s)}</text>
          <text x={w / 2 + 40} y={rootY - 4} className={f.tMuted}>MAX（根）</text>
          {ab && <text x={w / 2 + 40} y={rootY + 12} className={f.tAccent}>α = {s.alpha ?? '−∞'}</text>}
          {/* the MIN nodes */}
          {[0, 1, 2].map(m => {
            const x = minX(m), active = s.active === m && !s.rootDone;
            return <g key={m}>
              <circle cx={x} cy={minY} r={22} className={f.fSoft} />
              <circle cx={x} cy={minY} r={22} className={active ? f.sText : f.sAccent} strokeWidth={active ? 3 : 1.5} />
              <text x={x} y={minY + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{minText(s, m)}</text>
              <text x={x - 27} y={minY - 18} textAnchor="end" className={f.tText}>{NAMES[m]}</text>
              {/* β only while the MIN node's value is open (or the step that pruned it, where α ≥ β is the point) */}
              {ab && s.active === m && s.beta !== null && (!s.minDone[m] || s.minPruned[m]) && <text x={x} y={minY - 28} textAnchor="middle" className={f.tAccent}>β = {s.beta}</text>}
            </g>;
          })}
          <text x={4} y={minY + 5} className={f.tMuted}>MIN</text>
          {/* the leaves */}
          {leaves.map((v, k) => {
            const x = leafX(k), state = s.leaf[k], lit = s.last === k;
            return <g key={k} opacity={state === 'pruned' ? 0.45 : 1}>
              <rect x={x - 17} y={leafY - 17} width={34} height={34} rx={5}
                className={state === 'seen' ? f.fAccent : f.fSoft} />
              <rect x={x - 17} y={leafY - 17} width={34} height={34} rx={5}
                className={lit ? f.sText : state === 'pruned' ? `${f.sMuted} ${f.dash}` : f.sLine} strokeWidth={lit ? 3 : 1.5} />
              <text x={x} y={leafY + 5} textAnchor="middle" className={f.tText}
                style={state === 'seen' ? { fill: 'var(--surface)', fontWeight: 700 } : { fontWeight: 700 }}>{v}</text>
              {state === 'pruned' && <text x={x} y={leafY + 34} textAnchor="middle" className={f.tMuted}>✂ 刈った</text>}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.status} data-tone={s.rootDone ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(step + 1)}>1手進む</button>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(states.length - 1)}>最後まで</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>最初から</button>
      </div>
      <div className={f.readout}>
        {ab ? 'α は根が確保できる値の下限、β は調べ中の MIN ノードの上限です。α ≥ β になったら、その MIN ノードの残りは根の値を変えられません。'
          : 'MIN ノードは子の最小、根（MAX）は子の最大をとります。'}
      </div>
      <div className={`${f.row} ${f.strip}`}>
        {GAME_PRESETS.map(p => <button key={p.label} type="button" className={f.button}
          aria-pressed={p.leaves.every((v, i) => v === leaves[i])} onClick={() => load(p.leaves)}>{p.label}</button>)}
      </div>
      <details className={f.more}>
        <summary>末端の値を変える（0〜9）</summary>
        <div style={{ display: 'grid', gap: '.4rem' }}>
          {[0, 1, 2].map(m => <div key={m} style={{ display: 'flex', alignItems: 'center', gap: '.3rem', flexWrap: 'wrap' }}>
            <b style={{ width: '1.4em' }}>{NAMES[m]}</b>
            {[0, 1].map(j => {
              const k = 2 * m + j;
              return <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '.2rem', marginRight: '.4rem' }}>
                <button type="button" className={f.button} aria-label={`${NAMES[m]} の${j + 1}つ目の末端を 1 減らす`} disabled={leaves[k] <= 0} onClick={() => setLeaf(k, leaves[k] - 1)}>−</button>
                <output style={{ minWidth: '1.4em', textAlign: 'center', fontWeight: 700 }}>{leaves[k]}</output>
                <button type="button" className={f.button} aria-label={`${NAMES[m]} の${j + 1}つ目の末端を 1 増やす`} disabled={leaves[k] >= 9} onClick={() => setLeaf(k, leaves[k] + 1)}>＋</button>
              </span>;
            })}
          </div>)}
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'bfs-dfs': () => <BfsDfs />,
  'alphabeta': () => <AlphaBeta />,
};
