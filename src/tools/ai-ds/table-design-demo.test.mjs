import assert from 'node:assert/strict';
import test from 'node:test';
import { INSERTS, SLIP, insertSql, joinBack, rowsToFix, schema, tryInsert } from './lesson-demos/dataeng/table-design-math.ts';

// Checked against SQLite (python3 sqlite3): SELECT DISTINCT projections, NATURAL JOIN back, and each INSERT on the DDL.

test('normalize: 1 → 3 → 4 tables, the rows to fix, and the join back', () => {
  assert.deepEqual([0, 1, 2].map(s => schema(s).map(r => `${r.name}(${r.columns.join(',')})`)), [
    ['伝票(oid,odate,cid,cname,code,pname,qty)'],
    ['注文(oid,odate,cid,cname)', '商品(code,pname)', '明細(oid,code,qty)'],
    ['注文(oid,odate,cid)', '顧客(cid,cname)', '商品(code,pname)', '明細(oid,code,qty)'],
  ]);
  assert.deepEqual([0, 1, 2].map(s => rowsToFix(schema(s), 'cname', 'cid', 'C1')), [3, 2, 1]);
  assert.deepEqual([0, 1, 2].map(s => rowsToFix(schema(s), 'pname', 'code', 'P1')), [2, 1, 1]);
  assert.deepEqual(schema(1)[0].rows.filter(r => r.cid === 'C1').map(r => r.oid), [1, 3]);
  for (const s of [0, 1, 2]) assert.deepEqual(joinBack(schema(s)), SLIP, `stage ${s} joins back to the 4 rows`);
});

test('insert-tester: four refused, three in', () => {
  const out = INSERTS.map(i => tryInsert(i));
  assert.deepEqual(out.map(o => (o.ok ? 'ok' : o.constraint)), ['ok', 'PRIMARY KEY', 'NOT NULL', 'UNIQUE', 'CHECK', 'ok', 'ok']);
  assert.equal(out[2].message, 'NOT NULL 制約に違反：email に NULL は入れられません');
  assert.equal(out[5].row.age, null);
  assert.equal(out[6].row.plan, 'free', 'DEFAULT');
  assert.equal(insertSql(INSERTS[6]), "INSERT INTO members (id, email, age) VALUES (7, 'endo@example.com', 28);");
  assert.ok(INSERTS.every(i => i.values.id !== null), 'no NULL primary key');
});
