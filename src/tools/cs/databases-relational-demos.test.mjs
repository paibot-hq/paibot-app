import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ANIMALS, OPS, TANKS, TASKS, answerOf, moved, naturalJoin, project, refusal, run, select, vacant, verdict } from './lesson-demos/databases/relational-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/databases/relational.json', import.meta.url), 'utf8'));
const tableOf = (step, at = 0) => step.blocks[at].table;
const texts = rows => rows.map(row => row.map(String));

const db = new DatabaseSync(':memory:');
for (const [name, { attrs, rows }] of [['a', ANIMALS], ['t', TANKS]]) {
  db.exec(`CREATE TABLE ${name} (${attrs.join(', ')})`);
  for (const row of rows) db.prepare(`INSERT INTO ${name} VALUES (${row.map(() => '?').join(', ')})`).run(...row);
}
const sql = query => db.prepare(query).all().map(row => Object.values(row));
const sorted = rows => rows.map(row => row.join('|')).sort();
const same = (relation, query) => assert.deepEqual(sorted(relation.rows), sorted(sql(query)), query);

test('relational: the demos hold the lesson\'s two tables, and the numbers the lesson says', () => {
  const [animals, , tanks, ashika] = lesson.steps;
  assert.deepEqual(tableOf(animals), [[...ANIMALS.attrs], ...texts(ANIMALS.rows)]);
  assert.deepEqual(tableOf(tanks).slice(1), texts(TANKS.rows));
  assert.deepEqual(tableOf(ashika).slice(1), texts(select(ANIMALS, '種', 'アシカ').rows));
  assert.equal(project(ANIMALS, ['種']).rows.length, 3);
  assert.equal(new Set(ANIMALS.rows.map(row => `${row[1]} ${row[2]}`)).size, 5, 'name and species happen to differ in every row');
  const joined = naturalJoin(ANIMALS, TANKS);
  assert.deepEqual([joined.rows.length, joined.attrs.length], [5, 6]);
  assert.deepEqual(vacant(ANIMALS.rows.map(row => row[3])), ['D']);
  assert.deepEqual(vacant(['A', 'A', 'B', 'B', 'D']), ['C'], 'when Momo moves to D, C is the one that disappears');
  assert.equal(naturalJoin(moved(['A', 'A', 'B', 'B', 'D']), TANKS).rows.length, 5);
});

test('relational: the operations agree with SQLite', () => {
  same(naturalJoin(ANIMALS, TANKS), 'SELECT * FROM a NATURAL JOIN t');
  same(select(ANIMALS, '種', 'アシカ'), "SELECT * FROM a WHERE 種 = 'アシカ'");
  same(project(ANIMALS, ['名前']), 'SELECT DISTINCT 名前 FROM a');
  same(answerOf(TASKS[0]), 'SELECT DISTINCT 種 FROM a NATURAL JOIN t WHERE 水温 = 12');
  same(answerOf(TASKS[1]), 'SELECT DISTINCT 名前 FROM a NATURAL JOIN t WHERE 水温 = 12');
  same(answerOf(TASKS[2]), "SELECT DISTINCT 水温 FROM a NATURAL JOIN t WHERE 種 = 'アシカ'");
  assert.deepEqual(sql('SELECT 水槽番号 FROM t EXCEPT SELECT 水槽番号 FROM a'), [['D']]);
  assert.equal(sql('SELECT * FROM a, t').length, 20);
});

test('relational build: right, lucky and wrong answers, and what cannot be done', () => {
  const [species, names, degrees] = TASKS;
  assert.equal(verdict(species, ['join', 'cold', 'species']), 'right');
  assert.equal(verdict(species, ['join', 'cold']), 'going');
  assert.equal(verdict(species, ['species']), 'wrong');
  assert.equal(verdict(names, ['join', 'cold', 'name']), 'right');
  assert.equal(run(['join', 'cold', 'name']).at(-1).merged, 1, 'two Hanas become one');
  assert.equal(verdict(degrees, ['sealion', 'join', 'degrees']), 'right', 'a selection before the join gives the same');
  assert.equal(verdict(degrees, ['join', 'cold', 'degrees']), 'lucky');
  const refused = names => refusal(run(names.slice(0, -1)).at(-1).relation, OPS[names.at(-1)], names.slice(0, -1));
  assert.match(refused(['cold']), /水槽の表にある列/);
  assert.match(refused(['species', 'join']), /手がかり/);
  assert.match(refused(['species', 'cold']), /水槽の表にある列ですが、つなぐ手がかり/);
  assert.match(refused(['join', 'species', 'cold']), /射影で落と/);
  assert.match(refused(['join', 'join']), /もう/);
  assert.equal(refused(['join', 'cold']), null);
});
