import assert from 'node:assert/strict';
import test from 'node:test';
import { crossProduct, customerName, join, sqlText } from './lesson-demos/dataeng/sql-joins-math.ts';

// The row counts and rows below were run in SQLite 3.45 (python3 sqlite3, which has RIGHT and FULL OUTER JOIN).
const pairs = r => r.result.map(x => [x.c?.name ?? null, x.o?.amount ?? null]);

test('join-rows: INNER 3, LEFT 4, RIGHT 4, FULL OUTER 5 rows', () => {
  assert.deepEqual(['INNER', 'LEFT', 'RIGHT', 'FULL'].map(k => join(k).result.length), [3, 4, 4, 5]);
  assert.deepEqual(pairs(join('LEFT')), [['森田', 1200], ['森田', 700], ['金子', null], ['西村', 400]]);
  assert.deepEqual(join('RIGHT').result.filter(x => x.c === null).map(x => x.o.oid), [204], 'cid 5 has no customer');
  assert.deepEqual(join('FULL').result.filter(x => x.c === null || x.o === null).map(x => x.c?.name ?? x.o.oid), ['金子', 204]);
  assert.equal(join('INNER').links.length, 3);
  assert.equal(sqlText('FULL'), 'SELECT c.cid, c.name, o.oid, o.amount FROM customers c FULL OUTER JOIN orders o ON c.cid = o.cid;');
});

test('the cross product: 12 pairs, 3 of them with c.cid = o.cid', () => {
  assert.equal(crossProduct().length, 12);
  assert.equal(crossProduct().filter(p => p.match).length, 3);
});

test('join-rows-onwhere: the condition nowhere, in ON, in WHERE gives 4, 3, 1 rows', () => {
  assert.deepEqual(['none', 'on', 'where'].map(p => join('LEFT', p).result.length), [4, 3, 1]);
  assert.deepEqual(pairs(join('LEFT', 'on')), [['森田', 1200], ['金子', null], ['西村', null]]);
  const w = join('LEFT', 'where');
  assert.deepEqual(pairs(w), [['森田', 1200]]);
  assert.deepEqual(w.rows.filter(r => !r.kept).map(r => [r.c.name, r.o?.amount ?? null, r.where]),
    [['森田', 700, 'F'], ['金子', null, 'U'], ['西村', 400, 'F']]);
});

test('customerName: the customers in English and Chinese, as the lesson writes them', () => {
  const names = join('LEFT').result.map(x => x.c.name);
  assert.deepEqual(names.map(n => customerName(n, 'en')), ['Morita', 'Morita', 'Kaneko', 'Nishimura']);
  assert.deepEqual(names.map(n => customerName(n, 'zh')), names, 'the same characters in Chinese');
  assert.deepEqual(names.map(n => customerName(n)), names, 'Japanese by default');
  for (const n of names) assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(customerName(n, 'en')));
});
