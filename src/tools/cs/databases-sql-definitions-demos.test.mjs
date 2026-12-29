import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { BOOKINGS, CHANGES, CONSTRAINTS, MEMBERS, START, TRIES, apply, changeSql, offenders, reception, violated } from './lesson-demos/databases/sql-definitions-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/databases/sql-definitions.json', import.meta.url), 'utf8'));
const [create, members, bookings] = lesson.steps[0].blocks;
const texts = rows => rows.map(row => row.map(x => x === null ? 'NULL' : String(x)));
const values = row => [row.id, row.seat, row.member, row.price];

// The lesson's own CREATE TABLE, with some of its constraints taken off.
const words = { pk: ' PRIMARY KEY,\n  seat', unique: '\n    UNIQUE', fk: '\n    REFERENCES members(id)', check: '\n    CHECK (price >= 0)', notNull: 'member INTEGER NOT NULL' };
function database(off = []) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  let code = create.code;
  for (const c of off) {
    assert.ok(code.includes(words[c]), c);
    code = code.replace(words[c], c === 'pk' ? ',\n  seat' : c === 'notNull' ? 'member INTEGER' : '');
  }
  db.exec(code);
  for (const { id, name } of MEMBERS) db.prepare('INSERT INTO members VALUES (?, ?)').run(id, name);
  const insert = row => db.prepare('INSERT INTO bookings VALUES (?, ?, ?, ?)').run(...values(row));
  BOOKINGS.forEach(insert);
  return { db, insert, rows: query => db.prepare(query).all().map(row => Object.values(row)) };
}

test('sql-definitions: the lesson\'s statements give the tables shown under them', () => {
  assert.deepEqual(members.table.slice(1), texts(MEMBERS.map(m => [m.id, m.name])));
  assert.deepEqual(bookings.table.slice(1), texts(BOOKINGS.map(values)));
  assert.match(create.code.split('\n').slice(6, 8).join(' '), /seat CHAR\(2\) NOT NULL\s+UNIQUE/);
  const three = database();
  three.db.exec(lesson.steps[2].blocks[0].code);
  assert.deepEqual(texts(three.rows('SELECT * FROM bookings ORDER BY id')), lesson.steps[2].blocks[1].table.slice(1));
  const view = database();
  view.db.exec(lesson.steps[4].blocks[0].code);
  assert.deepEqual(texts(view.rows('SELECT * FROM reception ORDER BY seat')), lesson.steps[4].blocks[1].table.slice(1));
  view.db.exec(lesson.formal[4].blocks[0].code);
  assert.deepEqual(view.rows('SELECT price FROM bookings ORDER BY id').flat(), [2500, 3000, 2000]);
  view.db.exec(lesson.formal[1].blocks[1].code);
  view.db.exec("INSERT INTO tickets (day, seat) VALUES ('d1', 'A1'), ('d2', 'A1')");
  assert.deepEqual(view.rows('SELECT price FROM tickets').flat(), [3000, 3000]);
  assert.throws(() => view.db.exec("INSERT INTO tickets (day, seat) VALUES ('d1', 'A1')"));
});

test('sql-definitions: what the lesson says of NULL, CHECK and ON DELETE', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  db.exec('CREATE TABLE t (a INTEGER UNIQUE, price INTEGER CHECK (price >= 0)); INSERT INTO t VALUES (NULL, NULL), (NULL, 1)');
  assert.throws(() => db.exec('CREATE TABLE u (day DATE PRIMARY KEY, seat CHAR(2) PRIMARY KEY)'));
  db.exec('CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE c (p INTEGER NOT NULL REFERENCES p(id) ON DELETE SET NULL); INSERT INTO p VALUES (1); INSERT INTO c VALUES (1)');
  assert.throws(() => db.exec('DELETE FROM p'), /NOT NULL/);
  assert.throws(() => database().db.exec('DELETE FROM members WHERE id = 1'), /FOREIGN KEY/);
});

test('sql-definitions guard: SQLite refuses the same rows, whichever constraints are off', () => {
  for (let bits = 0; bits < 2 ** CONSTRAINTS.length; bits++) {
    const off = CONSTRAINTS.filter((_, i) => bits >> i & 1), on = CONSTRAINTS.filter(c => !off.includes(c));
    for (const { name, row } of TRIES) {
      const { insert } = database(off);
      let refused = false;
      try { insert(row); } catch { refused = true; }
      assert.equal(violated(row, BOOKINGS, on).length > 0, refused, `${name} without ${off}`);
    }
  }
  for (const c of CONSTRAINTS) assert.ok(offenders(BOOKINGS, c).every(x => !x));
  assert.deepEqual(TRIES.map(({ row }) => violated(row, BOOKINGS, CONSTRAINTS)), [['unique'], ['pk'], ['fk'], ['check'], ['notNull'], []]);
  assert.deepEqual(offenders([...BOOKINGS, TRIES[0].row], 'unique'), [true, false, false, true]);
});

test('sql-definitions window: every run of three changes leaves the tables and the view as SQLite does', () => {
  const steps = CHANGES.flatMap(change => [[change, false], [change, true]]);
  for (const a of steps) for (const b of steps) for (const c of steps) {
    const { db, rows } = database();
    db.exec(lesson.steps[4].blocks[0].code);
    let now = START;
    for (const [change, noWhere] of [a, b, c]) {
      const result = apply(now, change, noWhere);
      let changes = 0, failed = false;
      try { changes = Number(db.prepare(changeSql(change, noWhere)).run().changes); } catch { failed = true; }
      assert.deepEqual([result.changed, result.error !== null], [changes, failed]);
      now = result.theatre;
    }
    assert.deepEqual(now.bookings.map(values), rows('SELECT * FROM bookings ORDER BY id'));
    assert.deepEqual(reception(now).map(row => row.join()).sort(), rows('SELECT * FROM reception').map(row => row.join()).sort());
  }
});
