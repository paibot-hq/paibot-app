import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, GraphView, MiniTable, PlayerButtons, Segments, Status, usePlayer, type GraphEdge, type GraphNode, type Tone } from '../kit';
import { LINES, TOWN, alongTree, breadthFirst, depthFirst, dijkstraRun, kruskalRun, same, wayTo } from './graph-algorithms-math';

// algorithms/graph-algorithms's demos. search (step 2): the same town walked breadth first (a queue) and depth first (the way back).
// weighted (step 4): Dijkstra's shortest times from A, and the cheapest edges that join every station (Kruskal), on the same lines.

const treeEdge = (from: Readonly<Record<string, string>>, a: string, b: string) => from[a] === b || from[b] === a;

function Search() {
  const [method, setMethod] = useState<'bfs' | 'dfs'>('bfs');
  const states = useMemo(() => (method === 'bfs' ? breadthFirst : depthFirst)(TOWN.edges, 'A'), [method]);
  const player = usePlayer(states.length, method), s = states[player.at], bfs = method === 'bfs';
  const nodes: GraphNode[] = TOWN.nodes.map(node => {
    const seen = s.steps[node.id] !== undefined, visited = s.order.includes(node.id), top = node.y === 0;
    return { ...node, tone: node.id === s.now ? 'now' : visited ? 'on' : bfs && seen ? 'ok' : undefined, badge: bfs && seen ? `${s.steps[node.id]}` : undefined, badgeAt: top ? 'right' : node.x < 0.5 ? 'left' : 'right' };
  });
  const edges: GraphEdge[] = TOWN.edges.map(([a, b]) => {
    const way = !bfs && s.waiting.some((id, k) => k > 0 && ((id === a && s.waiting[k - 1] === b) || (id === b && s.waiting[k - 1] === a)));
    return { from: a, to: b, tone: way || (bfs && treeEdge(s.from, a, b)) ? 'on' : undefined };
  });
  const before = states[Math.max(0, player.at - 1)].now;
  const status = s.event === 'start' ? (bfs ? '出発点の A を待ち行列に入れました。先頭から1つずつ取り出します。' : 'A から出発します。行ける所があるかぎり、先へ進みます。')
    : bfs ? `${s.now} を取り出しました。${s.added.length ? `まだ入れていない隣の ${s.added.join('、')} を後ろに並べます。` : '隣はもう全部入れてあります。'}${s.event === 'end' ? '待ち行列が空になったので終わりです。数字は A からの辺の数です。' : ''}`
      : s.event === 'visit' ? `${s.now} に初めて来ました。${s.order.length > 1 ? 'さらに先へ進めるか調べます。' : ''}`
        : s.event === 'back' ? `${before} からはもう先へ行けません。${s.now} へ戻ります。` : `${before} から A まで戻りました。行っていない隣はもう無いので、終わりです。`;
  return <DemoCard title="同じ町を、2つの歩き方で">
    <Segments label="歩き方" value={method} onChange={setMethod} options={[{ value: 'bfs', label: '近い順に広げる' }, { value: 'dfs', label: '奥まで進む' }]} />
    <GraphView label="7つの地点と道" nodes={nodes} edges={edges} height={210} />
    <Cells label={bfs ? '待ち行列（左が先頭）' : 'いま歩いている道（右端が現在地）'} from={null} cells={s.waiting.map((id, k) => ({ text: id, tone: bfs && s.added.includes(id) ? 'ok' : !bfs && k === s.waiting.length - 1 ? 'now' : undefined }))} />
    <Cells label="訪れた順" from={null} empty="まだありません" cells={s.order.map(id => ({ text: id, tone: id === s.now ? 'now' : undefined }))} />
    <Status tone={s.event === 'end' ? 'ok' : s.event === 'back' ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

const IDS = LINES.nodes.map(node => node.id);
// A little inside the figure, so that the times above and below the stations fit.
const placed = LINES.nodes.map(node => ({ ...node, y: 0.1 + node.y * 0.8, badgeAt: node.y === 1 ? 'below' as const : 'above' as const }));

function Shortest() {
  const states = useMemo(() => dijkstraRun(LINES.edges, IDS, 'A'), []);
  const [goal, setGoal] = useState('F');
  const player = usePlayer(states.length), s = states[player.at], last = player.last;
  const way = last ? wayTo(s.from, goal) : [];
  const nodes: GraphNode[] = placed.map(node => ({ ...node, badge: s.dist[node.id] === undefined ? '?' : `${s.dist[node.id]}分`,
    tone: last ? (way.includes(node.id) ? 'ok' : undefined) : node.id === s.now ? 'now' : s.fixed.includes(node.id) ? 'on' : undefined }));
  const onWay = (a: string, b: string) => way.some((id, k) => k > 0 && ((id === a && way[k - 1] === b) || (id === b && way[k - 1] === a)));
  const edges: GraphEdge[] = LINES.edges.map(([a, b, w]) => {
    const tone: Tone | undefined = last ? (onWay(a, b) ? 'ok' : undefined) : s.now && (a === s.now || b === s.now) && s.looked.some(look => look.to === a || look.to === b) ? 'now' : treeEdge(s.from, a, b) ? 'on' : undefined;
    return { from: a, to: b, label: `${w}`, tone };
  });
  const text = s.now === null ? '出発駅の A だけが0分で、ほかの駅はまだ分かりません。'
    : last ? `全部の駅が確定しました。A から ${goal} までは ${way.join('→')} で ${s.dist[goal]}分です。`
      : `${s.now} を ${s.dist[s.now]}分で確定。${s.looked.map(({ to, before, through, kept }) => before === null ? `${to} は${through}分` : kept ? `${to} は${before}分のまま（${s.now} を通ると${through}分）` : `${to} は${before}分から${through}分に短縮`).join('、')}${s.looked.length ? '。' : ''}`;
  return <>
    <GraphView label="6つの駅と所要時間" nodes={nodes} edges={edges} height={256} />
    <MiniTable label="駅ごとの最短の時間" head={['駅', ...IDS]} tone={(_, c) => c === 0 ? undefined : IDS[c - 1] === s.now ? 'now' : s.fixed.includes(IDS[c - 1]) ? 'on' : undefined}
      rows={[['時間', ...IDS.map(id => s.dist[id] ?? '−')], ['直前', ...IDS.map(id => s.from[id] ?? '−')]]} />
    <Status tone={last ? 'ok' : undefined}>{text}</Status>
    <PlayerButtons player={player} unit="駅" />
    {last && <Segments label="行き先" value={goal} onChange={setGoal} options={['D', 'E', 'F'].map(value => ({ value, label: `${value}へ` }))} />}
  </>;
}

function Cheapest() {
  const states = useMemo(() => kruskalRun(LINES.edges, IDS), []);
  const player = usePlayer(states.length), s = states[player.at];
  const joined = new Set(s.taken.flatMap(([a, b]) => [a, b]));
  const edges: GraphEdge[] = LINES.edges.map(([a, b, w]) => {
    const now = s.edge !== null && same(s.edge, a, b);
    return { from: a, to: b, label: `${w}`, tone: s.taken.some(edge => same(edge, a, b)) ? 'ok' : now ? 'bad' : undefined };
  });
  const sorted = [...LINES.edges].sort((a, b) => a[2] - b[2]), tree = alongTree(s.taken, 'A', player.last ? 'E' : 'A');
  const name = s.edge ? `${s.edge[0]}–${s.edge[1]}（${s.edge[2]}）` : '';
  const text = s.edge === null ? '数の小さい辺から順に、使うかどうかを決めます。'
    : !s.accept ? `${name}は使いません。両端がもうつながっていて、輪ができるからです。`
      : player.last ? `${name}で6駅が全部つながりました。5本で合計${s.total}です。A から E は木の上だと${tree.length}で、最短の10とは違います。` : `${name}を使います。別々だった2つのかたまりがつながります。`;
  return <>
    <GraphView label="6つの駅をつなぐ辺" nodes={LINES.nodes.map(node => ({ ...node, tone: joined.has(node.id) ? 'ok' : undefined }))} edges={edges} height={210} />
    <Cells label="小さい順に並べた辺" from={null} cells={sorted.map(edge => ({ text: `${edge[0]}–${edge[1]}`, mark: `${edge[2]}`,
      tone: s.taken.includes(edge) ? 'ok' : s.edge === edge ? 'bad' : s.dropped.includes(edge) ? 'dim' : undefined }))} />
    <Status tone={player.last ? 'ok' : s.edge && !s.accept ? 'warn' : undefined}>{text}</Status>
    <PlayerButtons player={player} unit="本" />
  </>;
}

function WeightedLines() {
  const [mode, setMode] = useState<'path' | 'tree'>('path');
  return <DemoCard title="数の付いた路線図">
    <Segments label="求めるもの" value={mode} onChange={setMode} options={[{ value: 'path', label: 'A からの最短' }, { value: 'tree', label: '全部をつなぐ' }]} />
    {mode === 'path' ? <Shortest /> : <Cheapest />}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'search': Search,
  'weighted': WeightedLines,
};
