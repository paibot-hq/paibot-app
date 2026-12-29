import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LINES, TOWN, alongTree, breadthFirst, depthFirst, dijkstraRun, kruskalRun, neighbours, wayTo } from './lesson-demos/algorithms/graph-algorithms-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/algorithms/graph-algorithms.json', import.meta.url), 'utf8'));
const ids = LINES.nodes.map(node => node.id);
const cells = (heading, n = 0) => lesson.formal.find(section => section.heading === heading).blocks[n].table;

test('graph algorithms: both walks visit every place once, breadth first by distance', () => {
  const bfs = breadthFirst(TOWN.edges, 'A'), dfs = depthFirst(TOWN.edges, 'A');
  assert.equal(bfs.at(-1).order.join(''), 'ABCDEFG');
  assert.equal(dfs.at(-1).order.join(''), 'ABDEFCG');
  const { order, steps } = bfs.at(-1);
  assert.ok(order.every((id, k) => k === 0 || steps[order[k - 1]] <= steps[id]));
  assert.equal(wayTo(dfs.at(-1).from, 'C').join(''), 'ABEFC', 'depth first reaches the neighbour C the long way');
  for (const s of dfs) s.waiting.forEach((id, k) => k > 0 && assert.ok(neighbours(TOWN.edges, id).includes(s.waiting[k - 1])));
  assert.deepEqual([bfs.at(-1).event, dfs.at(-1).event], ['end', 'end']);
  assert.ok([...bfs, ...dfs].filter(s => s.event === 'end').length === 2);
});

test('graph algorithms: Dijkstra\'s table is the lesson\'s, and no way is shorter', () => {
  const run = dijkstraRun(LINES.edges, ids, 'A'), [, ...rows] = cells('最短経路とダイクストラ法');
  assert.deepEqual(rows, run.slice(1).map(s => [s.now, ...ids.slice(1).map(id => `${s.dist[id] ?? '∞'}`)]));
  // Every simple way from A, tried.
  const best = { A: 0 };
  const go = (way, length) => {
    for (const [a, b, w] of LINES.edges) for (const [x, y] of [[a, b], [b, a]]) if (x === way.at(-1) && !way.includes(y)) {
      best[y] = Math.min(best[y] ?? Infinity, length + w);
      go([...way, y], length + w);
    }
  };
  go(['A'], 0);
  assert.deepEqual(run.at(-1).dist, best);
  assert.equal(wayTo(run.at(-1).from, 'F').join(''), 'ACBDF');
});

test('graph algorithms: Kruskal\'s table is the lesson\'s, and no tree is cheaper', () => {
  const run = kruskalRun(LINES.edges, ids), [, ...rows] = cells('最小全域木');
  assert.deepEqual(rows, run.slice(1).map(s => [`${s.edge[0]}–${s.edge[1]}`, `${s.edge[2]}`, s.accept ? '○' : '×', `${s.total}`]));
  let least = Infinity;
  for (let mask = 0; mask < 2 ** LINES.edges.length; mask++) {
    const chosen = LINES.edges.filter((_, k) => mask >> k & 1);
    if (chosen.length === ids.length - 1 && breadthFirst(chosen, 'A').at(-1).order.length === ids.length) least = Math.min(least, chosen.reduce((sum, edge) => sum + edge[2], 0));
  }
  assert.equal(run.at(-1).total, least);
  assert.deepEqual(alongTree(run.at(-1).taken, 'A', 'E'), { way: ['A', 'C', 'B', 'D', 'E'], length: 12 });
  assert.equal(dijkstraRun(LINES.edges, ids, 'A').at(-1).dist.E, 10, 'the demo says so');
});
