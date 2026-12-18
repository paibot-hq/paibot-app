import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, conditionTree, evalCond, explain, presets, runQuery, sqlText, tablesFor, word } from './lesson-demos/dataeng/sql-basics-math.ts';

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

test('the tables and presets in English and Chinese: the lesson\'s words, the same rows', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const enNames = q => runQuery(q, 'en').result.map(r => r.row.name);
  const en = key => presets('en').find(p => p.key === key).query;
  assert.deepEqual(enNames(en('fruit')), ['melon', 'apple']);
  assert.deepEqual(enNames(en('eqnull')), []);
  assert.deepEqual(enNames(en('isnull')), ['Mori']);
  assert.deepEqual(enNames(en('ne')), ['Hayashi', 'Tsuji']);
  assert.equal(sqlText(en('andor')), "SELECT name, category, price FROM items WHERE category = 'vegetable' OR category = 'fruit' AND price >= 500;");
  assert.deepEqual(enNames(en('andor')), ['carrot', 'melon', 'onion', 'pumpkin']);
  assert.deepEqual(enNames({ ...en('andor'), paren: true }), ['melon']);
  const zh = key => presets('zh').find(p => p.key === key).query;
  assert.deepEqual(runQuery(zh('andor'), 'zh').result.map(r => r.row.name), ['胡萝卜', '哈密瓜', '洋葱', '南瓜']);
  assert.deepEqual(runQuery(zh('ne'), 'zh').result.map(r => r.row.branch), ['福冈', '仙台']);
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    const tables = tablesFor(lang);
    for (const t of Object.values(tables)) {
      for (const row of t.rows) for (const v of Object.values(row)) assert.ok(!bad.test(String(v)), `${lang}: ${v}`);
      for (const vs of Object.values(t.values)) for (const v of vs) assert.ok(!bad.test(String(v)), `${lang}: ${v}`);
    }
    for (const p of presets(lang)) assert.ok(!bad.test(p.label + sqlText(p.query)), `${lang}: ${p.label}`);
    // The numbers stay: every preset gives as many rows as in Japanese.
    for (const p of presets(lang)) assert.equal(runQuery(p.query, lang).result.length, runQuery(preset(p.key)).result.length, `${lang}: ${p.key}`);
    assert.equal(word(150, lang), 150);
    assert.equal(word(null, lang), null);
  }
  assert.equal(presets(), PRESETS, 'Japanese by default');
  assert.equal(word('札幌'), '札幌');
});
