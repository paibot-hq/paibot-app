// The runs of the graph demos (./graph-algorithms.tsx). Neighbours are always taken in the order of the alphabet.

export type Edge = readonly [string, string];
export type Weighted = readonly [string, string, number];
export const neighbours = (edges: readonly (Edge | Weighted)[], id: string) =>
  edges.flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []).sort();
export const same = (e: readonly [string, string, ...unknown[]], a: string, b: string) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a);

// -- breadth first and depth first ----------------------------------------------------------------------------------------------

export const TOWN: { nodes: readonly { id: string; x: number; y: number }[]; edges: readonly Edge[] } = {
  nodes: [{ id: 'A', x: 0.5, y: 0 }, { id: 'B', x: 0.22, y: 0.5 }, { id: 'C', x: 0.78, y: 0.5 }, { id: 'D', x: 0, y: 1 }, { id: 'E', x: 0.34, y: 1 }, { id: 'F', x: 0.66, y: 1 }, { id: 'G', x: 1, y: 1 }],
  edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'F'], ['C', 'G'], ['E', 'F']],
};

export interface SearchState {
  event: 'start' | 'visit' | 'back' | 'end';
  now: string | null;
  order: readonly string[];
  // The queue (breadth first), or the way from the start to where we are (depth first).
  waiting: readonly string[];
  added: readonly string[];
  // How each was first reached, and in how many edges.
  from: Readonly<Record<string, string>>;
  steps: Readonly<Record<string, number>>;
}

export function breadthFirst(edges: readonly Edge[], start: string): SearchState[] {
  const from: Record<string, string> = {}, steps: Record<string, number> = { [start]: 0 }, order: string[] = [];
  let queue = [start];
  const states: SearchState[] = [{ event: 'start', now: null, order: [], waiting: queue, added: [start], from: {}, steps: { ...steps } }];
  while (queue.length) {
    const [now, ...rest] = queue;
    order.push(now);
    const added = neighbours(edges, now).filter(next => steps[next] === undefined);
    for (const next of added) { steps[next] = steps[now] + 1; from[next] = now; }
    queue = [...rest, ...added];
    states.push({ event: queue.length ? 'visit' : 'end', now, order: [...order], waiting: queue, added, from: { ...from }, steps: { ...steps } });
  }
  return states;
}

export function depthFirst(edges: readonly Edge[], start: string): SearchState[] {
  const from: Record<string, string> = {}, steps: Record<string, number> = { [start]: 0 }, order: string[] = [], path: string[] = [];
  const states: SearchState[] = [{ event: 'start', now: null, order: [], waiting: [], added: [], from: {}, steps: {} }];
  const push = (event: SearchState['event'], now: string) => states.push({ event, now, order: [...order], waiting: [...path], added: [], from: { ...from }, steps: { ...steps } });
  const visit = (now: string) => {
    order.push(now); path.push(now);
    push('visit', now);
    for (const next of neighbours(edges, now)) if (steps[next] === undefined) {
      from[next] = now; steps[next] = steps[now] + 1;
      visit(next);
      path.pop();
      push('back', now);
    }
  };
  visit(start);
  states[states.length - 1].event = 'end';
  return states;
}

// -- the shortest ways and the cheapest tree -----------------------------------------------------------------------------------------

export const LINES: { nodes: readonly { id: string; x: number; y: number }[]; edges: readonly Weighted[] } = {
  nodes: [{ id: 'A', x: 0, y: 0.5 }, { id: 'B', x: 0.3, y: 0 }, { id: 'C', x: 0.3, y: 1 }, { id: 'D', x: 0.7, y: 0 }, { id: 'E', x: 0.7, y: 1 }, { id: 'F', x: 1, y: 0.5 }],
  edges: [['A', 'B', 7], ['A', 'C', 3], ['B', 'C', 2], ['B', 'D', 4], ['C', 'D', 10], ['C', 'E', 7], ['D', 'E', 3], ['D', 'F', 8], ['E', 'F', 9]],
};
const weight = (edges: readonly Weighted[], a: string, b: string) => edges.find(edge => same(edge, a, b))![2];

export interface DijkstraState {
  now: string | null; fixed: readonly string[];
  dist: Readonly<Record<string, number>>; from: Readonly<Record<string, string>>;
  // What fixing `now` changed: before is null for a vertex reached for the first time; `kept` when the way through now is no shorter.
  looked: readonly { to: string; before: number | null; through: number; kept: boolean }[];
}
export function dijkstraRun(edges: readonly Weighted[], ids: readonly string[], start: string): DijkstraState[] {
  const dist: Record<string, number> = { [start]: 0 }, from: Record<string, string> = {}, fixed: string[] = [];
  const states: DijkstraState[] = [{ now: null, fixed: [], dist: { ...dist }, from: {}, looked: [] }];
  while (true) {
    const open = ids.filter(id => dist[id] !== undefined && !fixed.includes(id));
    if (open.length === 0) return states;
    const now = open.reduce((a, b) => dist[b] < dist[a] ? b : a);
    fixed.push(now);
    const looked = neighbours(edges, now).filter(to => !fixed.includes(to)).map(to => {
      const before = dist[to] ?? null, through = dist[now] + weight(edges, now, to), kept = before !== null && before <= through;
      if (!kept) { dist[to] = through; from[to] = now; }
      return { to, before, through, kept };
    });
    states.push({ now, fixed: [...fixed], dist: { ...dist }, from: { ...from }, looked });
  }
}
export function wayTo(from: Readonly<Record<string, string>>, to: string): string[] {
  const way = [to];
  while (from[way[0]]) way.unshift(from[way[0]]);
  return way;
}

export interface KruskalState { edge: Weighted | null; taken: readonly Weighted[]; dropped: readonly Weighted[]; accept: boolean; total: number }
export function kruskalRun(edges: readonly Weighted[], ids: readonly string[]): KruskalState[] {
  const group: Record<string, string> = Object.fromEntries(ids.map(id => [id, id]));
  const taken: Weighted[] = [], dropped: Weighted[] = [];
  let total = 0;
  const states: KruskalState[] = [{ edge: null, taken: [], dropped: [], accept: false, total }];
  for (const edge of [...edges].sort((a, b) => a[2] - b[2])) {
    const [a, b, w] = edge, accept = group[a] !== group[b];
    if (accept) {
      const old = group[b], into = group[a];
      for (const id of ids) if (group[id] === old) group[id] = into;
      taken.push(edge); total += w;
    } else dropped.push(edge);
    states.push({ edge, taken: [...taken], dropped: [...dropped], accept, total });
    if (taken.length === ids.length - 1) break;
  }
  return states;
}
// The way between two vertices along a tree's edges, and its length.
export function alongTree(tree: readonly Weighted[], a: string, b: string): { way: string[]; length: number } {
  const last = breadthFirst(tree.map(([x, y]) => [x, y] as const), a).at(-1)!, way = wayTo(last.from, b);
  return { way, length: way.slice(1).reduce((sum, id, k) => sum + weight(tree, way[k], id), 0) };
}
