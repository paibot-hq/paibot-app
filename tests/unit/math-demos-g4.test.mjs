import assert from 'node:assert/strict';
import test from 'node:test';
import * as seq from '../../src/components/math-lesson-demos/limit/sequence-math.ts';
import * as tan from '../../src/components/math-lesson-demos/derivative/tangent-math.ts';
import * as ext from '../../src/components/math-lesson-demos/derivative/extrema-math.ts';
import * as tr from '../../src/components/math-lesson-demos/derivative/transcendental-math.ts';
import * as par from '../../src/components/math-lesson-demos/derivative/parametric-math.ts';
import * as mo from '../../src/components/math-lesson-demos/derivative/motion-math.ts';
import * as def from '../../src/components/math-lesson-demos/integral/definite-math.ts';
import * as area from '../../src/components/math-lesson-demos/integral/area-math.ts';
import * as vol from '../../src/components/math-lesson-demos/integral/volume-math.ts';
import * as mvt from '../../src/components/math-lesson-demos/univ-calculus/mean-value-math.ts';
import * as ser from '../../src/components/math-lesson-demos/series/series-math.ts';
import * as tay from '../../src/components/math-lesson-demos/series/taylor-math.ts';
import * as imp from '../../src/components/math-lesson-demos/improper-integral/improper-math.ts';
import * as pd from '../../src/components/math-lesson-demos/multivariable/partial-math.ts';
import * as di from '../../src/components/math-lesson-demos/multivariable/double-integral-math.ts';
import * as pol from '../../src/components/math-lesson-demos/multivariable/polar-math.ts';
import * as sep from '../../src/components/math-lesson-demos/ode/separable-math.ts';
import * as so from '../../src/components/math-lesson-demos/ode/second-order-math.ts';

// The pure helpers behind the G4 (calculus) lesson demos: the numbers the lessons quote, the presets, the edge cases.
const near = (actual, expected, eps = 1e-9, what = '') => assert.ok(Math.abs(actual - expected) <= eps, `${what} ${actual} ≉ ${expected}`);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('limit/sequence: where rⁿ goes is judged on k; the points leave the figure where the spec says', () => {
  assert.equal(seq.firstOut(24), 7); // r = 1.2: 1.2⁶ ≈ 2.99, 1.2⁷ ≈ 3.58
  assert.equal(seq.firstOut(-30), 3); // r = −1.5, then above and below in turn
  assert.ok(seq.terms(-30).slice(2).every((v, i) => (i % 2 ? v > 3 : v < -3)));
  assert.equal(seq.firstOut(16), null);
  assert.equal(seq.firstOut(-20), null);
  assert.deepEqual([0, 1, 19, -19, 20, 21, -20, -21].map(seq.destination), ['zero-all', 'zero', 'zero', 'zero', 'one', 'infinity', 'oscillate-pm1', 'oscillate']);
  near(seq.terms(16)[1], 0.64);
  assert.deepEqual(seq.powText(seq.terms(-20)[19]), { plain: '1.0000' });
  assert.deepEqual(seq.powText(-12345), { mantissa: '−1.23', exponent: 4 });
  assert.deepEqual(seq.powText(99999), { mantissa: '1.00', exponent: 5 });
  assert.ok(range(seq.K_MIN, seq.K_MAX).every(k => 'plain' in seq.powText(seq.terms(k)[19]))); // |1.5²⁰| ≈ 3325
});

test('derivative/tangent: the secant through P(1, 1) has slope 2 + h, and heads for f′(1) from both sides', () => {
  const [square, cubic] = tan.CURVES;
  near(tan.secantSlope(square, 2), 2.1); // the quick check: Q(1.1, 1.21)
  for (const k of [20, 10, -10, 1]) near(tan.secantSlope(square, k), 2 + k / 20, 1e-12);
  assert.equal(tan.secantSlope(square, 0), null);
  assert.equal(cubic.f(1), -2);
  near(tan.secantSlope(cubic, 1), -1, 0.11);
  near(tan.secantSlope(cubic, -1), -1, 0.11);
  for (const c of tan.CURVES) for (const k of range(c.kMin, c.kMax)) {
    const y = c.f(1 + k / 20);
    assert.ok(y >= c.view.y[0] && y <= c.view.y[1], `${c.key} k=${k}: Q inside the view`);
  }
});

test('derivative/extrema: f′ = 3(x − 2)(x − 4), maximum 5 at x = 2, minimum 1 at x = 4; x³ is flat but not an extremum', () => {
  const [cubic, cube] = ext.CURVES;
  assert.equal(cubic.f(2), 5);
  assert.equal(cubic.f(4), 1);
  assert.equal(cubic.df(3), -3);
  assert.equal(ext.slopeState(cubic, 40), 'flat');
  assert.equal(ext.slopeState(cubic, 60), 'down');
  assert.equal(ext.slopeState(cubic, 30), 'up');
  assert.equal(ext.slopeState(cube, 0), 'flat');
  assert.equal(ext.slopeState(cube, -1), 'up');
  assert.deepEqual([cubic.flat[40], cubic.flat[80], cube.flat[0]], ['max', 'min', 'none']);
  for (const c of ext.CURVES) {
    assert.ok(c.kMin / 20 - c.xView[0] >= 0.3 - 1e-9 && c.xView[1] - c.kMax / 20 >= 0.3 - 1e-9, `${c.key}: 0.3 to spare`);
    for (const k of range(c.kMin, c.kMax)) {
      const y = c.f(k / 20), d = c.df(k / 20);
      assert.ok(y >= c.yTop[0] + 0.9 && y <= c.yTop[1] - 0.9, `${c.key} k=${k}: P well inside`);
      assert.ok(d >= c.yBottom[0] && d <= c.yBottom[1], `${c.key} k=${k}: f′ inside`);
      if (!(k in c.flat)) assert.notEqual(Math.abs(d) < 1e-12, true, `${c.key} k=${k}: f′ ≠ 0 off the flat points`);
    }
  }
});

test('derivative/transcendental: x as a fraction of π; sin\'s slopes are cos (0.5 at π/3)', () => {
  assert.deepEqual([0, 4, 8, 12, 24, 36, 48, 5].map(tr.piText), ['0', 'π/6', 'π/3', 'π/2', 'π', '3π/2', '2π', '5π/24']);
  const [sin, cos, exp, log] = tr.CURVES;
  near(sin.df(sin.x(8)), 0.5, 1e-12);
  near(cos.df(cos.x(12)), -1, 1e-12);
  assert.deepEqual(tr.between(3, 6), [3, 4, 5, 6]);
  assert.deepEqual(tr.between(6, 4), [6, 5, 4]);
  for (const c of [sin, cos, exp, log]) for (const k of range(c.kMin, c.kMax)) {
    const x = c.x(k);
    assert.ok(c.f(x) >= c.yTop[0] && c.f(x) <= c.yTop[1] && c.df(x) >= c.yBottom[0] && c.df(x) <= c.yBottom[1], `${c.key} k=${k}`);
  }
});

test('derivative/parametric: the ellipse\'s slope is −2/3 at π/4 and 0 at π/2; vertical where dx/dt = 0', () => {
  const [ellipse, eight] = par.CURVES;
  near(par.slopeAt(ellipse, 6), -2 / 3, 1e-12);
  near(par.slopeAt(ellipse, 12), 0, 1e-12);
  near(par.slopeAt(eight, 0), 1, 1e-12);
  near(par.slopeAt(eight, 24), -1, 1e-12);
  for (const c of par.CURVES) for (const k of range(0, par.K_MAX)) {
    const t = par.tOf(k);
    if (c.vertical.includes(k)) {
      assert.equal(par.slopeAt(c, k), null);
      near(c.dx(t), 0, 1e-12, `${c.key} k=${k}`);
      assert.ok(Math.abs(c.dy(t)) > 0.5, `${c.key} k=${k}: dy/dt ≠ 0`);
    } else assert.ok(Math.abs(c.dx(t)) > 1e-6, `${c.key} k=${k}: dx/dt ≠ 0 elsewhere`);
  }
});

test('derivative/motion: x(1) = 16, v(1) = 9, a(1) = −12; stops at t = 2, 4; the arrow stays on the number line', () => {
  assert.deepEqual([mo.position(1), mo.velocity(1), mo.acceleration(1)], [16, 9, -12]);
  assert.deepEqual([mo.position(2), mo.position(4), mo.position(5), mo.velocity(7)], [20, 16, 20, 45]);
  assert.deepEqual([mo.direction(40), mo.direction(80), mo.direction(60), mo.direction(20), mo.direction(100)], ['still', 'still', 'left', 'right', 'right']);
  assert.deepEqual([mo.pace(20), mo.pace(60), mo.pace(40), mo.pace(70), mo.pace(90), mo.pace(50)], ['slower', null, null, 'slower', 'faster', 'faster']); // v·a < 0 slows down
  for (const k of range(0, mo.K_MAX)) {
    const t = k / 20, tip = mo.position(t) + Math.sign(mo.velocity(t)) * mo.arrowLength(k);
    assert.ok(tip >= -2 && tip <= 24, `k=${k}: tip ${tip}`);
    if (![40, 80].includes(k)) assert.ok(mo.arrowLength(k) >= 0.3);
  }
  near(mo.arrowLength(0), 4.8, 1e-12);
});

test('integral/definite: the car\'s midpoint sums are 100 − 25/n²; y = x − 2 gives 0 at the midpoints, − left, + right', () => {
  const [car, line] = def.CURVES;
  near(def.riemannSum(car, 5, 'mid'), 99, 1e-9);
  for (const n of [1, 2, 7, 30, 60]) near(def.riemannSum(car, n, 'mid'), 100 - 25 / n ** 2, 1e-9, `n=${n}`);
  assert.equal(def.riemannSum(car, 1, 'left'), 0);
  for (const n of range(1, 60)) {
    near(def.riemannSum(line, n, 'mid'), 0, 1e-9);
    assert.ok(def.riemannSum(line, n, 'left') < 0 && def.riemannSum(line, n, 'right') > 0);
  }
  near(def.riemannSum(car, 60, 'mid'), 100, 0.01);
  assert.deepEqual(def.CURVES.map(c => c.integrand), ['v dt', '(x − 2) dx']); // "∫₀¹⁰ v dt = 100 m"
});

test('integral/area: x² − 1 on [0, 2] has integral 2/3 but area 2 (2/3 below, 4/3 above)', () => {
  const [sq, cubic] = area.CURVES;
  const r = area.areaReport(sq, 0, 20);
  near(r.integral, 2 / 3); near(r.below, 2 / 3); near(r.above, 4 / 3); near(r.total, 2);
  assert.equal(r.verdict, 'split');
  assert.deepEqual(r.inside, [1]);
  assert.equal(area.areaReport(sq, 10, 20).verdict, 'equal'); // a zero only at an end
  assert.equal(area.areaReport(sq, 0, 10).verdict, 'negative');
  near(area.areaReport(sq, 0, 10).integral, -2 / 3);
  assert.equal(area.areaReport(sq, 0, 10).above, 0);
  const c = area.areaReport(cubic, 0, 30);
  near(c.integral, -2.25); near(c.above, 5 / 12); near(c.below, 8 / 3); assert.equal(c.verdict, 'split');
  for (const cv of area.CURVES) for (let x = cv.kMin / 10; x <= cv.kMax / 10; x += 0.01) {
    assert.ok(cv.f(x) >= cv.view.y[0] && cv.f(x) <= cv.view.y[1], `${cv.key} at ${x}`);
  }
});

test('integral/volume: four disks of the sphere give 11π; more disks approach 32π/3', () => {
  const [sphere, rec] = vol.CURVES;
  near(vol.diskSum(sphere, 4), 11 * Math.PI, 1e-9);
  near(sphere.exact, 33.510, 0.001);
  near(rec.exact, 2.094, 0.001);
  assert.ok(Math.abs(vol.diskSum(sphere, 40) - sphere.exact) < Math.abs(vol.diskSum(sphere, 4) - sphere.exact));
  near(vol.diskSum(sphere, 40), sphere.exact, 0.02);
  near(vol.diskSum(rec, 40), rec.exact, 0.001);
  near(vol.diskSum(sphere, 1), Math.PI * 4 * 4, 1e-9); // one disk of radius 2, thickness 4
  // One scale for both axes: the sphere's side view is a circle, a disk's radius is to scale with its thickness.
  const m = { l: 8, r: 8, t: 8, b: 8 };
  for (const c of vol.CURVES) for (const width of [320, 390, 600, 900]) {
    const { X, Y, height } = vol.equalScale(c.view, width, 260, m);
    near(X(1) - X(0), Y(0) - Y(1), 1e-9, `${c.key} ${width}`);
    assert.ok(height <= 260 && X(c.view.x[0]) >= m.l - 1e-9 && X(c.view.x[1]) <= width - m.r + 1e-9, `${c.key} ${width}: fits`);
    near(Y(c.view.y[1]), m.t, 1e-9); near(Y(c.view.y[0]), height - m.b, 0.5);
  }
  const { X, Y } = vol.equalScale(sphere.view, 320, 260, m);
  for (const x of [-2, -1.2, 0, 0.7, 2]) near(Math.hypot(X(x) - X(0), Y(sphere.f(x)) - Y(0)), X(2) - X(0), 1e-9, `circle at x=${x}`);
});

test('univ-calculus/mean-value: √x\'s tangent is parallel to the chord at c = 1, eˣ\'s at c = 0.54; |x| never', () => {
  const [sqrt, exp, abs] = mvt.CURVES;
  near(mvt.chordSlope(sqrt), 0.5); near(mvt.chordSlope(exp), Math.E - 1); near(mvt.chordSlope(abs), 1 / 3);
  assert.equal(mvt.cOf(sqrt, sqrt.k0), 3);
  assert.equal(mvt.cOf(exp, exp.k0), 0.9);
  assert.equal(mvt.cOf(abs, abs.k0), 1);
  const parallel = c => range(1, c.kMax).filter(k => mvt.isParallel(c, k)).map(k => mvt.cOf(c, k));
  assert.deepEqual(parallel(sqrt), [1]);
  assert.deepEqual(parallel(exp), [0.54]);
  assert.deepEqual(parallel(abs), []);
  assert.equal(abs.df(mvt.cOf(abs, 100)), null);
  assert.equal(mvt.cOf(abs, 100), 0);
});

test('series/series: partial sums of the four series stay in their ranges; Σ1/k reaches about 5.1874 at 100', () => {
  const [basel, harmonic, alt, geo] = ser.SERIES;
  near(ser.partialSums(harmonic, 100)[99], 5.1874, 1e-4);
  near(ser.partialSums(geo, 100)[99], 9, 1e-3);
  near(ser.partialSums(basel, 100)[99], Math.PI ** 2 / 6, 0.01);
  const s = ser.partialSums(alt, 10);
  assert.ok(s.every((v, i) => (i % 2 ? v < Math.LN2 : v > Math.LN2)));
  for (const series of ser.SERIES) assert.ok(ser.partialSums(series, 100).every(v => v >= 0 && v <= series.yMax), series.key);
  for (const n of range(1, 100)) {
    const t = ser.ticks(n);
    assert.ok(t.length <= 10 && t[0] === 1 && t.every((v, i) => !i || v > t[i - 1]) && t[t.length - 1] <= n, `n=${n}`);
    if (n <= 10) assert.equal(t.length, n);
  }
});

test('series/taylor: the formulas as the spec writes them, and the errors the lesson quotes', () => {
  assert.equal(tay.formula('sin', 3), 'T₃ = x − x³/6');
  assert.equal(tay.formula('sin', 0), 'T₀ = 0');
  assert.equal(tay.formula('sin', 7), 'T₇ = x − x³/6 + … − x⁷/7!');
  assert.equal(tay.formula('sin', 9), 'T₉ = x − x³/6 + … + x⁹/9!');
  assert.equal(tay.formula('exp', 15), 'T₁₅ = 1 + x + … + x¹⁵/15!');
  for (const key of ['sin', 'cos', 'exp', 'bump']) for (const n of range(0, 15)) assert.ok([...tay.formula(key, n)].length <= tay.FORMULA_MAX, `${key} ${n}`);
  assert.ok(tay.zeroCoefficient('sin', 4) && tay.zeroCoefficient('cos', 3) && tay.zeroCoefficient('bump', 5) && !tay.zeroCoefficient('exp', 4) && !tay.zeroCoefficient('sin', 0));
  const err = (key, n, x) => Math.abs(tay.CURVES.find(c => c.key === key).f(x) - tay.taylor(key, n, x));
  near(err('sin', 3, 2), 0.242631, 1e-6);
  near(err('sin', 5, 2), 0.024036, 1e-6);
  near(err('sin', 7, 2), 0.001360, 1e-6);
  near(err('bump', 2, 1.5), 1.557692, 1e-6);
  near(err('bump', 4, 1.5), 3.5, 0.01);
  assert.ok(err('bump', 12, 1.5) > err('bump', 4, 1.5));
  near(tay.taylor('exp', 15, 1), Math.E, 1e-12);
});

test('improper-integral/improper: the areas the lesson quotes, and none overflows its bar', () => {
  const [exp, p32, inv, sqrt0, inv0] = imp.STRETCHES;
  near(exp.area(0), 0.2835, 1e-4);
  for (const s of [p32, inv, sqrt0, inv0]) near(s.area(0), 0, 1e-12, s.key);
  const at = b => 1 - Math.exp(-b / 3);
  near(at(3), 0.632, 1e-3); near(at(6), 0.865, 1e-3); near(at(15), 0.993, 1e-3);
  near(p32.area(400), 1.98, 1e-9); near(sqrt0.area(400), 1.98, 1e-9); near(inv.area(400), Math.log(10000), 1e-9);
  for (const s of imp.STRETCHES) for (const k of range(0, imp.K_MAX)) assert.ok(s.area(k) <= s.barMax && s.area(k) >= -1e-12, `${s.key} k=${k}`);
  assert.deepEqual([imp.endText(imp.bOf(50)), imp.endText(imp.epsOf(50)), imp.endText(imp.bOf(400)), imp.endText(imp.epsOf(390))], ['3.16', '0.316', '10000', '0.000126']);
  assert.deepEqual(imp.interval(exp, 0), [0, 1]);
  for (const s of imp.STRETCHES) for (const k of [0, 50, 400]) near(s.area(k), s.areaAt(s.end === 'upper' ? imp.bOf(k) : imp.epsOf(k)), 1e-12);
});

test('improper-integral/improper: b = 3, 6, 15 exactly (the start is 3), and the area never reads as its limit', () => {
  const [exp, p32, , sqrt0] = imp.STRETCHES;
  assert.deepEqual([...imp.PRESET_BS], [3, 6, 15]);
  assert.equal(imp.B0, 3);
  assert.equal(imp.K0, imp.kOfB(3));
  assert.deepEqual(imp.PRESET_BS.map(b => imp.areaText(exp, exp.areaAt(b))), ['0.6321', '0.8647', '0.9933']); // the lesson's 0.632, 0.865, 0.993
  assert.deepEqual(imp.intervalAt(exp, 3), [0, 3]);
  // ① reaches 1 − 5e−5 near b ≈ 30 and is 1 in floating point from b ≈ 110; it is never written 1.0000.
  for (const s of imp.STRETCHES) for (const k of range(0, imp.K_MAX)) {
    const text = imp.areaText(s, s.area(k));
    if (s.limit !== null) assert.ok(Number(text.replace('…', '')) < s.limit, `${s.key} k=${k}: ${text}`);
  }
  assert.equal(imp.areaText(exp, exp.area(400)), '0.9999…');
  assert.equal(imp.areaText(exp, exp.areaAt(29)), '0.9999'); // 1 − e^(−29/3) ≈ 0.999937, rounded as usual
  assert.equal(imp.areaText(exp, exp.areaAt(31)), '0.9999…'); // 1 − e^(−31/3) ≈ 0.999967 would round to 1.0000
  assert.equal(imp.areaText(exp, exp.areaAt(25)), '0.9998');
  assert.equal(imp.areaText(p32, p32.area(400)), '1.9800');
  assert.equal(imp.areaText(sqrt0, sqrt0.area(0)), '0.0000');
});

test('multivariable/partial: x²y cut at y = 3 has slope 12 at x = 2; the contour lines lie on their levels', () => {
  const [x2y, bowl, saddle] = pd.SURFACES;
  assert.equal(x2y.f(2, 3), 12);
  assert.equal(x2y.fx(2, 3), 12);
  assert.deepEqual([x2y.fx(1, 1), x2y.fy(1, 1)], [2, 1]);
  assert.equal(pd.snap(1.26), 1.5); assert.equal(pd.snap(-9), -3);
  for (const s of pd.SURFACES) for (let x = -3; x <= 3; x += 0.25) for (let y = -3; y <= 3; y += 0.25) {
    const z = s.f(x, y);
    assert.ok(z >= s.z[0] && z <= s.z[1], `${s.key} (${x}, ${y})`);
  }
  assert.deepEqual(pd.P0, [2, 3]); // the lesson's example: slope 12
  assert.equal(x2y.fx(...pd.P0), 12);
  // Level 0 of x²y is both axes, of x² − y² the lines y = ±x: drawn as those lines, every point of them at z = 0.
  for (const s of [x2y, saddle]) {
    const zero = pd.levelLines(s).find(l => l.level === 0).segs;
    assert.equal(zero.length, 2, s.key);
    for (const [x1, y1, x2, y2] of zero) for (const u of [0, 0.25, 0.5, 0.9, 1]) assert.equal(Math.abs(s.f(x1 + u * (x2 - x1), y1 + u * (y2 - y1))), 0, `${s.key} ${u}`);
  }
  assert.ok(pd.levelLines(x2y).find(l => l.level === 0).segs.some(([x1, , x2]) => x1 === 0 && x2 === 0), 'x²y: the whole y-axis');
  for (const s of [bowl, saddle]) for (const level of s.levels) {
    if (level === 0 && s.zeroLines) continue;
    const segs = pd.contour(s.f, level);
    assert.ok(segs.length > 0, `${s.key} level ${level}`);
    for (const [x1, y1, x2, y2] of segs) {
      const mid = s.f((x1 + x2) / 2, (y1 + y2) / 2);
      assert.ok(Math.abs(mid - level) < 0.15, `${s.key} ${level}: ${mid}`);
    }
  }
});

test('multivariable/double-integral: the sums match the spec\'s closed forms and head for 15', () => {
  for (const mode of ['grid', 'x', 'y']) for (const n of range(1, di.N_MAX)) {
    near(di.volumeSum(mode, n), di.closedForm(mode, n), 1e-9, `${mode} n=${n}`);
    assert.ok(di.volumeSum(mode, n) <= di.VOLUME);
  }
  assert.equal(di.volumeSum('grid', 1), 6);
  near(di.volumeSum('grid', 20), 14.1225, 1e-9);
  near(di.sliceX(1), 7.5);
  for (const mode of ['grid', 'x', 'y']) for (const p of di.pieces(mode, 20)) assert.ok(p.v >= di.SCALE[mode][0] && p.v <= di.SCALE[mode][1]);
});

test('multivariable/polar: a cell\'s approximation over its area is 2r₁/(r₁ + r₂); all of them 1 − 1/nr', () => {
  const c = pol.cell(3, 8, 2, 0);
  near(c.area, 5 * Math.PI / 8); near(c.approx, 2 * 1 * Math.PI / 4);
  near(pol.cellRatio(c), 0.8);
  near(c.approx / c.area, pol.cellRatio(c));
  for (const nr of range(1, 12)) for (const nt of [4, 7, 8, 36]) near(pol.totalRatio(nr, nt), 1 - 1 / nr, 1e-12, `${nr}×${nt}`);
  assert.deepEqual(pol.angleText(1, 8), { pi: 'π/4', deg: '45' });
  assert.deepEqual(pol.angleText(8, 8), { pi: '2π', deg: '360' });
  assert.deepEqual(pol.angleText(3, 4), { pi: '3π/2', deg: '270' });
  assert.deepEqual(pol.angleText(1, 7), { pi: '2π/7', deg: '51.43' });
});

test('ode/separable: Runge–Kutta follows the exact solutions; y′ = y² from 1/3 blows up at x = 3', () => {
  const { cooling, square, drip, wave } = sep.EQUATIONS;
  near(cooling.exact(90, 0), 90); near(cooling.f(0, 90), -7);
  for (const [eq, y0] of [[cooling, 90], [cooling, 5], [drip, 0], [drip, 6.8], [wave, 3], [wave, -3.8]]) {
    const pts = sep.branch(eq, y0, 1);
    for (const [x, y] of pts.filter((_, i) => i % 50 === 0)) near(y, eq.exact(y0, x), 1e-6, `${eq.key} y0=${y0} x=${x}`);
  }
  const right = sep.branch(square, 1 / 3, 1);
  const last = right[right.length - 1];
  assert.ok(last[0] < 3 && last[1] > 5, `stops before x = 3 (${last})`);
  for (const [x, y] of right.filter(([x]) => x < 2.5)) near(y, 1 / (3 - x), 1e-6);
  assert.equal(sep.blowUp(1 / 3), 3);
  assert.equal(sep.blowUp(0), null);
  assert.ok(sep.branch(square, 0, 1).every(([, y]) => y === 0));
  near(sep.branch(square, -0.5, -1).at(-1)[0], -2, 0.2); // y₀ < 0: down without bound on the left, near x = −2
  assert.deepEqual([sep.short(1 / 3), sep.short(3), sep.short(-2.5), sep.short(-0.001)], ['0.33', '3', '−2.5', '0']);
  near(wave.particular(0), -1.6); near(wave.exact(-1.6, 7), wave.particular(7));
  assert.equal(drip.particular(3), 4);
  // Where y′ = y² blows up, written exactly: 10/m, a decimal only when it ends within two places.
  assert.deepEqual(sep.blowUpText(7), { exact: '10/7', approx: '1.43' });
  assert.deepEqual(sep.blowUpText(4), { exact: '2.5', approx: null });
  assert.deepEqual(sep.blowUpText(-20), { exact: '−0.5', approx: null });
  assert.deepEqual(sep.blowUpText(-3), { exact: '−10/3', approx: '−3.33' });
  assert.deepEqual(sep.blowUpText(38), { exact: '5/19', approx: '0.26' });
  assert.equal(sep.blowUpText(0), null);
  for (const m of [...range(-38, -1), ...range(1, 38)]) {
    const { exact } = sep.blowUpText(m);
    const [num, den = '1'] = exact.replace('−', '-').split('/');
    near(Number(num) / Number(den), 10 / m, 1e-12, `m=${m}`);
  }
  // The coffee's start snaps to whole degrees (20, the constant solution, and 90 are presets); the others to 0.1.
  assert.deepEqual([sep.snapStart(cooling, 19.6), sep.snapStart(cooling, 90.4), sep.snapStart(cooling, -5), sep.snapStart(cooling, 120)], [200, 900, 10, 990]);
  assert.deepEqual([sep.snapStart(square, 0.34), sep.snapStart(square, -9), sep.snapStart(drip, 6.85)], [3, -38, 68]);
  assert.deepEqual(cooling.presets, [20, 90]);
  for (const v of cooling.presets) assert.ok(v >= cooling.start[0] && v <= cooling.start[1]);
  assert.equal(cooling.exact(20, 30), 20);
  // Every grid point has a slope (none of the four is undefined in its view).
  for (const eq of Object.values(sep.EQUATIONS)) assert.equal(sep.field(eq).length, 165);
});

test('ode/second-order: c = 6, k = 9 is critical with y = (1 + 3t)e^(−3t); each kind solves the equation', () => {
  assert.equal(so.damping(6, 9), 'critical');
  assert.equal(so.damping(so.criticalC(7), 7), 'critical');
  assert.deepEqual([so.damping(0, 9), so.damping(1, 9), so.damping(7, 9)], ['simple', 'under', 'over']);
  for (const t of [0, 0.5, 2]) near(so.solution(6, 9, t), (1 + 3 * t) * Math.exp(-3 * t), 1e-12);
  near(so.roots(10, 1).l2, -9.899, 1e-3);
  assert.deepEqual([so.roots(0, 16).alpha, so.roots(0, 16).beta], [-0, 4]);
  for (const [c, k] of [[0, 9], [1, 9], [6, 9], [7, 9], [10, 1], [8, 16], [0.3, 1]]) {
    near(so.solution(c, k, 0), 1, 1e-12, `y(0) c=${c}`);
    const d = 1e-4, y = t => so.solution(c, k, t);
    near((y(d) - y(-d)) / (2 * d), 0, 1e-6, `y′(0) c=${c}`);
    for (const t of [0.7, 3]) {
      const y1 = (y(t + d) - y(t - d)) / (2 * d), y2 = (y(t + d) - 2 * y(t) + y(t - d)) / (d * d);
      near(y2 + c * y1 + k * y(t), 0, 1e-4, `c=${c} k=${k} t=${t}`);
    }
  }
});
