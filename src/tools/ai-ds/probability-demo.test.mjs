import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INDEPENDENT_COUNTS, MAX_ROLLS, START_COUNTS, bump, conditional, emptyRecord, expected, face, independent, roll, total,
} from './lesson-demos/stats/probability-math.ts';

test('joint-table: the two conditionals share the numerator', () => {
  assert.deepEqual(conditional(START_COUNTS, 0, 0, 'row'), { num: 15, den: 50, value: 0.3 });
  assert.deepEqual(conditional(START_COUNTS, 0, 0, 'col'), { num: 15, den: 20, value: 0.75 });
  assert.equal(independent(START_COUNTS), false);
  assert.equal(independent(INDEPENDENT_COUNTS), true);
  assert.equal(conditional([[0, 0], [5, 5]], 0, 0, 'row').value, null, 'nobody in the condition');
});

test('joint-table: counts stay at 0 or more, the total within 1-200', () => {
  assert.equal(bump([[0, 1], [0, 0]], 0, 0, -1)[0][0], 0);
  const one = [[0, 1], [0, 0]];
  assert.equal(bump(one, 0, 1, -1), one, 'the total cannot drop to 0');
  const full = [[50, 50], [50, 50]];
  assert.equal(bump(full, 1, 1, 1), full, 'nor pass 200');
  assert.equal(total(bump(START_COUNTS, 1, 0, 1)), 101);
});

test('dice-average: faces, expected values and the 10000 cap', () => {
  assert.equal(expected(false), 3.5);
  assert.ok(Math.abs(expected(true) - 4.5) < 1e-12);
  assert.deepEqual([0, 0.17, 0.5, 0.999].map(u => face(u, false)), [1, 2, 4, 6]);
  assert.deepEqual([0.05, 0.45, 0.5, 0.99].map(u => face(u, true)), [1, 5, 6, 6]);
  let rec = roll(emptyRecord(), 3, false, (() => { const us = [0, 0.5, 0.99]; let i = 0; return () => us[i++]; })());
  assert.deepEqual(rec.averages, [1, 2.5, 11 / 3]);
  assert.equal(rec.last, 6);
  rec = roll(emptyRecord(), 12000, false, () => 0.3);
  assert.equal(rec.averages.length, MAX_ROLLS);
  assert.equal(roll(rec, 1, false), rec);
});

test('joint-table: the independence check reads apart when the counts are not independent', async () => {
  const { independenceDigits, iconGrid } = await import('./lesson-demos/stats/probability-math.ts');
  const close = [[1, 33], [2, 64]]; // 34/100 × 3/100 = 0.0102 against 1/100 = 0.0100
  assert.equal(independent(close), false);
  assert.equal(independenceDigits(close), 4);
  assert.equal(independenceDigits(START_COUNTS), 3);
  assert.equal(independenceDigits(INDEPENDENT_COUNTS), 3);
  // every table of up to 60 people: not independent ⇒ the two decimals shown differ
  for (let a = 0; a <= 20; a++) for (let b = 0; b <= 20; b++) for (let c = 0; c <= 10; c++) for (const d of [0, 1, 5, 9, 20]) {
    const t = [[a, b], [c, d]], n = a + b + c + d;
    if (!n) continue;
    const k = independenceDigits(t), p = ((a + b) * (a + c)) / (n * n), j = a / n;
    assert.equal(p.toFixed(k) === j.toFixed(k), independent(t), JSON.stringify(t));
  }
  // and at 200 people, the largest table
  const big = [[1, 66], [2, 131]];
  const k = independenceDigits(big), n = 200;
  assert.notEqual((67 * 3 / (n * n)).toFixed(k), (1 / n).toFixed(k));
  // the icon grid: 10 a row up to 100 people (26px at 328px wide), 20 a row beyond (16px), 10 rows at most
  assert.deepEqual(iconGrid(100, 328), { cols: 10, c: 26 });
  assert.deepEqual(iconGrid(101, 328), { cols: 20, c: 16 });
  assert.ok(Math.ceil(200 / iconGrid(200, 328).cols) * iconGrid(200, 328).c <= 260);
});

test('joint-table: the row and column labels in en and zh have no Japanese', async () => {
  const { ROWS, COLS, ROW_LABELS, COL_LABELS } = await import('./lesson-demos/stats/probability-math.ts');
  assert.deepEqual(ROW_LABELS.ja, ROWS);
  assert.deepEqual(COL_LABELS.ja, COLS);
  for (const lang of ['en', 'zh']) {
    assert.equal(ROW_LABELS[lang].length, 2);
    assert.equal(COL_LABELS[lang].length, 2);
    for (const x of [...ROW_LABELS[lang], ...COL_LABELS[lang]]) assert.ok(!/[\u3040-\u30ff]/.test(x) && !(lang === 'en' && /[\u3400-\u9fff]/.test(x)), x);
  }
});
