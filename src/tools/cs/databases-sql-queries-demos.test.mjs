import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { EVALUATED, PLAYS, SONGS, clauses, missingSql, neverPlayed, stages } from './lesson-demos/databases/sql-queries-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/databases/sql-queries.json', import.meta.url), 'utf8'));
const texts = rows => rows.map(row => row.map(x => x === null ? 'NULL' : String(x)));

function database(withNull = false) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE songs (id INTEGER PRIMARY KEY, title TEXT, artist TEXT); CREATE TABLE plays (member TEXT, song INTEGER REFERENCES songs(id), sec INTEGER);');
  for (const { id, title, artist } of SONGS) db.prepare('INSERT INTO songs VALUES (?, ?, ?)').run(id, title, artist);
  for (const { member, song, sec } of PLAYS) db.prepare('INSERT INTO plays VALUES (?, ?, ?)').run(member, song, sec);
  if (withNull) db.exec("INSERT INTO plays VALUES ('ユイ', NULL, 90)");
  return query => { const statement = db.prepare(query); return { head: statement.columns().map(c => c.name), rows: statement.all().map(row => Object.values(row)) }; };
}

test('sql-queries: the lesson\'s tables are the demos\', and every statement runs to the table shown under it', () => {
  assert.deepEqual(lesson.steps[0].blocks[0].table.slice(1), texts(SONGS.map(s => [s.id, s.title, s.artist])));
  assert.deepEqual(lesson.steps[1].blocks[0].table.slice(1), texts(PLAYS.map(p => [p.member, p.song, p.sec])));
  const run = database();
  let compared = 0;
  for (const { blocks = [] } of [...lesson.steps, ...lesson.formal]) {
    blocks.forEach((block, i) => {
      if (block.lang !== 'sql') return;
      const got = run(block.code), shown = blocks[i + 1]?.table;
      if (!shown) return;
      assert.deepEqual([got.head, ...texts(got.rows)], shown, block.code);
      compared++;
    });
  }
  assert.equal(compared, 6);
  assert.deepEqual(run(lesson.steps[0].blocks[1].code).rows, [['花火'], ['雪道']]);
  assert.deepEqual(run(lesson.formal[5].blocks[0].code).rows, [['朝霧']]);
  assert.equal(run('SELECT AVG(sec) FROM plays').rows[0][0], 135.375);
  assert.deepEqual(run("SELECT title FROM songs WHERE id IN (SELECT song FROM plays WHERE member = 'ケン')").rows.flat(), ['夜空', '雪道', '星屑']);
  assert.equal(run(lesson.formal[2].blocks[1].code.replace('COUNT(member)', 'COUNT(*)')).rows.at(-1)[1], 1, 'COUNT(*) counts the row with no partner');
  assert.deepEqual(run("SELECT title FROM songs WHERE title LIKE '%風'").rows, [['海風']]);
  assert.deepEqual(run("SELECT title FROM songs WHERE title LIKE '夜_'").rows, [['夜空']]);
});

test('sql-queries order: each choice ends with SQLite\'s result', () => {
  const run = database();
  for (const minSec of [0, 30]) for (const minCount of [1, 2, 4]) {
    const all = stages(minSec, minCount), last = all.at(-1);
    assert.deepEqual(all.map(stage => stage.clause), [...EVALUATED]);
    const got = run(clauses(minSec, minCount).map(({ text }) => text).join(' ')).rows;
    assert.deepEqual(last.rows.map(row => row.join()).sort(), got.map(row => row.join()).sort());
    assert.deepEqual(last.rows.map(row => row[1]), got.map(row => row[1]));
  }
  assert.deepEqual(stages(30, 2).at(-1).rows, [['ミナト', 3]]);
  assert.equal(stages(0, 1).at(-1).rows[0][0], 'ナギ');
  assert.equal(stages(30, 4).at(-1).rows.length, 0);
});

test('sql-queries missing: NOT IN finds nothing once a NULL is among the numbers', () => {
  for (const method of ['exists', 'in']) for (const withNull of [false, true]) {
    const kept = neverPlayed(method, withNull).filter(row => row.truth === 'T').map(row => row.song.title);
    assert.deepEqual(kept, database(withNull)(missingSql(method)).rows.flat());
    assert.deepEqual(kept, method === 'in' && withNull ? [] : ['朝霧']);
  }
});
