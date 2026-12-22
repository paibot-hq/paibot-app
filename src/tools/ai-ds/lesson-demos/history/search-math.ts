// The steps behind history/search's demos (./search.tsx), apart so that the tests can check them (../../search-demo.test.mjs).

import type { Lang } from '../lang';

// --- bfs-dfs: breadth-first and depth-first search on a small maze -------------------------------------------------------

export interface Maze {
  nodes: readonly string[];
  // The children of each node, in the order they are written (and looked at: the left one first).
  children: Readonly<Record<string, readonly string[]>>;
  start: string;
  goal: string;
}

// The maze of the lesson: S-A, S-B, A-C, A-D, B-G, C-G.
export const MAZE_MAIN: Maze = {
  nodes: ['S', 'A', 'B', 'C', 'D', 'G'],
  children: { S: ['A', 'B'], A: ['C', 'D'], B: ['G'], C: ['G'], D: [], G: [] },
  start: 'S',
  goal: 'G',
};

// The other maze: S-A, S-B, A-C, C-D, D-G, B-E, E-G.
export const MAZE_OTHER: Maze = {
  nodes: ['S', 'A', 'B', 'C', 'D', 'E', 'G'],
  children: { S: ['A', 'B'], A: ['C'], B: ['E'], C: ['D'], D: ['G'], E: ['G'], G: [] },
  start: 'S',
  goal: 'G',
};

export type SearchKind = 'bfs' | 'dfs';

export interface SearchState {
  visited: string[]; // taken out, in order (their numbers are index + 1)
  frontier: string[]; // the queue (taken from the left) or the stack (taken from the end, its top)
  parent: Record<string, string>; // who put each node in the queue or on the stack
  taken: string | null; // the node taken out by the last step
  added: string[]; // the children the last step put in, in the order written (none if all were already in or taken out)
  found: boolean;
  path: string[] | null; // start → goal once found
}

// Every state from the start (nothing taken out yet, the start in the queue or on the stack) to the goal taken out, or
// the queue or stack run empty. A node already in the queue or stack, or already taken out, is not put in again.
export function searchTrace(maze: Maze, kind: SearchKind): SearchState[] {
  const states: SearchState[] = [];
  let state: SearchState = { visited: [], frontier: [maze.start], parent: {}, taken: null, added: [], found: false, path: null };
  states.push(state);
  while (state.frontier.length > 0 && !state.found) {
    const frontier = [...state.frontier];
    const node = kind === 'bfs' ? frontier.shift()! : frontier.pop()!;
    const visited = [...state.visited, node];
    const parent = { ...state.parent };
    let found = false, path: string[] | null = null, added: string[] = [];
    if (node === maze.goal) {
      found = true;
      path = [node];
      while (parent[path[0]]) path.unshift(parent[path[0]]);
    } else {
      const fresh = (maze.children[node] ?? []).filter(c => !visited.includes(c) && !frontier.includes(c));
      for (const c of fresh) parent[c] = node;
      added = fresh;
      // The stack gets them in reverse, so that the first-written child is on top.
      frontier.push(...(kind === 'bfs' ? fresh : [...fresh].reverse()));
    }
    state = { visited, frontier, parent, taken: node, added, found, path };
    states.push(state);
  }
  return states;
}

const STEP_TEXT = {
  ja: {
    taken: (node: string, n: number) => `${node} を取り出して調べました（${n} 番目）。`,
    deadEnd: '子はありません（行き止まり）。',
    added: (kids: string[], kind: SearchKind) => `子 ${kids.join(', ')} を${kind === 'bfs' ? 'キューの右に入れました' : 'スタックに積みました'}。`,
    inside: (kids: string[], kind: SearchKind) => `子 ${kids.join(', ')} はもう${kind === 'bfs' ? 'キュー' : 'スタック'}に入っているので、入れません。`,
    done: (kids: string[]) => `子 ${kids.join(', ')} はもう調べたので、入れません。`,
  },
  en: {
    taken: (node: string, n: number) => `Took out ${node} and checked it (#${n}). `,
    deadEnd: 'It has no children (dead end).',
    added: (kids: string[], kind: SearchKind) => `${kids.length === 1 ? 'Child' : 'Children'} ${kids.join(', ')} ${kind === 'bfs' ? 'went in at the right end of the queue' : `went onto the stack`}. `,
    inside: (kids: string[], kind: SearchKind) => kids.length === 1
      ? `Child ${kids[0]} is already in the ${kind === 'bfs' ? 'queue' : 'stack'}, so it isn't put in. `
      : `Children ${kids.join(', ')} are already in the ${kind === 'bfs' ? 'queue' : 'stack'}, so they aren't put in. `,
    done: (kids: string[]) => kids.length === 1 ? `Child ${kids[0]} was already checked, so it isn't put in. ` : `Children ${kids.join(', ')} were already checked, so they aren't put in. `,
  },
  zh: {
    taken: (node: string, n: number) => `取出 ${node} 进行了检查（第 ${n} 个）。`,
    deadEnd: '没有子节点（死路）。',
    added: (kids: string[], kind: SearchKind) => `把子节点 ${kids.join(', ')} ${kind === 'bfs' ? '放进了队列的右端' : '压入了栈'}。`,
    inside: (kids: string[], kind: SearchKind) => `子节点 ${kids.join(', ')} 已经在${kind === 'bfs' ? '队列' : '栈'}里了，所以不放入。`,
    done: (kids: string[]) => `子节点 ${kids.join(', ')} 已经检查过了，所以不放入。`,
  },
} satisfies Record<Lang, Record<'taken' | 'deadEnd' | 'added' | 'inside' | 'done', unknown>>;

// What the last step did, in words: the node taken out, then which of its children went in and which did not (already
// in the queue or stack, or already taken out). Before the first step and after the goal it is not used.
export function stepText(maze: Maze, kind: SearchKind, s: SearchState, lang: Lang = 'ja'): string {
  if (!s.taken) return '';
  const t = STEP_TEXT[lang];
  const kids = maze.children[s.taken] ?? [];
  let text = t.taken(s.taken, s.visited.length);
  if (kids.length === 0) return text + t.deadEnd;
  if (s.added.length) text += t.added(s.added, kind);
  const skipped = kids.filter(c => !s.added.includes(c));
  const inside = skipped.filter(c => s.frontier.includes(c)), done = skipped.filter(c => !s.frontier.includes(c));
  if (inside.length) text += t.inside(inside, kind);
  if (done.length) text += t.done(done);
  return text.trimEnd();
}

// --- alphabeta: Mini-Max and αβ on a root (MAX) over three MIN nodes of two leaves each ----------------------------------

export type GameMethod = 'minimax' | 'alphabeta';
export type LeafState = 'unseen' | 'seen' | 'pruned';

export interface GameState {
  leaf: LeafState[]; // the six leaves, P's two, Q's two, R's two
  minVal: (number | null)[]; // the least leaf seen so far under each MIN node (null: none yet)
  minDone: boolean[]; // its value is settled (both leaves seen, or the rest pruned)
  minPruned: boolean[]; // settled by pruning: its value is only known to be ≤ minVal
  root: number | null; // the best settled MIN value so far
  choice: number | null; // the MIN node it came from (the left one on a tie)
  rootDone: boolean;
  alpha: number | null; // αβ: the root's lower bound (null: −∞)
  beta: number | null; // αβ: the upper bound of the MIN node being looked at (null: +∞)
  active: number | null; // the MIN node being looked at
  last: number | null; // the leaf looked at by the last step
  cut: number | null; // the MIN node whose remaining leaves the last step pruned
  examined: number;
}

export const LEAF_COUNT = 6;

// Every state from nothing seen to the root's value settled, one leaf a step (the pruning, if any, comes in the same
// step as the leaf that caused it: α ≥ β, equal included).
export function gameTrace(leaves: readonly number[], method: GameMethod): GameState[] {
  let s: GameState = {
    leaf: Array(LEAF_COUNT).fill('unseen'), minVal: [null, null, null], minDone: [false, false, false], minPruned: [false, false, false],
    root: null, choice: null, rootDone: false, alpha: null, beta: null, active: null, last: null, cut: null, examined: 0,
  };
  const states = [s];
  for (let m = 0; m < 3; m++) {
    for (let j = 0; j < 2; j++) {
      const k = 2 * m + j, v = leaves[k];
      const leaf = [...s.leaf], minVal = [...s.minVal], minDone = [...s.minDone], minPruned = [...s.minPruned];
      leaf[k] = 'seen';
      minVal[m] = minVal[m] === null ? v : Math.min(minVal[m]!, v);
      let { root, choice, alpha } = s;
      const beta = method === 'alphabeta' ? minVal[m] : null;
      let cut: number | null = null;
      if (j === 1) minDone[m] = true;
      else if (method === 'alphabeta' && alpha !== null && alpha >= minVal[m]!) {
        leaf[k + 1] = 'pruned';
        minDone[m] = true;
        minPruned[m] = true;
        cut = m;
      }
      if (minDone[m] && !minPruned[m] && (root === null || minVal[m]! > root)) { root = minVal[m]; choice = m; }
      if (method === 'alphabeta') alpha = root;
      const rootDone = m === 2 && minDone[m];
      s = { leaf, minVal, minDone, minPruned, root, choice, rootDone, alpha, beta, active: m, last: k, cut, examined: s.examined + 1 };
      states.push(s);
      if (minDone[m]) break;
    }
  }
  return states;
}

// "≤ 2", "= 3", "?": what is known of a MIN node.
export function minText(s: GameState, m: number) {
  const v = s.minVal[m];
  if (v === null) return '?';
  return s.minDone[m] && !s.minPruned[m] ? `= ${v}` : `≤ ${v}`;
}

// "≥ 3", "= 3", "?": what is known of the root.
export function rootText(s: GameState) {
  if (s.root === null) return '?';
  return s.rootDone ? `= ${s.root}` : `≥ ${s.root}`;
}

export const LEAF_MIN = 0, LEAF_MAX = 9;
export const clampLeaf = (x: number) => Math.min(LEAF_MAX, Math.max(LEAF_MIN, Math.round(x)));
