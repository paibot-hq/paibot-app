import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY, FIGURES, START, columnSums, connected, degree, draw, flip, isTree, nextNodes, oddNodes, rowSums, symmetric, undo } from './lesson-demos/discrete/graphs-math.ts';

const figure = id => FIGURES.find(x => x.id === id);

test('graphs: a figure can be drawn exactly when it has 0 or 2 odd nodes, from the nodes the lesson says', () => {
  assert.deepEqual(FIGURES.map(x => [x.id, oddNodes(x).length]), [['house', 2], ['butterfly', 0], ['window', 4], ['bridges', 4]]);
  assert.deepEqual(oddNodes(figure('house')), ['D', 'E']);
  assert.deepEqual(['A', 'B', 'C', 'D'].map(id => degree(figure('bridges'), id)), [3, 3, 5, 3]);
  for (const x of FIGURES) {
    assert.equal(x.nodes.reduce((sum, n) => sum + degree(x, n.id), 0), 2 * x.edges.length);
    // Every way to draw it from each node, by trying them all.
    const ends = new Set();
    const go = stroke => { if (stroke.used.length === x.edges.length) ends.add(stroke.path[0] + stroke.path.at(-1)); else for (const to of nextNodes(x, stroke)) go(draw(x, stroke, to)); };
    for (const n of x.nodes) go(draw(x, EMPTY, n.id));
    const odd = oddNodes(x);
    assert.deepEqual([...ends].sort(), odd.length === 0 ? x.nodes.map(n => n.id + n.id).sort() : odd.length === 2 ? [odd.join(''), [...odd].reverse().join('')].sort() : []);
  }
});

test('graphs: a stroke uses each edge once, also where two bridges join the same places, and can be taken back', () => {
  const bridges = figure('bridges');
  let stroke = ['A', 'C', 'A'].reduce((s, to) => draw(bridges, s, to), EMPTY);
  assert.equal(new Set(stroke.used).size, 2);
  assert.deepEqual(nextNodes(bridges, stroke), ['D']);
  assert.equal(draw(bridges, stroke, 'B'), stroke, 'no bridge there');
  stroke = undo(undo(undo(stroke)));
  assert.deepEqual(stroke, EMPTY);
  assert.equal(nextNodes(bridges, stroke).length, 4);
});

test('graphs: the adjacency matrix keeps the lesson\'s sums', () => {
  assert.deepEqual(rowSums(START), [2, 2, 3, 1]);
  assert.deepEqual(symmetric(START), START);
  assert.equal(isTree(START), false);
  const tree = flip(START, 0, 1, false);
  assert.deepEqual([tree[0][1], tree[1][0]], [0, 0]);
  assert.ok(isTree(tree));
  assert.ok(!connected(flip(tree, 2, 3, false)));
  const oneWay = flip(START, 0, 1, true);
  assert.deepEqual([rowSums(oneWay), columnSums(oneWay)], [[1, 2, 3, 1], [2, 1, 3, 1]]);
  assert.deepEqual(symmetric(oneWay), START);
  assert.deepEqual(rowSums([[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 0], [0, 0, 0, 0]]).reduce((a, b) => a + b, 0), 6);
  assert.equal(isTree([[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 0], [0, 0, 0, 0]]), false, 'three edges are not enough: a triangle and a lone node');
});
