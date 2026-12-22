import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_DRAWS, N_VALUES, addSamples, axisMax, binomPmf, cdf, histogram, maxDiff, nAt, nIndex, noSamples, poisPmf, summary,
} from './lesson-demos/stats/distributions-math.ts';

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('binom-poisson: the numbers of the lesson', () => {
  assert.equal(binomPmf(100, 0.04, 4).toFixed(4), '0.1994');
  assert.ok(near(binomPmf(100, 0.04, 0), 0.0169, 0.0001), 'none click: about 1.7%');
  assert.ok(near(1 - cdf({ kind: 'binom', n: 100, p: 0.04 }, 10), 0.0022, 0.0001), 'more than 10: about 0.2%');
  let s = 0;
  for (let k = 0; k <= 1000; k++) s += binomPmf(1000, 0.99, k);
  assert.ok(near(s, 1, 1e-9), 'n = 1000 without overflow');
  assert.ok(near(poisPmf(4, 4), 0.1954, 0.0001));
});

test('binom-poisson: the axis and the n slider', () => {
  assert.equal(axisMax({ kind: 'binom', n: 100, p: 0.04 }), 15);
  assert.equal(axisMax({ kind: 'binom', n: 10, p: 0.5 }), 10, 'not past n');
  assert.equal(axisMax({ kind: 'poisson', lambda: 20 }), 38);
  assert.equal(axisMax({ kind: 'binom', n: 1000, p: 0.5 }), Math.ceil(500 + 4 * Math.sqrt(250)));
  assert.equal(N_VALUES[0], 1);
  assert.equal(nAt(199), 200);
  assert.equal(nAt(200), 250);
  assert.equal(nAt(N_VALUES.length - 1), 1000);
  assert.equal(nAt(nIndex(1000)), 1000);
  assert.equal(nAt(nIndex(100)), 100);
});

test('binom-poisson:overlay: the largest gap shrinks as n grows and p shrinks', () => {
  assert.ok(near(maxDiff(100, 0.04), 0.004, 0.0005));
  assert.ok(near(maxDiff(10, 0.4), 0.055, 0.001));
  assert.ok(maxDiff(1000, 0.004) < 0.0004);
});

test('clt-sampler: densities, the summary and the cap', () => {
  const rand = (() => { let x = 0.123; return () => (x = (x * 9301 + 0.49297) % 1); })();
  let s = addSamples(noSamples('dice', 5), 2000, rand);
  const h = histogram(s);
  assert.equal(h.bars.length, 26, 'one bar per k/5 from 1 to 6');
  assert.ok(near(h.bars.reduce((a, b) => a + b.density * b.width, 0), 1, 1e-9), 'the bars are a density');
  const e = histogram(addSamples(noSamples('exp', 30), 500, rand));
  assert.equal(e.bars.length, 40);
  assert.ok(near(e.bars.reduce((a, b) => a + b.density * b.width, 0) + 0, 1 - e.outside / 500, 1e-9));
  const one = histogram(addSamples(noSamples('lottery', 1), 1, () => 0.05));
  assert.deepEqual(one.bars.map(b => b.density), [0, 1]);
  assert.equal(summary(noSamples('dice', 1)).mean, null);
  s = addSamples(noSamples('lottery', 30), 12000, rand);
  assert.equal(s.sums.length, MAX_DRAWS);
  const st = summary(s);
  assert.ok(near(st.mean, 0.1, 0.01) && near(st.sd, 0.3 / Math.sqrt(30), 0.01));
});

test('clt-sampler: the population labels in en and zh have no Japanese', async () => {
  const { POPULATIONS } = await import('./lesson-demos/stats/distributions-math.ts');
  assert.equal(POPULATIONS.dice.label.ja, 'サイコロ');
  for (const p of Object.values(POPULATIONS)) {
    assert.ok(p.label.en && p.label.zh);
    assert.ok(!/[\u3040-\u30ff\u3400-\u9fff]/.test(p.label.en) && !/[\u3040-\u30ff]/.test(p.label.zh));
  }
});
