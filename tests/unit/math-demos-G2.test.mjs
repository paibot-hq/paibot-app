import assert from 'node:assert/strict';
import test from 'node:test';
import * as indep from '../../src/components/math-lesson-demos/combinatorics/independent-math.ts';
import * as dice from '../../src/components/math-lesson-demos/combinatorics/probability-math.ts';
import * as arr from '../../src/components/math-lesson-demos/counting/arrangements-math.ts';
import * as avg from '../../src/components/math-lesson-demos/data/average-math.ts';
import * as med from '../../src/components/math-lesson-demos/data/median-range-math.ts';
import * as cubic from '../../src/components/math-lesson-demos/expansion/cubic-math.ts';
import * as formulas from '../../src/components/math-lesson-demos/expansion/formulas-math.ts';
import * as sumdiff from '../../src/components/math-lesson-demos/expansion/sum-difference-math.ts';
import * as dist from '../../src/components/math-lesson-demos/expression/distribute-math.ts';
import * as freq from '../../src/components/math-lesson-demos/frequency/frequency-math.ts';
import * as hist from '../../src/components/math-lesson-demos/graphs/histogram-math.ts';
import * as line from '../../src/components/math-lesson-demos/graphs/line-graph-math.ts';
import * as pie from '../../src/components/math-lesson-demos/graphs/pie-band-math.ts';
import * as amgm from '../../src/components/math-lesson-demos/identities/inequality-proof-math.ts';
import * as lin from '../../src/components/math-lesson-demos/inequality/linear-math.ts';
import * as quad from '../../src/components/math-lesson-demos/inequality/quadratic-math.ts';
import * as bal from '../../src/components/math-lesson-demos/linear-equation/basic-math.ts';
import * as logic from '../../src/components/math-lesson-demos/logic/conditions-math.ts';
import * as eqv from '../../src/components/math-lesson-demos/mapping/equivalence-math.ts';
import * as inj from '../../src/components/math-lesson-demos/mapping/injective-math.ts';
import * as quart from '../../src/components/math-lesson-demos/quartiles/quartiles-math.ts';
import * as samp from '../../src/components/math-lesson-demos/sampling/population-sample-math.ts';
import * as venn from '../../src/components/math-lesson-demos/sets/venn-math.ts';
import * as sim from '../../src/components/math-lesson-demos/simultaneous/elimination-math.ts';
import * as tape from '../../src/components/math-lesson-demos/unknowns/box-math.ts';

// The pure helpers of group G2's math lesson demos: the numbers the lessons quote, the presets, and the edges.

test('combinatorics/independent:paths: nCr orders and p^r(1 − p)^(n − r)', () => {
  const o = indep.orders(4);
  assert.equal(o.length, 16);
  assert.equal(o.filter(x => x.filter(Boolean).length === 2).length, 6);
  assert.deepEqual(o[0], [false, false, false, false], 'no ○ first');
  assert.deepEqual(indep.orders(2).map(x => x.map(h => (h ? 'o' : 'x')).join('')), ['xx', 'ox', 'xo', 'oo']);
  const start = indep.repeated(4, 2, 'p08');
  assert.equal(indep.dec(start.one, 4), '0.0256');
  assert.equal(indep.dec(start.total, 4), '0.1536');
  // The lesson: 6 tosses, exactly 2 heads, 15/64.
  assert.deepEqual(indep.repeated(6, 2, 'half').totalFrac, [15, 64]);
  for (const p of ['half', 'p03', 'p08']) for (let n = 2; n <= 6; n++) {
    assert.ok(Math.abs(indep.distribution(n, p).reduce((s, x) => s + x, 0) - 1) < 1e-12);
    assert.equal(indep.repeated(n, 0, p).c, 1);
    assert.equal(indep.repeated(n, n, p).c, 1);
  }
});

test('combinatorics/probability:dice-grid: the six events and "sum 10 or more, or doubles"', () => {
  assert.deepEqual(dice.counts('sum10', 'doubles'), { a: 6, b: 6, both: 2, union: 10 });
  assert.equal(dice.over36(10), '10/36 = 5/18');
  assert.equal(dice.over36(36), '36/36 = 1');
  assert.equal(dice.over36(0), '0/36 = 0');
  const n = Object.fromEntries(dice.EVENT_KEYS.map(k => [k, dice.counts(k, k).a]));
  assert.deepEqual(n, { sum7: 6, sum10: 6, doubles: 6, six: 11, bigEven: 18, prod6: 14 });
  assert.equal(dice.counts('sum7', 'doubles').both, 0, 'exclusive');
  assert.deepEqual(dice.counts('six', 'six'), { a: 11, b: 11, both: 11, union: 11 });
});

test('counting/arrangements:tree: leaves and the product', () => {
  assert.equal(arr.leaves(3, 3).length, 6);
  assert.deepEqual(arr.leaves(3, 3)[1], [0, 2, 1], 'ACB second');
  assert.deepEqual(arr.product(3, 3, false), { factors: [3, 2, 1], total: 6, dropped: 0 });
  assert.deepEqual(arr.product(3, 2, true), { factors: [2, 2], total: 4, dropped: 2 }, '0, 1, 2: two cards with no 0 in front');
  assert.equal(arr.allowed(4, 2), true);
  assert.equal(arr.allowed(4, 3), false);
  assert.equal(arr.allowed(4, 4), false, 'the quick check (all 4) is not drawn');
  assert.equal(arr.leaves(4, 2).length, 12);
});

test('data/average:level-bars and data/median-range:pull-mean', () => {
  assert.equal(avg.total(avg.START), 20);
  assert.equal(avg.tenths(avg.mean(avg.START)), '4');
  assert.equal(avg.tenths(avg.mean(avg.PRESETS.zero)), '3');
  assert.equal(avg.tenths(avg.mean(avg.PRESETS.one)), '3.2');
  assert.equal(med.median(med.values(28)), 3);
  assert.equal(med.tenths(med.mean(med.values(28))), '8');
  assert.equal(med.tenths(med.mean(med.values(4))), '3.2');
  assert.equal(med.tenths(med.mean(med.values(30))), '8.4');
  for (let v = 4; v <= 30; v++) assert.equal(med.median(med.values(v)), 3);
});

test('expansion: the area formulas, the cut square and the cube', () => {
  assert.deepEqual(formulas.expandText(4, 6), ['(x + 4)(x + 6)', 'x² + 6x + 4x + 24', 'x² + 10x + 24']);
  assert.deepEqual(formulas.expandText(1, 9), ['(x + 1)(x + 9)', 'x² + 9x + x + 9', 'x² + 10x + 9']);
  assert.equal(formulas.mergeText(4, 6), '6x + 4x = 10x');
  assert.deepEqual(formulas.squareText(2), ['(x + 2)²', 'x² + 2x + 2x + 4', 'x² + 4x + 4']);
  assert.deepEqual(formulas.factorText(7), ['x² + 14x + 49', 'x² + 7x + 7x + 49', '(x + 7)²']);
  assert.deepEqual(formulas.factorText(1), ['x² + 2x + 1', 'x² + x + x + 1', '(x + 1)²']);
  assert.ok((formulas.X_MAX + formulas.A_MAX) * formulas.UNIT <= 272);
  assert.deepEqual(sumdiff.cutText(6, 2), { before: 'a² − b² = 36 − 4 = 32', after: '(a + b)(a − b) = 8 × 4 = 32' });
  assert.equal(sumdiff.cutText(10, 4).after, '(a + b)(a − b) = 14 × 6 = 84', 'the quick check');
  assert.equal(sumdiff.cutText(10, 3, ['x', 'a']).before, 'x² − a² = 100 − 9 = 91');
  assert.equal(sumdiff.unit(10, 9), 15);
  assert.equal(sumdiff.unit(6, 2), 24);
  assert.equal(sumdiff.clampB(3, 5), 2);
  for (let a = 2; a <= 10; a++) for (let b = 1; b < a; b++) {
    const u = sumdiff.unit(a, b);
    assert.ok(a * u <= 300 && (a + b) * u <= 300);
  }
  const p = cubic.pieces(3, 1);
  assert.equal(p.length, 8);
  const sum = p.reduce((s, x) => s + x.size[0] * x.size[1] * x.size[2], 0);
  assert.equal(sum, 64);
  assert.deepEqual(cubic.KINDS.map(k => cubic.COUNT[k] * cubic.volume(k, 3, 1)), [27, 27, 9, 1]);
  assert.deepEqual(cubic.KINDS.map(k => p.filter(x => x.kind === k).length), [1, 3, 3, 1]);
  assert.equal(cubic.num(cubic.volume('ab2', 4, 0.5)), '1');
  assert.equal(cubic.num(cubic.volume('b3', 1.5, 0.5)), '0.125');
  assert.equal(cubic.num(3 * cubic.volume('a2b', 1.5, 2.5)), '16.875');
});

test('expression/distribute:area', () => {
  assert.deepEqual(dist.distributeText(5, 'x', 2), { top: '5(x + 2) = 5x + 10', bottom: null });
  assert.deepEqual(dist.distributeText(7, 'x', 1), { top: '7(x + 1) = 7x + 7', bottom: null });
  assert.equal(dist.distributeText(3, 4, 6).top, '3 × (4 + 6) = 30');
  assert.equal(dist.distributeText(3, 4, 6).bottom, '3×4 + 3×6 = 12 + 18 = 30');
  assert.ok(18 * dist.UNIT <= 306);
});

test('frequency/frequency:bin-width and graphs/histogram:bin-width: classes', () => {
  assert.deepEqual(freq.classes(freq.DATA, 0, 5).map(c => c.count), [3, 6, 5, 4, 2]);
  assert.equal(freq.classes(freq.DATA, 0, 2).length, 13);
  assert.equal(freq.classes(freq.DATA, 0, 10).length, 3);
  for (const w of freq.WIDTHS) assert.equal(freq.classes(freq.DATA, 0, w).reduce((s, c) => s + c.count, 0), 20);
  assert.deepEqual([2, 5, 10].map(w => Math.max(...freq.classes(freq.DATA, 0, w).map(c => c.count))), [3, 6, 9]);
  assert.equal(freq.classIndex(5, 0, 5), 1, '5 min goes in 5–10');
  const poly = freq.polygon(freq.classes(freq.DATA, 0, 2));
  assert.deepEqual(poly[0], [-1, 0]);
  assert.deepEqual(poly.at(-1), [27, 0]);
  assert.deepEqual(freq.polygon(freq.classes(freq.DATA, 0, 10)).at(-1), [35, 0]);
  assert.deepEqual(hist.classes(5).map(c => c.count), [2, 5, 8, 6, 3]);
  assert.deepEqual([2, 5, 10].map(w => hist.classes(w).length), [13, 5, 3]);
  assert.deepEqual([2, 5, 10].map(hist.yTop), [4, 8, 14]);
  for (const w of hist.WIDTHS) assert.equal(hist.classes(w).reduce((s, c) => s + c.count, 0), 24);
});

test('graphs/line-graph:stretch: the scales and the differences', () => {
  assert.deepEqual(line.diffs(), [3, 5, 4, 1, -4]);
  assert.equal(line.biggest(), 1, '8 to 10 o\'clock');
  for (const s of line.SCALES) {
    for (const t of line.TEMPS) { const h = line.height(s, t); assert.ok(h > 0 && h < line.AXIS); }
    const hs = s.labels.map(v => line.height(s, v));
    for (let i = 1; i < hs.length; i++) assert.ok(hs[i] - hs[i - 1] >= 22, `labels 22px apart (${s.labels[i]})`);
    assert.equal(line.height(s, s.top), line.AXIS);
  }
  assert.ok(Math.abs(line.height(line.SCALES[1], 12) - (24 + 17.6)) < 1e-9);
  assert.ok(Math.abs(line.height(line.SCALES[2], 25) - (200 - 11)) < 1e-9);
});

test('graphs/pie-band:band-pie: rounding and the adjustment', () => {
  assert.deepEqual(pie.percents(pie.START).shown, [38, 28, 22, 12]);
  assert.equal(pie.percents(pie.START).fixed, null);
  const over = pie.percents(pie.PRESETS.over);
  assert.deepEqual(over.shown, [40, 29, 23, 9]);
  assert.equal(over.sum, 101);
  assert.deepEqual(over.adjusted, [39, 29, 23, 9]);
  const three = pie.percents(pie.PRESETS.three);
  assert.deepEqual(three.shown, [33, 33, 33, 0]);
  assert.deepEqual(three.adjusted, [34, 33, 33, 0]);
  assert.deepEqual(pie.order(pie.PRESETS.three), [0, 1, 2]);
  const odd = pie.percents([1, 1, 1, 5]);
  assert.deepEqual(odd.shown, [13, 13, 13, 63]);
  assert.deepEqual(odd.adjusted, [13, 13, 13, 61]);
  assert.deepEqual(pie.order([5, 9, 9, 2]), [1, 2, 0, 3]);
});

test('identities/inequality-proof:rectangle: AM ≥ GM', () => {
  assert.equal(amgm.num(amgm.fence(2)), '20');
  assert.equal(amgm.num(amgm.fence(4)), '16');
  assert.equal(amgm.num(amgm.am(4)), '4');
  assert.equal(amgm.num(amgm.gm(4.5)), '4');
  assert.equal(amgm.num(amgm.am(1)), '8.5');
  assert.equal(amgm.num(amgm.am(16)), '8.5');
  assert.equal(amgm.num(amgm.other(3)), '5.33');
  for (let x = 1; x <= 16; x += 0.5) assert.ok(amgm.am(x) >= amgm.gm(x) - 1e-12 && amgm.fence(x) >= 16 - 1e-12);
});

test('inequality/linear:flip', () => {
  assert.equal(lin.sign(1, 4), '<');
  assert.equal(lin.sign(-1, -4), '>');
  assert.equal(lin.sign(2 * 1, 2 * 4), '<');
  assert.equal(lin.sign(0 * 1, 0 * 4), '=');
  assert.equal(lin.num(-0.5), '−0.5');
  assert.equal(lin.num(-0), '0');
  assert.equal(lin.snap(6.2), 5);
  assert.equal(lin.snap(1.26), 1.5);
});

test('inequality/quadratic:shift: discriminant, roots, solutions', () => {
  assert.equal(quad.disc(3), 4);
  assert.deepEqual(quad.exact(3), ['1', '3']);
  assert.deepEqual(quad.solve(3, '<'), { kind: 'between', lo: '1', hi: '3', closed: false });
  assert.deepEqual(quad.solve(3, '>='), { kind: 'outside', lo: '1', hi: '3', closed: true });
  assert.deepEqual(quad.solve(4, '>'), { kind: 'allBut2' });
  assert.deepEqual(quad.solve(4, '>='), { kind: 'all' });
  assert.deepEqual(quad.solve(4, '<'), { kind: 'none' });
  assert.deepEqual(quad.solve(4, '<='), { kind: 'only2' });
  assert.deepEqual(quad.solve(6, '>'), { kind: 'all' });
  assert.deepEqual(quad.solve(6, '<='), { kind: 'none' });
  assert.deepEqual(quad.exact(0), ['0', '4']);
  assert.deepEqual(quad.exact(3.5), ['2 − √0.5', '2 + √0.5']);
  const r = quad.roots(-2);
  assert.equal(quad.num(r.lo), '−0.45');
  assert.equal(quad.num(r.hi), '4.45');
  const r1 = quad.roots(1); // discriminant step: k = 1 (5 m)
  assert.equal(quad.disc(1), 12);
  assert.equal(quad.num(r1.lo), '0.27');
  assert.equal(quad.num(r1.hi), '3.73');
  assert.equal(quad.roots(5), null);
  // Trailing zeros dropped: the vertex at k = 3.5 is (2, −0.5).
  assert.equal(quad.num(3.5 - 4), '−0.5');
  assert.equal(quad.num(1.5), '1.5');
  assert.equal(quad.num(-2), '−2');
});

test('linear-equation/basic:balance', () => {
  assert.deepEqual(bal.PRESETS.map(bal.solution), [40, 20, 10]);
  for (const p of bal.PRESETS) assert.equal(p.la * bal.solution(p) + p.lb, p.ra * bal.solution(p) + p.rb, 'level');
  assert.equal(bal.equation(bal.PRESETS[0]), '6x + 40 = 2x + 200');
  assert.equal(bal.equation({ la: 4, lb: 0, ra: 0, rb: 160 }), '4x = 160');
  assert.equal(bal.equation({ la: 1, lb: 0, ra: 0, rb: 0 }), 'x = 0');
  assert.deepEqual(bal.divisible({ la: 4, lb: 0, ra: 0, rb: 160 }), { k: 4, m: 160, boxesLeft: true });
  assert.equal(bal.divisible({ la: 4, lb: 40, ra: 0, rb: 200 }), null);
  // 3x + 50 = 7x + 10 ends with the boxes on the right: "10 = x", read again as "x = 10".
  const p3 = bal.PRESETS[2];
  assert.equal(bal.equation(p3), '3x + 50 = 7x + 10');
  const end = { la: 0, lb: 40 / 4, ra: 1, rb: 0 };
  assert.equal(bal.equation(end), '10 = x');
  assert.equal(bal.flipped(end), 'x = 10');
  assert.equal(bal.flipped({ la: 1, lb: 0, ra: 0, rb: 40 }), null);
});

test('logic/conditions:intervals: inclusion, counterexamples, verdicts', () => {
  const { P, Q } = logic.PRESETS.sufficient;
  assert.deepEqual(logic.inside(P, Q), { holds: true });
  assert.deepEqual(logic.inside(Q, P), { holds: false, x: -2 }, 'the lesson\'s x = −2');
  assert.equal(logic.verdict(P, Q), 'sufficient');
  assert.equal(logic.verdict(logic.PRESETS.necessary.P, logic.PRESETS.necessary.Q), 'necessary');
  assert.equal(logic.verdict(logic.PRESETS.both.P, logic.PRESETS.both.Q), 'both');
  const n = logic.PRESETS.neither;
  assert.equal(logic.verdict(n.P, n.Q), 'neither');
  assert.deepEqual(logic.inside(n.P, n.Q), { holds: false, x: -1.5 }, 'midpoint of (−3, 0]');
  assert.deepEqual(logic.inside(n.Q, n.P), { holds: false, x: 2.5 }, 'midpoint of [1, 4)');
  const iv = (lo, lk, hi, hk) => ({ lo: { at: lo, kind: lk }, hi: { at: hi, kind: hk } });
  // An end included in one and not the other: the single point.
  assert.deepEqual(logic.inside(iv(0, 'in', 4, 'in'), iv(0, 'out', 4, 'in')), { holds: false, x: 0 });
  assert.deepEqual(logic.inside(iv(0, 'out', 4, 'in'), iv(0, 'in', 4, 'in')), { holds: true });
  // Unbounded parts: 1 inside the end, or 0.5 at the edge of the view.
  assert.deepEqual(logic.inside(iv(0, 'inf', 4, 'in'), iv(-5, 'in', 5, 'in')), { holds: false, x: -5.5 });
  assert.deepEqual(logic.inside(iv(-5, 'in', 5, 'inf'), iv(-5, 'in', 5, 'in')), { holds: false, x: 5.5 });
  assert.deepEqual(logic.inside(iv(-5, 'in', 3, 'inf'), iv(-5, 'in', 5, 'in')), { holds: false, x: 5.5 });
  assert.deepEqual(logic.inside(iv(-5, 'in', 1, 'inf'), iv(-5, 'in', 3, 'out')), { holds: false, x: 4 });
  assert.equal(logic.intervalText(P), '−1 < x < 2');
  assert.equal(logic.intervalText(Q), 'x < 3');
  assert.equal(logic.intervalText(iv(0, 'in', 4, 'inf')), 'x ≥ 0');
  assert.equal(logic.intervalText(iv(0, 'inf', 4, 'inf')), null);
  // A counterexample always lies in A and not in B, inside −6..6.
  const kinds = ['in', 'out', 'inf'];
  for (let t = 0; t < 4000; t++) {
    const r = k => kinds[(t * 7 + k * 13 + (t >> k)) % 3];
    const a = -5 + ((t * 3) % 10), b = a + 1 + (t % (5 - a + 1 || 1));
    const c = -5 + ((t * 5) % 10), d = c + 1 + ((t >> 2) % (5 - c + 1 || 1));
    if (b > 5 || d > 5) continue;
    const A = iv(a, r(1), b, r(2)), B = iv(c, r(3), d, r(4));
    const res = logic.inside(A, B);
    if (!res.holds) {
      assert.ok(logic.contains(A, res.x) && !logic.contains(B, res.x), JSON.stringify([A, B, res.x]));
      assert.ok(res.x >= -6 && res.x <= 6);
    }
  }
});

test('logic/conditions:intervals: an end set to "none" does not hold the other end back', () => {
  const iv = (lo, loK, hi, hiK) => ({ lo: { at: lo, kind: loK }, hi: { at: hi, kind: hiK } });
  // The default Q is x < 3 with its left end hidden at −3: its right end now goes left past −2 (it used to stop there).
  const Q = logic.PRESETS.sufficient.Q;
  assert.equal(logic.moveEnd(Q, 'hi', -4.5).hi.at, -4.5);
  assert.equal(logic.moveEnd(Q, 'hi', -9).hi.at, -5, 'kept in −5..5');
  // With both ends shown, the gap of 1 still holds.
  assert.equal(logic.moveEnd(iv(-1, 'out', 2, 'out'), 'hi', -3).hi.at, 0);
  assert.equal(logic.moveEnd(iv(-1, 'out', 2, 'out'), 'lo', 4).lo.at, 1);
  // Tapping cycles in → out → none → in.
  let I = iv(0, 'in', 4, 'in');
  I = logic.cycleEnd(I, 'lo'); assert.equal(I.lo.kind, 'out');
  I = logic.cycleEnd(I, 'lo'); assert.equal(I.lo.kind, 'inf');
  // Back from "none": the hidden place (0) is put back where it fits the other end.
  const moved = logic.moveEnd(I, 'hi', -3);
  const back = logic.cycleEnd(moved, 'lo');
  assert.deepEqual(back, iv(-4, 'in', -3, 'in'));
  assert.deepEqual(logic.cycleEnd(logic.cycleEnd(logic.cycleEnd(iv(0, 'in', 4, 'in'), 'lo'), 'lo'), 'lo'), iv(0, 'in', 4, 'in'), 'old place kept when it fits');
  // No room left of −5: the other end moves in.
  assert.deepEqual(logic.cycleEnd(iv(2, 'inf', -5, 'out'), 'lo'), iv(-5, 'in', -4, 'out'));
  assert.deepEqual(logic.cycleEnd(iv(5, 'in', 0, 'inf'), 'hi'), iv(4, 'in', 5, 'in'));
});

test('mapping/injective:arrows', () => {
  const start = inj.judge([1, 0, 1], 3);
  assert.equal(start.injective, false);
  assert.deepEqual(start.clash, { y: 1, xs: [1, 3] }, 'f(1) = f(3) = b');
  assert.equal(start.surjective, false);
  assert.equal(start.missed, 2, 'c is left out');
  const counts = inj.judge([0, 1, 0], 2);
  assert.equal(counts.injective, false);
  assert.equal(counts.surjective, true);
  assert.deepEqual(inj.judge([2, 0, 1], 3), { ...inj.judge([2, 0, 1], 3), injective: true, surjective: true });
  assert.deepEqual(inj.resizeX([1, 0, 1], 4), [1, 0, 1, 0]);
  assert.deepEqual(inj.resizeY([1, 2, 0], 2), [1, 0, 0]);
});

test('mapping/equivalence:relation: laws, counterexamples, classes', () => {
  const s = eqv.laws(eqv.START);
  assert.equal(s.reflexive, null);
  assert.deepEqual(s.symmetric, [2, 4], '(2, 4) without (4, 2)');
  assert.equal(s.transitive, null);
  const sym = eqv.symmetrize(eqv.START);
  assert.equal(eqv.laws(sym).equivalence, true);
  assert.deepEqual(eqv.classes(sym), [[1, 3], [2, 4]]);
  const p = eqv.laws(eqv.PARTITION_START);
  assert.equal(p.equivalence, true);
  assert.deepEqual(eqv.classes(eqv.PARTITION_START), [[1, 4], [2], [3]]);
  assert.equal(eqv.size(eqv.PARTITION_START), 6);
  assert.equal(eqv.classes(eqv.PARTITION_START).reduce((t, c) => t + c.length ** 2, 0), 6);
  const empty = eqv.fromPairs([]);
  assert.equal(eqv.laws(empty).reflexive, 1);
  assert.equal(eqv.laws(eqv.fromPairs([[1, 2], [2, 3]])).transitive.join(), '1,2,3');
});

test('quartiles/quartiles:halves: the junior-high quartiles and the presets', () => {
  const q = quart.quartiles(quart.START);
  assert.deepEqual([q.q1, q.q2, q.q3, q.q3 - q.q1, q.min, q.max], [16, 21, 25, 9, 12, 31]);
  const e = quart.quartiles(quart.PRESETS.even);
  assert.deepEqual([e.q1, e.q2, e.q3, e.q3 - e.q1], [10.5, 18, 29, 18.5]);
  const o = quart.quartiles(quart.PRESETS.odd);
  assert.deepEqual([o.q1, o.q2, o.q3], [11, 22, 32.5]);
  const f = quart.quartiles(quart.PRESETS.far);
  assert.deepEqual([f.q1, f.q2, f.q3], [16, 21, 25]);
  const m = quart.quartiles(quart.PRESETS.middle);
  assert.deepEqual([m.q1, m.q2, m.q3, m.min, m.max], [13, 18, 25, 5, 40]);
  assert.deepEqual(quart.quartiles([7, 9, 10, 12, 15, 17, 18, 20, 23]).q1, 9.5, 'the lesson\'s step 2');
  assert.equal(quart.freeSpot(quart.START), 26);
  assert.equal(quart.freeSpot([25]), 24);
  assert.equal(quart.num(10.5), '10.5');
  assert.equal(quart.num(16), '16');
});

test('sampling: the bead box, draws and bins', () => {
  const rng = samp.seeded(1);
  const b = samp.box(300, true, rng);
  assert.equal(b.filter(Boolean).length, 300);
  const top = samp.box(300, false);
  assert.ok(top.slice(0, 300).every(Boolean) && !top[300]);
  const d = samp.draw(200, true, samp.seeded(2));
  assert.equal(new Set(d).size, 200);
  assert.ok(d.every(i => i >= 0 && i < 1000));
  assert.deepEqual(samp.draw(10, false), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(samp.redEstimate(65, 200), 325);
  assert.equal(samp.bin(325, 50, 20), 7, 'a boundary goes to the upper bin');
  assert.equal(samp.bin(1000, 50, 20), 20);
  assert.equal(samp.bin(0, 50, 20), 0);
  assert.equal(samp.totalEstimate(100, 100, 8), 1250);
  assert.equal(samp.bin(1250, 100, 31), 13);
  assert.equal(samp.totalEstimate(100, 50, 1), 5000);
  assert.equal(samp.bin(5000, 100, 31), 31, 'past 3000');
  assert.equal(samp.totalEstimate(100, 100, 3), 3333);
  assert.equal(samp.bin(3333, 100, 31), 31);
  assert.equal(samp.totalEstimate(100, 20, 3), 667);
  assert.equal(samp.totalEstimate(100, 20, 0), null);
  // The lesson's example: 600 × 18/50 = 216.
  assert.equal(600 * 18 / 50, 216);
});

test('sets/venn:counts: regions stay non-negative', () => {
  assert.deepEqual(venn.regions(venn.START), { onlyA: 13, both: 5, onlyB: 10, neither: 2 });
  assert.deepEqual(venn.abRange(venn.START), { lo: 3, hi: 15 });
  let c = venn.setCount(venn.START, 'a', 30);
  assert.equal(c.ab, 15, 'n(A∩B) moves up to n(A) + n(B) − n(U)');
  c = venn.setCount(venn.START, 'b', 2);
  assert.equal(c.ab, 2);
  assert.equal(venn.setCount(venn.START, 'u', 10).u, 28, 'n(U) stops at n(A) + n(B) − n(A∩B)');
  for (let t = 0; t < 2000; t++) {
    const keys = ['u', 'a', 'b', 'ab'];
    c = venn.setCount(t ? c : venn.START, keys[t % 4], (t * 37) % 100);
    const r = venn.regions(c);
    assert.ok(Object.values(r).every(v => v >= 0), JSON.stringify(c));
    assert.equal(r.onlyA + r.both + r.onlyB + r.neither, c.u);
    assert.ok(c.u >= 10 && c.u <= 99);
  }
});

test('simultaneous/elimination:combine', () => {
  const [top, bottom] = sim.PRESETS[0];
  assert.equal(sim.eqText(sim.combine(top, bottom, 'add')), '3x + 2y = 4');
  const r = sim.combine(top, sim.times(bottom, 3), 'add');
  assert.equal(sim.eqText(sim.times(bottom, 3)), '3x − 3y = 9');
  assert.equal(sim.eqText(r), '5x = 10');
  assert.deepEqual(sim.solveRest(r, top), { gone: 'y', letter: 'x', coef: 5, value: '2', other: 'y', otherValue: '−1' });
  const [t2, b2] = sim.PRESETS[1];
  const d = sim.combine(sim.times(t2, 2), sim.times(b2, 3), 'bottomMinus');
  assert.equal(sim.eqText(d), 'x = 2');
  assert.equal(sim.solveRest(d, t2).otherValue, '1');
  const u = sim.combine(sim.times(t2, 2), sim.times(b2, 3), 'topMinus');
  assert.equal(sim.eqText(u), '−x = −2');
  assert.equal(sim.solveRest(u, t2).value, '2');
  assert.equal(sim.solveRest(sim.combine(top, bottom, 'add'), top), null);
  assert.equal(sim.frac(6, -4), '−3/2');
  assert.equal(sim.stepMultiplier(-1, 1), 1);
  assert.equal(sim.stepMultiplier(4, 1), null);
  // No coefficient pair vanishes together, and the lines stay short.
  for (const [t, b] of sim.PRESETS) for (const m1 of sim.MULTIPLIERS) for (const m2 of sim.MULTIPLIERS) for (const op of ['add', 'topMinus', 'bottomMinus']) {
    const e = sim.combine(sim.times(t, m1), sim.times(b, m2), op);
    assert.ok(e[0] !== 0 || e[1] !== 0);
    assert.ok(sim.eqText(e).length <= 16, sim.eqText(e));
    const s = sim.solveRest(e, t);
    if (s) { // the values solve both equations
      const val = v => { const [p, q] = v.replace('−', '-').split('/').map(Number); return p / (q || 1); };
      const x = s.letter === 'x' ? val(s.value) : val(s.otherValue), y = s.letter === 'y' ? val(s.value) : val(s.otherValue);
      assert.ok(Math.abs(t[0] * x + t[1] * y - t[2]) < 1e-9 && Math.abs(b[0] * x + b[1] * y - b[2]) < 1e-9);
    }
  }
});

test('unknowns/box:tape', () => {
  assert.equal(tape.box('add', 25, 60), 35);
  assert.equal(tape.box('sub', 30, 45), 75);
  assert.equal(tape.box('subFrom', 75, 40), 35);
  assert.equal(tape.box('mul', 3, 24), 8);
  for (const m of tape.MODES) assert.ok(tape.valid(m, tape.START[m].a, tape.START[m].b), m);
  assert.equal(tape.valid('add', 25, 101), false);
  assert.equal(tape.valid('add', 56, 60), false, '□ under 5');
  assert.equal(tape.valid('sub', 60, 45), false, 'whole over 100');
  assert.equal(tape.valid('mul', 3, 25), false);
  assert.equal(tape.valid('mul', 9, 81), true);
  assert.deepEqual(tape.backward('add', 15, 42), [42, '−', 15]);
  assert.equal(42 - 15, 27);
});

test('unknowns/box:tape: holding a button keeps stepping by 5 from the latest value', () => {
  // A held button calls the step again and again, each time from the value the last tick left (the review's must: it used
  // to recompute 25 + 5 from the value at pointerdown and stay at 30).
  let v = { a: 25, b: 60 };
  const seen = [];
  for (let i = 0; i < 3; i++) { v = tape.stepAB('add', v.a, v.b, 'a', 1, true); seen.push(v.a); }
  assert.deepEqual(seen, [30, 35, 40]);
  // The hold stops where the next step cannot be shown (□ = 60 − a must stay 5 or more).
  let w = { a: 50, b: 60 }, n = 0;
  for (let next; (next = tape.stepAB('add', w.a, w.b, 'a', 1, true)); n++) w = next;
  assert.deepEqual([w.a, n], [55, 1]);
  assert.deepEqual(tape.stepAB('add', 25, 60, 'b', -1, false), { a: 25, b: 59 });
  // × mode: a keeps □ (8) and b follows; b moves by a; a held button steps by 1.
  assert.deepEqual(tape.stepAB('mul', 3, 24, 'a', 1, true), { a: 4, b: 32 });
  assert.deepEqual(tape.stepAB('mul', 3, 24, 'b', 1, false), { a: 3, b: 27 });
  assert.equal(tape.stepAB('mul', 9, 81, 'b', 1, false), null);
});

test('graphs/pie-band: small band labels go on rows without overlapping each other or crossing leaders', () => {
  // four narrow segments side by side, labels much wider than the segments
  const labels = [{ cx: 10, w: 60 }, { cx: 20, w: 60 }, { cx: 30, w: 60 }, { cx: 40, w: 60 }];
  const out = pie.bandRows(labels, 320);
  const box = (k) => {
    const { x, anchor } = out[k], w = labels[k].w;
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return [left, left + w];
  };
  for (let a = 0; a < out.length; a++) {
    const [l, r] = box(a);
    assert.ok(l >= 0 && r <= 320, `label ${a} inside the frame`);
    for (let b = a + 1; b < out.length; b++) {
      const [l2, r2] = box(b);
      if (out[a].row === out[b].row) assert.ok(r <= l2 || r2 <= l, `labels ${a} and ${b} overlap`);
      // a leader runs from the band down to its own row: it must not cross a label on a higher row
      const [hi, lo] = out[a].row < out[b].row ? [a, b] : [b, a];
      if (out[hi].row < out[lo].row) {
        const [hl, hr] = box(hi);
        assert.ok(labels[lo].cx < hl - 2 || labels[lo].cx > hr + 2, `leader ${lo} crosses label ${hi}`);
      }
    }
  }
});

test('graphs/pie-band: spread keeps labels gap apart, in order, inside lo..hi', () => {
  const ys = pie.spread([100, 102, 104, 50], 30, 20, 140);
  const sorted = [ys[3], ys[0], ys[1], ys[2]];
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] >= 30 - 1e-9);
  assert.ok(Math.min(...ys) >= 20 - 1e-9 && Math.max(...ys) <= 140 + 1e-9);
  assert.deepEqual(pie.spread([10], 30, 20, 140), [20]);
});

test('quartiles: a press picks the nearest point within reach, or none', () => {
  const pts = [{ id: 1, x: 10, y: 10 }, { id: 2, x: 30, y: 10 }, { id: 3, x: 30, y: 40 }];
  assert.equal(quart.nearest(pts, 28, 12, 30), 2);
  assert.equal(quart.nearest(pts, 31, 35, 30), 3);
  assert.equal(quart.nearest(pts, 200, 200, 30), null);
});
