import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY, LEVELS, MAX_SHOWN, MAX_TOTAL, addIntervals, halfWidth, makeInterval, mulberry32, rainSummary } from './lesson-demos/stats/sampling-math.ts';

test('ci-rain: the interval length 2·z·σ/√n', () => {
  assert.ok(Math.abs(2 * halfWidth(1.96, 25) - 7.84) < 1e-12, 'the first length is 7.84');
  assert.deepEqual(LEVELS.map(x => x.z), [1.645, 1.96, 2.576]);
  assert.ok(Math.abs(2 * halfWidth(1.96, 100) - 3.92) < 1e-12);
});

test('ci-rain: an interval contains 50 or not, and about 95% do', () => {
  const rng = mulberry32(1);
  const one = makeInterval(rng, 25, 1.96);
  assert.ok(Math.abs(one.hi - one.lo - 7.84) < 1e-9);
  assert.equal(one.hit, one.lo <= 50 && 50 <= one.hi);
  let state = EMPTY;
  for (let i = 0; i < 50; i++) state = addIntervals(state, 100, rng, 25, 1.96);
  assert.equal(state.total, 5000);
  const rate = state.hits / state.total;
  assert.ok(rate > 0.935 && rate < 0.965, `coverage ${rate}`);
});

test('ci-rain: newest on top, 100 drawn, every one counted, 10000 at most', () => {
  const rng = mulberry32(2);
  let state = addIntervals(EMPTY, 1, rng, 25, 1.96);
  const first = state.shown[0];
  state = addIntervals(state, 20, rng, 25, 1.96);
  assert.equal(state.shown.length, 21);
  assert.equal(state.shown[20], first, 'the first one is now at the bottom');
  state = addIntervals(state, 100, rng, 25, 1.96);
  assert.equal(state.shown.length, MAX_SHOWN);
  assert.equal(state.total, 121);
  assert.ok(!state.shown.includes(first), 'the oldest drop off the figure');
  for (let i = 0; i < 120; i++) state = addIntervals(state, 100, rng, 4, 2.576);
  assert.equal(state.total, MAX_TOTAL);
  assert.equal(addIntervals(state, 1, rng, 4, 2.576), state, 'no more after 10000');
});

test('ci-rain: the summary line', () => {
  assert.equal(rainSummary(EMPTY), 'まだ区間がありません');
  const shown = Array.from({ length: 100 }, () => ({ mean: 50, lo: 46, hi: 54, hit: true }));
  assert.equal(rainSummary({ shown, total: 200, hits: 187 }), '真の平均を含んだ区間：累計 187 / 200 本（93.5%）。図は最新の 100 本');
  assert.equal(rainSummary({ shown: shown.slice(0, 3), total: 3, hits: 2 }), '真の平均を含んだ区間：累計 2 / 3 本（66.7%）');
});

test('ci-rain: the summary line in en and zh has no Japanese and keeps the numbers', () => {
  const shown = Array.from({ length: 100 }, () => ({ mean: 50, lo: 46, hi: 54, hit: true }));
  const en = rainSummary({ shown, total: 200, hits: 187 }, 'en'), zh = rainSummary({ shown, total: 200, hits: 187 }, 'zh');
  assert.equal(en, 'Intervals containing the true mean: 187 / 200 in all (93.5%). The figure shows the newest 100');
  assert.equal(zh, '包含真实平均的区间：累计 187 / 200 个（93.5%）。图中为最新的 100 个');
  assert.equal(rainSummary({ shown: shown.slice(0, 3), total: 3, hits: 2 }, 'en'), 'Intervals containing the true mean: 2 / 3 in all (66.7%)');
  for (const s of [en, rainSummary(EMPTY, 'en')]) assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(s));
  for (const s of [zh, rainSummary(EMPTY, 'zh')]) assert.ok(!/[\u3040-\u30ff]/.test(s));
});
