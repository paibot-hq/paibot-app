// The numbers behind the G3 math lesson demos (src/components/math-lesson-demos/<unit>/<item>-math.ts): the values the
// lesson text quotes, the presets, and the edge cases.
import test from 'node:test';
import assert from 'node:assert/strict';

const dir = '../../src/components/math-lesson-demos/';
const load = path => import(new URL(`${dir}${path}`, import.meta.url));
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('format: minus signs, decimals, fractions and polynomials', async () => {
  const f = await load('linear-function/kit/format.ts');
  assert.equal(f.dec(-3), '−3');
  assert.equal(f.dec(-0.0001), '0');
  assert.equal(f.dec(2.5), '2.5');
  assert.equal(f.fixed(0.0195, 4), '0.0195');
  assert.equal(f.frac(6, -4), '−3/2');
  assert.equal(f.frac(4, 2), '2');
  assert.equal(f.fracOrDec(0.5), '1/2');
  assert.equal(f.piText(2, 3), '2π/3');
  assert.equal(f.piText(4, 2), '2π');
  assert.equal(f.poly([[1, 'x²'], [-0.5, 'x'], [-3, '']]), 'x² − 0.5x − 3');
  assert.equal(f.poly([[0, 'x']]), '0');
  assert.equal(f.vec([1, -2]), '(1, −2)');
  assert.equal(f.snap(1.26, 0.5), 1.5);
});

test('linear functions: two lines meet, the line through two points, proportion', async () => {
  const eq = await load('linear-function/equations-math.ts');
  assert.deepEqual(eq.meet(1, 1, -2, 4), { kind: 'one', x: 1, y: 2 });
  assert.deepEqual(eq.meet(2, 1, 2, 3), { kind: 'parallel', gap: -2 });
  assert.deepEqual(eq.meet(2, 1, 2, 1), { kind: 'same' });
  assert.deepEqual(eq.rightExit(1, 1, 5), [4, 5]);
  const tp = await load('linear-function/two-points-math.ts');
  const t = tp.through([-3, 0], [3, 4]);
  assert.deepEqual([t.kind, t.slope, t.b], ['line', [2, 3], [2, 1]]);
  assert.deepEqual(tp.through([1, 2], [1, 5]), { kind: 'vertical', x: 1 });
  const pr = await load('linear-function/proportion-math.ts');
  assert.equal(pr.skipZero(0, 1, 0.5, -0.5), 0.5);
  assert.equal(pr.yOf('inverse', 6, 2), 3);
  assert.equal(pr.yOf('inverse', 6, 0), null);
});

test('y = ax²: where a line meets the parabola', async () => {
  const it = await load('square-function/intersection-math.ts');
  assert.equal(it.count(1, 2, -1), 1); // tangent: x² − 2x + 1 = 0
  assert.deepEqual(it.points(1, 0.5, 3), [[-1.5, 2.25], [2, 4]]);
  assert.equal(it.equation(1, 0.5, 3), 'x² − 0.5x − 3 = 0');
  assert.equal(it.count(1, 0, -1), 0);
});

test('quadratic functions: vertex form, expansion, the max and min on an interval', async () => {
  const qg = await load('quadratic-function/graph-math.ts');
  assert.equal(qg.vertexForm(1, 2, -1), 'y = (x − 2)² − 1');
  assert.equal(qg.expanded(1, 2, -1), 'y = x² − 4x + 3');
  assert.equal(qg.expanded(0.5, 1, 0), 'y = (1/2)x² − x + 1/2');
  const mm = await load('quadratic-function/max-min-math.ts');
  const e = mm.extremes(mm.FNS.bed, 1, 3);
  assert.deepEqual([e.max, e.min], [{ xs: [3], y: 21 }, { xs: [1], y: 9 }]);
  assert.deepEqual(mm.slide([0, 6], 5, 2), [4, 6]);
});

test('trigonometry: waves, radians, exact values, combining sin and cos', async () => {
  const tg = await load('trig/graph-math.ts');
  assert.equal(tg.openText(1, 2, 2, 0), 'y = sin(2x − π/3)');
  assert.equal(tg.periodText(2), 'π');
  assert.equal(tg.periodText(1 / 2), '4π');
  const rd = await load('trig/radian-math.ts');
  const ticks = rd.arcTicks(2 * Math.PI);
  assert.equal(ticks.marks.length, 6);
  near(ticks.rest, 0.28, 0.005);
  const tv = await load('trig/values-math.ts');
  assert.deepEqual(tv.trigText(4), { cos: '1/2', sin: '√3/2', tan: '√3', exact: true });
  assert.equal(tv.trigText(6).tan, null);
  const sy = await load('trig/synthesis-math.ts');
  assert.equal(sy.rText(1, 1), '√2');
  assert.equal(sy.rText(3, 4), '5');
  near(sy.alpha(Math.sqrt(3), 1), Math.PI / 6);
  assert.equal(sy.combinedText(Math.sqrt(3), 1), '2 sin(x + π/6)');
  assert.equal(sy.combinedText(1, 1), '√2 sin(x + π/4)');
});

test('vector spaces: coordinates in a basis', async () => {
  const b = await load('vector-space/basis-math.ts');
  const c = b.coords([2, 1], [-1, 1], [3, 3]); // the slanted basis: (3, 3) = 2b₁ + 1b₂
  assert.deepEqual([c.aText, c.bText, c.det], ['2', '1', 3]);
  assert.deepEqual([b.coords([1, 0], [0, 1], [3, 3]).aText, b.coords([1, 0], [0, 1], [3, 3]).bText], ['3', '3']);
  assert.equal(b.coords([2, 1], [-2, -1], [3, 3]), null);
  assert.equal(b.coords([1, 1], [1, -1], [7, 1]).a, 4); // the quick check below the demo
  assert.equal(b.coords([2, 1], [-1, 1], [0.5, 0]).aText, '1/6');
});

test('inner products: projection, remainder and orthonormal coordinates', async () => {
  const g = await load('inner-product/gram-schmidt-math.ts');
  const s = g.split([3, 1], [1, 3]);
  assert.deepEqual([s.coefRaw, s.coefText, s.projText, s.resText, s.check], ['6/10', '3/5', ['9/5', '3/5'], ['−4/5', '12/5'], 0]);
  near(s.proj[0], 1.8); near(s.res[0], -0.8); near(s.res[1], 2.4);
  assert.deepEqual(g.split([1, 2], [5, 0]).resText, ['4', '−2']); // the quick check
  assert.deepEqual(g.split([2, 1], [1, 3]).resText, ['−1', '2']); // the text's example
  assert.equal(g.split([2, 1], [-1, 2]).dot, 0);
  assert.deepEqual(g.split([2, 1], [4, 2]).res, [0, 0]);
  assert.equal(g.split([0, 0], [1, 1]), null);
  const o = await load('inner-product/orthogonal-math.ts');
  const [e1, e2] = o.onb(30);
  const [c1, c2] = o.coefs(e1, e2, [3, 2]);
  assert.equal(c1.toFixed(2), '3.60');
  assert.equal(c2.toFixed(2), '0.23');
  near(c1 * c1 + c2 * c2, 13);
  assert.equal(o.coefs([3 / 5, 4 / 5], [-4 / 5, 3 / 5], [5, 10])[0], 11); // the quick check
  assert.deepEqual(o.coefs(...o.onb(45), [1, -1]).map(c => Math.abs(c) < 1e-9 ? 0 : c)[0], 0);
});

test('linear maps: kernel and image, the matrix in another basis', async () => {
  const k = await load('linear-map/kernel-image-math.ts');
  const squash = k.MAPS[0];
  assert.deepEqual(k.apply(squash.A, [1, 0]), [1, 2]);
  for (const t of [-1, -0.25, 0.5, 1]) assert.deepEqual(k.apply(squash.A, [1 + t, t]), [1, 2]); // shifting along (1, 1)
  for (const m of k.MAPS) assert.equal(k.dim(m.ker) + k.dim(m.im), 2);
  const r = await load('linear-map/matrix-rep-math.ts');
  const mirror = r.MAPS[0].A;
  assert.deepEqual(r.rep(mirror, [1, 0], [0, 1]).text, [['0', '1'], ['1', '0']]);
  const along = r.rep(mirror, [1, 1], [1, -1]);
  assert.deepEqual([along.text, along.diagonal], [[['1', '0'], ['0', '−1']], true]);
  assert.deepEqual(r.rep([[3, 0], [0, 1]], [0, 1], [1, 0]).text, [['1', '0'], ['0', '3']]); // the quick check
  assert.deepEqual(r.rep(r.MAPS[1].A, [2, 1], [1, 1]).text, [['2', '1'], ['−1', '0']]); // shear: f(b₁) = (3, 1) = 2b₁ − b₂
  assert.equal(r.rep(mirror, [2, 1], [-2, -1]), null);
});

test('determinant: the column ranges and the six pieces', async () => {
  const d = await load('matrix/determinant-math.ts');
  assert.deepEqual(d.span(1), [-3, 3]);
  assert.deepEqual(d.span(2), [-3, 2]);
  assert.deepEqual(d.span(-3), [-1, 3]);
  const p = d.pieces(3, 1, 1, 2);
  assert.deepEqual([p.ok, p.det, p.rect, p.ac2, p.bd2, p.bc, p.rest], [true, 5, 12, 1.5, 1, 1, 5]);
  assert.equal(d.pieces(2, 1, 1, 2).det, 3);
  assert.equal(d.pieces(1, 2, 0.5, 1).det, 0);
  assert.equal(d.pieces(1, 3, 2, 1).ok, false); // det < 0
});

test('linear systems: row operations keep (3, −1); ranks decide the solutions', async () => {
  const e = await load('linear-system/elimination-math.ts');
  let M = e.START;
  for (const op of e.WALK) M = e.apply(M, op);
  assert.deepEqual(M.map(r => r.map(e.qText)), [['1', '0', '3'], ['0', '1', '−1']]);
  assert.ok(e.isRref(M));
  assert.deepEqual(e.WALK.map(e.opText), ['② − 3×①', '② × (−1/5)', '① − 2×②']);
  // every choice of operation keeps (3, −1) on both lines
  const ops = [{ kind: 'swap' }, ...e.K_CHOICES.flatMap(k => [0, 1].map(row => ({ kind: 'scale', row, k }))), ...e.C_CHOICES.flatMap(c => [0, 1].map(row => ({ kind: 'add', row, c })))];
  for (const op of ops) for (const row of e.apply(e.START, op)) near(e.qNum(row[0]) * 3 - e.qNum(row[1]) - e.qNum(row[2]), 0);
  let big = e.START;
  for (let i = 0; i < 5; i++) big = e.apply(big, { kind: 'scale', row: 0, k: [3, 1] });
  assert.ok(e.tooBig(big));
  const s = await load('linear-system/solutions-math.ts');
  assert.deepEqual(s.solve(1, 3), { rankA: 2, rankAb: 2, kind: 'one', x: 1, y: 1 });
  assert.equal(s.solve(4, 2).kind, 'none');
  assert.equal(s.solve(4, 2).rankAb, 2);
  assert.equal(s.solve(4, 6).kind, 'many');
  assert.deepEqual([s.solve(0, 4).x, s.solve(0, 4).y], [2, 0.5]); // ② is the vertical line x = 2
});

test('conics: foci sums and differences, focus and directrix', async () => {
  const c = await load('conic/ellipse-hyperbola-math.ts');
  const b = c.bOf('ellipse', 3, 2);
  near(b * b, 5);
  const [pf, pf2] = c.dists([2, 5 / 3], 2);
  near(pf + pf2, 6);
  for (const phi of [0.3, 1.2, 2.5, 4]) { const P = c.atAngle('ellipse', 3, b, phi); near(c.dists(P, 2).reduce((s, x) => s + x), 6); }
  const hb = c.bOf('hyperbola', 2, 3);
  near(hb * hb, 5);
  for (const y of [-3, 0, 1.5, 6]) for (const side of [1, -1]) { const P = c.onHyperbola(2, hb, side, y); const [d1, d2] = c.dists(P, 3); near(Math.abs(d1 - d2), 4); assert.ok(Math.abs(P[0]) <= 6.5 + 1e-9 && Math.abs(P[1]) <= 6.5); }
  assert.deepEqual(c.atAngle('hyperbola', 2, hb, Math.PI / 2), [2, 0]); // outside the asymptotes: the vertex
  const p = await load('conic/parabola-math.ts');
  const P = p.point(1, 4);
  assert.deepEqual([P.x, P.PF, P.PH], [4, 5, 5]);
  const Q = p.point(-5, 5);
  assert.deepEqual([Q.x, Q.PF, Q.PH], [-1.25, 6.25, 6.25]);
  assert.equal(p.equation(1), 'y² = 4x');
  assert.equal(p.equation(-5), 'y² = −20x');
  assert.equal(p.equation(-0.25), 'y² = −x');
  assert.equal(p.yMax(1), Math.sqrt(28));
  assert.equal(p.point(0.25, 6).y, Math.sqrt(7)); // pulled in to |x| = 7
});

test('normal distribution: areas from the error function', async () => {
  const n = await load('distributions/normal-math.ts');
  near(n.erf(1), 0.8427007929, 2e-7);
  assert.equal(n.area(0, 16).p.toFixed(4), '0.4452'); // 172…180 for N(172, 5²)
  assert.equal(n.area(-10, 10).p.toFixed(4), '0.6827');
  assert.equal(n.area(-20, 20).p.toFixed(4), '0.9545');
  assert.equal(n.area(-30, 30).p.toFixed(4), '0.9973');
  assert.deepEqual([n.area(20, 40).p.toFixed(4), n.area(20, 40).tail], ['0.0228', 'atLeast']); // 182 cm and over
  assert.equal(n.area(-40, 0).tail, 'atMost');
  assert.deepEqual(n.area(-40, 40), { p: 1, tail: 'all' });
  assert.equal(n.area(5, 5).p, 0);
  near(n.pdf(0, 0, 2), 0.1995, 1e-4);
});

test('diagonalization: a_k from the eigenvectors equals A^k x₀', async () => {
  const d = await load('eigen/diagonalize-math.ts');
  for (const a0 of [0, 20, 40, 50, 60, 100]) for (let k = 0; k <= 20; k++) near(d.aK(a0, k), d.aKbyMatrix(a0, k), 1e-9);
  assert.equal(d.aK(100, 1), 80);
  assert.equal(d.aK(60, 7), 60);
  assert.equal(d.aK(40, 1), 50);
  assert.equal(d.aK(20, 2), 50);
  assert.equal(d.crossK(20), 2);
  assert.equal(d.crossK(50), null);
  near(d.crossK(0), Math.log2(6));
});

test('recurrences: α and the terms the text quotes', async () => {
  const r = await load('sequence/recurrence-math.ts');
  assert.deepEqual(r.RECS.map(x => r.alpha(x.p, x.q)), [1000, 3, 2]);
  const fish = r.terms(0.8, 200, 600, 4);
  assert.deepEqual(fish, [600, 680, 744, 795.2]);
  assert.deepEqual(fish.slice(0, 3).map(x => x - 1000), [-400, -320, -256]);
  near(r.ratio(600, 680, 1000), 0.8);
  const away = r.terms(2, -3, 5, 8);
  assert.equal(away[7], 259); // a8, the first one off the chart (0…140)
  assert.ok(away[6] <= 140);
  assert.equal(r.ratio(2, 2, 2), null);
  assert.equal(r.alpha(3, -8), 4); // the quick check
});

test('p-value of a fair coin', async () => {
  const h = await load('statistics/hypothesis-math.ts');
  assert.deepEqual(h.tail(9, 8), { N: 10, total: 512, p: 10 / 512 });
  assert.equal((10 / 512).toFixed(4), '0.0195');
  assert.equal(h.choose(12, 11), 12); // the quick check
  assert.equal(h.choose(12, 6), 924);
  assert.equal(h.tail(9, 0).p, 1);
  for (let n = 1; n <= 12; n++) for (let x = 0; x <= n; x++) { const p = h.tail(n, x).p; assert.ok(p !== 0.05 && p !== 0.01); }
});

test('least squares: L for y = 1 + x and the best line', async () => {
  const r = await load('statistics/regression-math.ts');
  const one = r.residuals(1, 1);
  assert.deepEqual(one.r, [0, 1, 1, -1, -1]);
  assert.equal(one.L, 4);
  near(r.residuals(2.2, 0.6).L, 2.4);
  for (const b of [-1, 0, 0.35, 0.6, 1, 2]) near(r.residuals(r.aThroughMean(b), b).L, r.lOnMeanLine(b));
  // no other line on the sliders' grid is as good
  for (let i = -20; i <= 40; i++) for (let j = -40; j <= 120; j++) { const b = i / 20, a = j / 20; if (Math.abs(b - 0.6) > 1e-9 || Math.abs(a - 2.2) > 1e-9) assert.ok(r.residuals(a, b).L > 2.4 + 1e-9); }
});

test('study design: the school, the samplers and the spreads', async () => {
  const s = await load('linear-models/study-design-math.ts');
  const pop = s.population();
  assert.equal(pop.length, 1200);
  assert.deepEqual([0, 1, 2].map(g => pop.filter(p => p.grade === g).length), [500, 400, 300]);
  assert.equal(s.mean(pop.map(p => p.hours)).toFixed(2), '7.17');
  assert.deepEqual(s.population().slice(0, 3), pop.slice(0, 3)); // seeded: the same every time
  const r = s.rng(7), d = s.draw(pop, r);
  assert.equal(new Set(d.srs).size, 60);
  assert.equal(new Set(d.strat).size, 60);
  assert.deepEqual([0, 1, 2].map(g => d.strat.filter(i => pop[i].grade === g).length), [25, 20, 15]);
  const th = s.theorySd(pop);
  assert.equal(th.srs.toFixed(2), '0.12');
  assert.equal(th.strat.toFixed(2), '0.06');
  assert.equal(s.BINS, 60);
  assert.deepEqual([s.binOf(6.0), s.binOf(6.6), s.binOf(7.17), s.binOf(9)], [0, 0, 28, 59]);
});

// Fixes after the review of the G3 demos.

test('equations: the gap arrow between parallel lines ends on both lines', async () => {
  const eq = await load('linear-function/equations-math.ts');
  for (const [m, n1, n2] of [[3, 5, -5], [-2.5, 1, 4], [0, 2, -1], [1, 1, 3]]) {
    const [[x2, y2], [x1, y1]] = eq.gapArrow(m, n1, n2);
    near(y1, m * x1 + n1); // on ℓ₁
    near(y2, m * x2 + n2); // on ℓ₂
    assert.equal(x1, x2); // vertical
    near(Math.abs(y1 - y2), Math.abs(eq.meet(m, n1, m, n2).gap));
    const [[, b2], [, b1]] = eq.gapArrow(m, n1, n2, 0.6); // anywhere along the lines, the same length
    near(b1, 0.6 * m + n1);
    near(b2, 0.6 * m + n2);
  }
  assert.deepEqual(eq.gapArrow(3, 5, -5), [[0, -5], [0, 5]]); // on the y-axis, between the intercepts
});

test('parabola: the p stepper passes over 0 and changes sign', async () => {
  const p = await load('conic/parabola-math.ts');
  assert.equal(p.nextP(0, -1, 0.25), -0.25); // − from 0.25 opens it to the left
  assert.equal(p.nextP(0, 1, -0.25), 0.25); // ＋ from −0.25 opens it to the right
  assert.equal(p.nextP(0, 0, 0.5), -0.25); // unknown direction: away from the old sign
  assert.equal(p.nextP(0, 0, -0.5), 0.25);
  assert.equal(p.nextP(0.75, -1, 1), 0.75); // any other value is kept
  assert.equal(p.equation(p.nextP(0, -1, 0.25)), 'y² = −x');
});

test('two points: the slope written as rise/run, reduced only when that differs', async () => {
  const tp = await load('linear-function/two-points-math.ts');
  assert.equal(tp.slopeText(2, 3), '2/3');
  assert.equal(tp.slopeText(4, 6), '4/6 = 2/3');
  assert.equal(tp.slopeText(4, -6), '4/(−6) = −2/3');
  assert.equal(tp.slopeText(-6, 2), '−6/2 = −3');
  assert.equal(tp.slopeText(4, 1), '4/1 = 4');
  const t = tp.through([-3, 0], [3, 4]); // the first preset: slope 4/6 = 2/3
  assert.equal(tp.slopeText(t.dy, t.dx), '4/6 = 2/3');
});

test('kit: labels stay inside the frame, flipping across their point', async () => {
  const k = await load('linear-function/kit/layout.ts');
  const box = { w: 320, h: 320 };
  assert.equal(k.strWidth('ab', 10), 12);
  assert.equal(k.strWidth('最小', 12), 24);
  // B(5, −2) on a 320px plane: its label would start at x ≈ 297 and run off; it flips to the left of the point.
  const b = k.placeLabel({ x: 297, y: 200, anchor: 'start', size: 13, tw: 60, px: 288 }, box);
  assert.deepEqual([b.anchor, b.x], ['end', 279]);
  // Above a point at the top edge: it goes below the point instead.
  const top = k.placeLabel({ x: 100, y: -3, anchor: 'start', size: 13, tw: 20, py: 6 }, box);
  assert.ok(top.y > 6 + 9 && top.y - 0.8 * 13 >= 2, String(top.y));
  // A centred label at the left edge is moved in; one that fits is left alone.
  const mid = k.placeLabel({ x: 5, y: 50, anchor: 'middle', size: 11, tw: 20 }, box);
  assert.equal(mid.x, 12);
  assert.deepEqual(k.placeLabel({ x: 100, y: 100, anchor: 'start', size: 13, tw: 40, px: 90, py: 110 }, box), { x: 100, y: 100, anchor: 'start' });
  // Every placed label is whole inside the frame.
  for (const x of [-20, 0, 150, 300, 340]) for (const anchor of ['start', 'middle', 'end']) {
    const at = k.placeLabel({ x, y: 330, anchor, size: 13, tw: 70, px: Math.max(0, Math.min(320, x)), py: 318 }, box);
    const l = at.anchor === 'start' ? at.x : at.anchor === 'end' ? at.x - 70 : at.x - 35;
    assert.ok(l >= 2 - 1e-9 && l + 70 <= 318 + 1e-9, `${x} ${anchor}`);
    assert.ok(at.y - 0.8 * 13 >= 2 - 1e-9 && at.y + 0.25 * 13 <= 318 + 1e-9);
  }
});
