import assert from 'node:assert/strict';
import test from 'node:test';
import { MAZE_MAIN, MAZE_OTHER, gameTrace, minText, rootText, searchTrace, stepText } from './lesson-demos/history/search-math.ts';

const end = states => states[states.length - 1];

test('bfs-dfs: the lesson\'s maze', () => {
  const bfs = end(searchTrace(MAZE_MAIN, 'bfs')), dfs = end(searchTrace(MAZE_MAIN, 'dfs'));
  assert.deepEqual(bfs.visited, ['S', 'A', 'B', 'C', 'D', 'G']);
  assert.deepEqual(bfs.path, ['S', 'B', 'G']);
  assert.deepEqual(dfs.visited, ['S', 'A', 'C', 'G']);
  assert.deepEqual(dfs.path, ['S', 'A', 'C', 'G']);
  // the queue after S and A: B, then C and D; the stack after S: A on top of B
  assert.deepEqual(searchTrace(MAZE_MAIN, 'bfs')[2].frontier, ['B', 'C', 'D']);
  assert.deepEqual(searchTrace(MAZE_MAIN, 'dfs')[1].frontier, ['B', 'A']);
});

test('bfs-dfs: the other maze', () => {
  assert.deepEqual(end(searchTrace(MAZE_OTHER, 'bfs')).path, ['S', 'B', 'E', 'G']);
  assert.deepEqual(end(searchTrace(MAZE_OTHER, 'dfs')).path, ['S', 'A', 'C', 'D', 'G']);
});

test('alphabeta: the values of the lesson', () => {
  const summary = (leaves, method) => { const s = end(gameTrace(leaves, method)); return [s.root, 'PQR'[s.choice], s.examined, s.rootDone]; };
  assert.deepEqual(summary([3, 5, 2, 9, 6, 1], 'minimax'), [3, 'P', 6, true]);
  assert.deepEqual(summary([3, 5, 2, 9, 6, 1], 'alphabeta'), [3, 'P', 5, true]);
  assert.deepEqual(summary([6, 7, 2, 9, 1, 8], 'alphabeta'), [6, 'P', 4, true]);
  assert.deepEqual(summary([6, 7, 2, 9, 1, 8], 'minimax'), [6, 'P', 6, true]);
  assert.deepEqual(summary([1, 8, 2, 9, 6, 7], 'alphabeta'), [6, 'R', 6, true]);
  // a tie: Q's 9 is pruned (α = 3 ≥ β = 3), Q reads "≤ 3", and both methods choose the left one, P
  const tie = end(gameTrace([3, 5, 3, 9, 6, 1], 'alphabeta'));
  assert.equal(tie.leaf[3], 'pruned');
  assert.equal(minText(tie, 1), '≤ 3');
  assert.deepEqual(summary([3, 5, 3, 9, 6, 1], 'minimax'), [3, 'P', 6, true]);
  assert.equal('PQR'[tie.choice], 'P');
});

test('alphabeta: bounds while it runs', () => {
  const t = gameTrace([3, 5, 2, 9, 6, 1], 'alphabeta');
  assert.equal(minText(t[1], 0), '≤ 3');
  assert.equal(rootText(t[1]), '?');
  assert.equal(rootText(t[2]), '≥ 3');
  assert.equal(t[3].cut, 1);
  assert.equal(t[3].alpha, 3);
  assert.equal(t[3].beta, 2);
  assert.equal(rootText(end(t)), '= 3');
  for (const leaves of [[0, 0, 0, 0, 0, 0], [9, 9, 9, 9, 9, 9], [9, 0, 9, 0, 9, 0]]) {
    for (const method of ['minimax', 'alphabeta']) assert.ok(end(gameTrace(leaves, method)).rootDone);
  }
});

test('bfs-dfs: what each step says it put in', () => {
  const t = searchTrace(MAZE_MAIN, 'bfs');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[0]), '');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[1]), 'S を取り出して調べました（1 番目）。子 A, B をキューの右に入れました。');
  // B puts G in; then C finds G already in the queue, and the queue stays D, G
  assert.deepEqual(t[3].added, ['G']);
  assert.deepEqual(t[4].added, []);
  assert.deepEqual(t[4].frontier, ['D', 'G']);
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[4]), 'C を取り出して調べました（4 番目）。子 G はもうキューに入っているので、入れません。');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[5]), 'D を取り出して調べました（5 番目）。子はありません（行き止まり）。');
  // the other maze, step 6: D's child G is already in the queue (put in by E)
  const o = searchTrace(MAZE_OTHER, 'bfs');
  assert.equal(o[6].taken, 'D');
  assert.equal(stepText(MAZE_OTHER, 'bfs', o[6]), 'D を取り出して調べました（6 番目）。子 G はもうキューに入っているので、入れません。');
  const d = searchTrace(MAZE_MAIN, 'dfs');
  assert.equal(stepText(MAZE_MAIN, 'dfs', d[1]), 'S を取り出して調べました（1 番目）。子 A, B をスタックに積みました。');
  // every step's added children are exactly the ones that newly appear in the queue or stack
  for (const maze of [MAZE_MAIN, MAZE_OTHER]) for (const kind of ['bfs', 'dfs']) {
    const ts = searchTrace(maze, kind);
    for (let i = 1; i < ts.length; i++) {
      const before = new Set(ts[i - 1].frontier);
      assert.deepEqual([...ts[i].added].sort(), ts[i].frontier.filter(n => !before.has(n)).sort());
    }
  }
});

const JA = /[\u3040-\u30ff]/, CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

test('bfs-dfs: each step in en and zh', () => {
  const t = searchTrace(MAZE_MAIN, 'bfs');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[1], 'en'), 'Took out S and checked it (#1). Children A, B went in at the right end of the queue.');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[4], 'en'), 'Took out C and checked it (#4). Child G is already in the queue, so it isn\'t put in.');
  assert.equal(stepText(MAZE_MAIN, 'bfs', t[5], 'zh'), '取出 D 进行了检查（第 5 个）。没有子节点（死路）。');
  assert.equal(stepText(MAZE_MAIN, 'dfs', searchTrace(MAZE_MAIN, 'dfs')[1], 'zh'), '取出 S 进行了检查（第 1 个）。把子节点 A, B 压入了栈。');
  for (const maze of [MAZE_MAIN, MAZE_OTHER]) for (const kind of ['bfs', 'dfs']) {
    const ts = searchTrace(maze, kind);
    for (let i = 1; i < ts.length; i++) {
      const en = stepText(maze, kind, ts[i], 'en'), zh = stepText(maze, kind, ts[i], 'zh');
      assert.doesNotMatch(en, CJK);
      assert.doesNotMatch(zh, JA);
      assert.ok(en.includes(`(#${ts[i].visited.length})`) && zh.includes(`第 ${ts[i].visited.length} 个`), 'the number of the node');
      assert.equal(stepText(maze, kind, ts[i], 'ja'), stepText(maze, kind, ts[i]), 'ja by default');
    }
  }
});
