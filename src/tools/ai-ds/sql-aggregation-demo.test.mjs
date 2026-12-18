import assert from 'node:assert/strict';
import test from 'node:test';
import { aggShow, groupSales, shopName, sqlText } from './lesson-demos/dataeng/sql-aggregation-math.ts';

// The results below were run in SQLite (python3 sqlite3) on the same table.
const rows = (agg, w, k) => groupSales(agg, w, k).result.map(g => [g.shop, aggShow(agg, g.value)]);

test('group-steps: one row per shop, AVG with one decimal', () => {
  assert.equal(sqlText('MAX', null), 'SELECT shop, MAX(amount) FROM sales GROUP BY shop;');
  assert.deepEqual(rows('MAX'), [['新宿', '1200'], ['渋谷', '800'], ['池袋', '1500']]);
  assert.deepEqual(rows('AVG'), [['新宿', '866.7'], ['渋谷', '550.0'], ['池袋', '1500.0']]);
  assert.deepEqual(rows('COUNT'), [['新宿', '3'], ['渋谷', '2'], ['池袋', '1']]);
  assert.deepEqual(rows('SUM').map(r => Number(r[1])).reduce((a, b) => a + b), 5200);
  assert.deepEqual(rows('MIN'), [['新宿', '500'], ['渋谷', '300'], ['池袋', '1500']]);
});

test('group-steps-having: WHERE before the groups, HAVING after', () => {
  assert.equal(sqlText('COUNT', { minAmount: 900, minCount: 2 }), 'SELECT shop, COUNT(*) FROM sales WHERE amount >= 900 GROUP BY shop HAVING COUNT(*) >= 2;');
  assert.deepEqual(rows('COUNT', 900, 2), [['新宿', '2']]);
  assert.deepEqual(rows('COUNT', 0, 2), [['新宿', '3'], ['渋谷', '2']]);
  const g = groupSales('COUNT', 900, 2);
  assert.deepEqual(g.rows.filter(r => !r.kept).map(r => r.sale.id), [2, 3, 5], 'WHERE で除外');
  assert.deepEqual(g.groups.filter(x => !x.kept).map(x => x.shop), ['池袋'], 'HAVING で除外');
  // Beyond every amount nothing is left: no group (the slider stops at 1500, where 池袋 stays).
  assert.equal(groupSales('AVG', 1600, 1).groups.length, 0);
  assert.deepEqual(rows('COUNT', 1500, 1), [['池袋', '1']]);
  assert.deepEqual(rows('COUNT', 1500, 2), []);
});

test('shopName: the shops in English and Chinese, as the lesson writes them', () => {
  const shops = [...new Set(groupSales('COUNT').groups.map(g => g.shop))];
  assert.deepEqual(shops.map(s => shopName(s, 'en')), ['Shinjuku', 'Shibuya', 'Ikebukuro']);
  assert.deepEqual(shops.map(s => shopName(s, 'zh')), ['新宿', '涩谷', '池袋']);
  assert.deepEqual(shops.map(s => shopName(s)), shops, 'Japanese by default');
  for (const s of shops) assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(shopName(s, 'en')));
});
