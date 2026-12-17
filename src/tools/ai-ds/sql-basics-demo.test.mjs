import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, conditionTree, evalCond, explain, runQuery, sqlText } from './lesson-demos/dataeng/sql-basics-math.ts';

// The results below were run in SQLite (python3 sqlite3) on the same tables.
const preset = key => PRESETS.find(p => p.key === key).query;
const names = q => runQuery(q).result.map(r => r.row.name);

test('query-builder: the presets give the lesson\'s rows', () => {
  assert.equal(sqlText(preset('start')), 'SELECT name, price FROM items;');
  assert.equal(names(preset('start')).length, 7);
  assert.deepEqual(names(preset('fruit')), ['メロン', 'りんご']);
  assert.deepEqual(names(preset('eqnull')), []);
  assert.deepEqual(names(preset('isnull')), ['森']);
  assert.deepEqual(names(preset('ne')), ['林', '辻']);
  const mori = runQuery(preset('ne')).shown.find(r => r.row.name === '森');
  assert.equal(mori.value, 'U', 'NULL <> \'札幌\' is UNKNOWN');
});

test('query-builder-andor: AND binds before OR; the parentheses change 4 rows to 1', () => {
  const q = preset('andor');
  assert.equal(sqlText(q), "SELECT name, category, price FROM items WHERE category = '野菜' OR category = '果物' AND price >= 500;");
  assert.deepEqual(names(q), ['にんじん', 'メロン', 'たまねぎ', 'かぼちゃ']);
  const p = { ...q, paren: true };
  assert.equal(sqlText(p), "SELECT name, category, price FROM items WHERE (category = '野菜' OR category = '果物') AND price >= 500;");
  assert.deepEqual(names(p), ['メロン']);
  for (const name of ['にんじん', 'たまねぎ', 'かぼちゃ']) {
    const r = runQuery(p).shown.find(x => x.row.name === name);
    assert.deepEqual(r.reasons, [{ i: 2, tv: 'F' }], `${name}: price >= 500 が偽`);
  }
});

test('three-valued logic and the reasons', () => {
  assert.equal(evalCond({ b: null }, { col: 'b', op: '=', value: null }), 'U');
  assert.equal(evalCond({ b: null }, { col: 'b', op: 'IS NULL', value: null }), 'T');
  assert.equal(evalCond({ b: 3 }, { col: 'b', op: '<', value: null }), 'U');
  // FALSE AND UNKNOWN is FALSE: the reason is the FALSE condition only.
  const tree = conditionTree(2, 'AND', false);
  assert.deepEqual(explain(tree, ['F', 'U']), [0]);
  assert.deepEqual(explain(tree, ['T', 'U']), [1]);
  assert.deepEqual(explain(conditionTree(2, 'OR', false), ['F', 'U']), [0, 1]);
  assert.deepEqual(explain(conditionTree(2, 'OR', false), ['T', 'U']), []);
});

test('ORDER BY, LIMIT and an empty result', () => {
  const q = { ...preset('start'), orderBy: { col: 'price', dir: 'DESC' }, limit: 3 };
  assert.deepEqual(names(q), ['メロン', 'かぼちゃ', 'りんご']);
  assert.equal(runQuery(q).shown.filter(r => r.status === 'limit').length, 4);
  const none = { ...preset('start'), conds: [{ col: 'price', op: '>', value: 1000 }] };
  assert.equal(runQuery(none).result.length, 0);
  assert.equal(runQuery(none).shown.length, 7);
});
