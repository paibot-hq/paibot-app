import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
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

const MAZE_JA = {
  frontier: (kind: SearchKind): string => (kind === 'bfs' ? 'キュー（左から取り出す）' : 'スタック（上から取り出す）'),
  found: (visited: string[], path: string[]) => `調べた順：${visited.join(', ')}／道：${path.join('→')}（${path.length - 1}手）`,
  start: (kind: SearchKind) => `最初は S だけが${kind === 'bfs' ? 'キュー' : 'スタック'}に入っています。`,
  title: '迷路', method: '探索のしかた', bfs: '幅優先', dfs: '深さ優先',
  picture: (visited: string[]) => `迷路。S がスタート、G がゴール。調べた順：${visited.join('、') || 'まだなし'}`,
  empty: '：空', top: '← 上',
  legend: (kind: SearchKind) => `塗った丸は調べたノード（数字は調べた順）、点線の丸は${kind === 'bfs' ? 'キュー' : 'スタック'}の中にあるノードです。`,
  next: '1手進む', end: '最後まで', reset: '最初から', first: '最初の迷路', other: '別の迷路',
};
const MAZE_T: Record<Lang, typeof MAZE_JA> = {
  ja: MAZE_JA,
  en: {
    frontier: kind => (kind === 'bfs' ? 'Queue (taken out from the left)' : 'Stack (taken out from the top)'),
    found: (visited, path) => `Order checked: ${visited.join(', ')} / route: ${path.join('→')} (${path.length - 1} move${path.length === 2 ? '' : 's'})`,
    start: kind => `At first, only S is in the ${kind === 'bfs' ? 'queue' : 'stack'}.`,
    title: 'Maze', method: 'How to search', bfs: 'Breadth-first', dfs: 'Depth-first',
    picture: visited => `Maze. S is the start, G is the goal. Order checked: ${visited.join(', ') || 'none yet'}`,
    empty: ': empty', top: '← top',
    legend: kind => `Filled circles are checked nodes (the number is the order checked); dashed circles are nodes in the ${kind === 'bfs' ? 'queue' : 'stack'}.`,
    next: 'Next step', end: 'To the end', reset: 'From the start', first: 'First maze', other: 'Another maze',
  },
  zh: {
    frontier: kind => (kind === 'bfs' ? '队列（从左边取出）' : '栈（从上面取出）'),
    found: (visited, path) => `检查顺序：${visited.join(', ')}／路线：${path.join('→')}（${path.length - 1} 步）`,
    start: kind => `一开始只有 S 在${kind === 'bfs' ? '队列' : '栈'}里。`,
    title: '迷宫', method: '搜索方式', bfs: '广度优先', dfs: '深度优先',
    picture: visited => `迷宫。S 是起点，G 是终点。检查顺序：${visited.join('、') || '还没有'}`,
    empty: '：空', top: '← 顶部',
    legend: kind => `涂色的圆是已检查的节点（数字是检查顺序），虚线的圆是${kind === 'bfs' ? '队列' : '栈'}里的节点。`,
    next: '前进一步', end: '直到最后', reset: '从头开始', first: '第一个迷宫', other: '另一个迷宫',
  },
};

function BfsDfs() {
  const lang = useLang(), t = MAZE_T[lang];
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
  const frontierName = t.frontier(kind);
  let status = '';
  if (s.found && s.path) status = t.found(s.visited, s.path);
  else if (s.taken) status = stepText(maze, kind, s, lang);
  else status = t.start(kind);

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.method}>
        <button type="button" className={f.button} aria-pressed={kind === 'bfs'} onClick={() => choose('bfs')}>{t.bfs}</button>
        <button type="button" className={f.button} aria-pressed={kind === 'dfs'} onClick={() => choose('dfs')}>{t.dfs}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.picture(s.visited)}>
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
        <div><b>{frontierName}</b>{s.frontier.length === 0 && t.empty}</div>
        {kind === 'bfs'
          ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>{s.frontier.map(n => <span key={n} style={chip}>{n}</span>)}</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, alignItems: 'flex-start' }}>
            {[...s.frontier].reverse().map((n, i) => <span key={n} style={chip}>{n}{i === 0 ? <small style={{ fontWeight: 400, marginLeft: 6, color: 'var(--muted)' }}>{t.top}</small> : null}</span>)}
          </div>}
        <div style={{ marginTop: 4 }}>{t.legend(kind)}</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(step + 1)}>{t.next}</button>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(states.length - 1)}>{t.end}</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>{t.reset}</button>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={which === 'main'} onClick={() => { setWhich('main'); setStep(0); }}>{t.first}</button>
        <button type="button" className={f.button} aria-pressed={which === 'other'} onClick={() => { setWhich('other'); setStep(0); }}>{t.other}</button>
      </div>
    </DemoCard>
  );
}

const NAMES = ['P', 'Q', 'R'];
const GAME_PRESETS: { label: Record<Lang, string>; leaves: number[] }[] = [
  { label: { ja: '最初の値', en: 'Starting values', zh: '初始值' }, leaves: [3, 5, 2, 9, 6, 1] },
  { label: { ja: 'よい手が先', en: 'Good move first', zh: '好的走法在前' }, leaves: [6, 7, 2, 9, 1, 8] },
  { label: { ja: 'よい手が後', en: 'Good move last', zh: '好的走法在后' }, leaves: [1, 8, 2, 9, 6, 7] },
];

const GAME_JA = {
  done: (root: number, choice: string, examined: number, count: number) => `根の値 ${root}・選ぶ手 ${choice}・調べた末端 ${examined}/${count}`,
  start: '左の末端から順に調べます。「1手進む」を押してください。',
  looked: (name: string, leaf: number, known: string) => `${name} の末端 ${leaf} を調べた。${name} ${known}`,
  cut: (alpha: number | null, beta: number | null, name: string) => `。α = ${alpha} ≥ β = ${beta} なので、${name} の残りの末端は調べずに刈る`,
  title: 'Mini-Max 法と αβ 法で、末端を左から調べる', method: '方法', minimax: 'Mini-Max 法', alphabeta: 'αβ 法',
  picture: (root: string) => `ゲームの木。根は MAX、その下に MIN ノード P, Q, R。根 ${root}`,
  rootLabel: 'MAX（根）', pruned: '✂ 刈った', next: '1手進む', end: '最後まで', reset: '最初から',
  abNote: 'α は根が確保できる値の下限、β は調べ中の MIN ノードの上限です。α ≥ β になったら、その MIN ノードの残りは根の値を変えられません。',
  mmNote: 'MIN ノードは子の最小、根（MAX）は子の最大をとります。',
  edit: '末端の値を変える（0〜9）', plus: '＋',
  less: (name: string, j: number) => `${name} の${j}つ目の末端を 1 減らす`,
  more: (name: string, j: number) => `${name} の${j}つ目の末端を 1 増やす`,
};
const GAME_T: Record<Lang, typeof GAME_JA> = {
  ja: GAME_JA,
  en: {
    done: (root, choice, examined, count) => `Root value ${root} · move chosen ${choice} · leaves checked ${examined}/${count}`,
    start: 'Leaves are checked from the left. Press "Next step".',
    looked: (name, leaf, known) => `Checked ${name}'s leaf ${leaf}. ${name} ${known}`,
    cut: (alpha, beta, name) => `. α = ${alpha} ≥ β = ${beta}, so ${name}'s remaining leaves are pruned without being checked`,
    title: 'Check the leaves from the left with Mini-Max and alpha-beta', method: 'Method', minimax: 'Mini-Max', alphabeta: 'Alpha-beta',
    picture: root => `Game tree. The root is MAX, with MIN nodes P, Q, R below it. Root ${root}`,
    rootLabel: 'MAX (root)', pruned: '✂ pruned', next: 'Next step', end: 'To the end', reset: 'From the start',
    abNote: 'α is the lower bound of what the root can secure; β is the upper bound of the MIN node being checked. Once α ≥ β, the rest of that MIN node can\'t change the root\'s value.',
    mmNote: 'A MIN node takes the smallest of its children, and the root (MAX) the largest.',
    edit: 'Change the leaf values (0–9)', plus: '+',
    less: (name, j) => `Decrease ${name}'s leaf ${j} by 1`,
    more: (name, j) => `Increase ${name}'s leaf ${j} by 1`,
  },
  zh: {
    done: (root, choice, examined, count) => `根的值 ${root} · 选择的走法 ${choice} · 检查的末端 ${examined}/${count}`,
    start: '从左边的末端开始依次检查。请按“前进一步”。',
    looked: (name, leaf, known) => `检查了 ${name} 的末端 ${leaf}。${name} ${known}`,
    cut: (alpha, beta, name) => `。因为 α = ${alpha} ≥ β = ${beta}，所以 ${name} 剩下的末端不检查，直接剪掉`,
    title: '用 Mini-Max 法和 αβ 法，从左边检查末端', method: '方法', minimax: 'Mini-Max 法', alphabeta: 'αβ 法',
    picture: root => `博弈树。根是 MAX，下面是 MIN 节点 P, Q, R。根 ${root}`,
    rootLabel: 'MAX（根）', pruned: '✂ 已剪掉', next: '前进一步', end: '直到最后', reset: '从头开始',
    abNote: 'α 是根能确保的值的下限，β 是正在检查的 MIN 节点的上限。一旦 α ≥ β，这个 MIN 节点剩下的部分就无法改变根的值。',
    mmNote: 'MIN 节点取子节点的最小值，根（MAX）取子节点的最大值。',
    edit: '修改末端的值（0～9）', plus: '＋',
    less: (name, j) => `把 ${name} 的第 ${j} 个末端减 1`,
    more: (name, j) => `把 ${name} 的第 ${j} 个末端加 1`,
  },
};

function AlphaBeta() {
  const lang = useLang(), t = GAME_T[lang];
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
  if (s.rootDone) status = t.done(s.root!, NAMES[s.choice!], s.examined, LEAF_COUNT);
  else if (s.last === null) status = t.start;
  else {
    const m = s.active!;
    status = t.looked(NAMES[m], leaves[s.last], minText(s, m));
    if (s.cut !== null) status += t.cut(s.alpha, s.beta, NAMES[s.cut]);
  }

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.method}>
        <button type="button" className={f.button} aria-pressed={!ab} onClick={() => choose('minimax')}>{t.minimax}</button>
        <button type="button" className={f.button} aria-pressed={ab} onClick={() => choose('alphabeta')}>{t.alphabeta}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.picture(rootText(s))}>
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
          <text x={w / 2 + 40} y={rootY - 4} className={f.tMuted}>{t.rootLabel}</text>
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
              {state === 'pruned' && <text x={x} y={leafY + 34} textAnchor="middle" className={f.tMuted}>{t.pruned}</text>}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.status} data-tone={s.rootDone ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(step + 1)}>{t.next}</button>
        <button type="button" className={f.button} disabled={last} onClick={() => setStep(states.length - 1)}>{t.end}</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>{t.reset}</button>
      </div>
      <div className={f.readout}>
        {ab ? t.abNote : t.mmNote}
      </div>
      <div className={`${f.row} ${f.strip}`}>
        {GAME_PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button}
          aria-pressed={p.leaves.every((v, i) => v === leaves[i])} onClick={() => load(p.leaves)}>{p.label[lang]}</button>)}
      </div>
      <details className={f.more}>
        <summary>{t.edit}</summary>
        <div style={{ display: 'grid', gap: '.4rem' }}>
          {[0, 1, 2].map(m => <div key={m} style={{ display: 'flex', alignItems: 'center', gap: '.3rem', flexWrap: 'wrap' }}>
            <b style={{ width: '1.4em' }}>{NAMES[m]}</b>
            {[0, 1].map(j => {
              const k = 2 * m + j;
              return <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '.2rem', marginRight: '.4rem' }}>
                <button type="button" className={f.button} aria-label={t.less(NAMES[m], j + 1)} disabled={leaves[k] <= 0} onClick={() => setLeaf(k, leaves[k] - 1)}>−</button>
                <output style={{ minWidth: '1.4em', textAlign: 'center', fontWeight: 700 }}>{leaves[k]}</output>
                <button type="button" className={f.button} aria-label={t.more(NAMES[m], j + 1)} disabled={leaves[k] >= 9} onClick={() => setLeaf(k, leaves[k] + 1)}>{t.plus}</button>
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
