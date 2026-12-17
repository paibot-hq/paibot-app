// G6 (junior-high and high-school geometry): the pure math behind the demos, checked against the lessons' numbers and
// the edge cases the demos handle.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pairAngles } from '../../src/components/math-lesson-demos/angles/parallel-math.ts';
import { exteriorAngle, interiorAngle, interiorSum, randomGaps, regularGaps, vertexAngles } from '../../src/components/math-lesson-demos/angles/polygon-math.ts';
import { dragAngle, fracText, piText, sector } from '../../src/components/math-lesson-demos/circle-solid/sector-math.ts';
import { ssa } from '../../src/components/math-lesson-demos/congruence/conditions-math.ts';
import { TANGENT_K, slide } from '../../src/components/math-lesson-demos/coordinate-geometry/circle-math.ts';
import { distanceText, foot as lineFoot } from '../../src/components/math-lesson-demos/coordinate-geometry/line-math.ts';
import { apollonius, pointAt, ratio as apRatio } from '../../src/components/math-lesson-demos/coordinate-geometry/locus-math.ts';
import { argMax, maxValue, values as regionValues } from '../../src/components/math-lesson-demos/coordinate-geometry/region-math.ts';
import { ANGLE, bisectorPoints, circleMeet } from '../../src/components/math-lesson-demos/geometric-reasoning/construction-math.ts';
import { cText, compare, sqrtText, triangle as pyTriangle } from '../../src/components/math-lesson-demos/pythagoras/sides-math.ts';
import { A_AT, GAP, inscribed, measured, mod, moveB } from '../../src/components/math-lesson-demos/similarity/inscribed-angle-math.ts';
import { KMAX, VIEW, scaled } from '../../src/components/math-lesson-demos/similarity/similarity-math.ts';
import { aBounds, apply, bBounds, coord, fits, fixTranslation, fixed, rule } from '../../src/components/math-lesson-demos/transformations/moves-math.ts';
import { PRESETS, area as triArea, centroid, circumcenter, incenter, inside, kind as triKind, orthocenter } from '../../src/components/math-lesson-demos/triangle-properties/centers-math.ts';
import { EDGE, ceva, exactFor, isOne, matchE, menelaus, productText, snapCeva } from '../../src/components/math-lesson-demos/triangle-properties/ceva-menelaus-math.ts';
import { IN, OUT, TANGENTS, cut, power, stepPhi } from '../../src/components/math-lesson-demos/triangle-properties/power-math.ts';
import { angleOf as areaAngleOf, area as triTrigArea, exact, height, pointA } from '../../src/components/math-lesson-demos/triangle-trig/area-math.ts';
import { c2, kind as cosKind } from '../../src/components/math-lesson-demos/triangle-trig/cosine-law-math.ts';
import { EXACT, dec3, shown, values as ratioValues } from '../../src/components/math-lesson-demos/triangle-trig/ratios-math.ts';
import { SQ3, SQ6, rejected, sinA, solve } from '../../src/components/math-lesson-demos/triangle-trig/sine-law-math.ts';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const nearPt = (p, q, eps = 1e-9) => { near(p[0], q[0], eps); near(p[1], q[1], eps); };

test('angles/parallel: corresponding angles 60° and 52° when ℓ tilts by 8°, equal when parallel', () => {
  assert.deepEqual(pairAngles('corresponding', 60, 8), { p: 60, q: 52 });
  const alt = pairAngles('alternate', 60, 0), inn = pairAngles('interior', 60, 0);
  assert.equal(alt.p, alt.q);
  assert.equal(inn.p + inn.q, 180);
});

test('angles/polygon: interior sums, random shapes and the exterior angles adding to 360°', () => {
  assert.equal(interiorSum(7), 900);
  assert.equal(interiorAngle(regularGaps(6), 1), 120);
  for (let n = 3; n <= 12; n++) {
    let seed = n;
    const gaps = randomGaps(n, () => ((seed = (seed * 9301 + 49297) % 233280) / 233280));
    assert.equal(gaps.reduce((s, g) => s + g, 0), 360);
    assert.ok(gaps.every(g => g >= 20 && g % 2 === 0));
    const ext = gaps.reduce((s, _, i) => s + exteriorAngle(gaps, i), 0);
    near(ext, 360);
    const int = gaps.reduce((s, _, i) => s + interiorAngle(gaps, i), 0);
    near(int, interiorSum(n));
  }
  assert.equal(vertexAngles(regularGaps(4)).length, 4);
});

test('circle-solid/sector: 45° of a radius-16 circle is 1/8, arc 4π, area 32π', () => {
  const s = sector(45, 16);
  assert.equal(fracText(s.share), '1/8');
  assert.equal(piText(s.arc), '4π');
  assert.deepEqual(s.area, [32, 1]);
});

test('congruence/conditions: two angles-sides-angle triangles, none, right, one', () => {
  const two = ssa(8, 30, 5);
  assert.equal(two.kind, 'two');
  near(two.near, 3.93, 0.01);
  near(two.far, 9.93, 0.01);
  assert.equal(ssa(8, 30, 3.5).kind, 'none');
  assert.equal(ssa(8, 30, 4).kind, 'right');
  assert.equal(ssa(8, 30, 8).kind, 'one');
  assert.equal(ssa(8, 30, 9).kind, 'one');
});

test('coordinate-geometry/circle: y = x + 1 meets x² + y² = 25 at (3, 4) and (−4, −3); tangent at k = 5√2', () => {
  const s = slide(1);
  assert.equal(s.kind, 'two');
  assert.deepEqual(s.points, [[3, 4], [-4, -3]]);
  near(s.chord, 7 * Math.SQRT2);
  assert.equal(slide(TANGENT_K).kind, 'tangent');
  assert.equal(slide(9).kind, 'none');
});

test('coordinate-geometry/line: distance from P(1, 2) to 3x + 4y − 24 = 0 is 13/5, foot H(2.56, 4.08)', () => {
  nearPt(lineFoot(3, 4, -24, 1, 2), [2.56, 4.08]);
  const d = distanceText(13, 25);
  assert.equal(d.exact, '13/5');
  assert.equal(d.whole, true);
  assert.equal(distanceText(3, 10).exact, '3√10/10');
});

test('coordinate-geometry/locus: PA:PB = 2:1 with B(3, 0) is the circle about (4, 0) of radius 2', () => {
  const c = apollonius(2);
  assert.equal(c.kind, 'circle');
  assert.equal(c.cx, 4);
  assert.equal(c.r, 2);
  assert.equal(c.inner, 2);
  assert.equal(c.outer, 6);
  const p = pointAt(4, 2, 90);
  nearPt(p, [4, 2]);
  near(apRatio(p), 2);
  assert.equal(apollonius(1).kind, 'line');
  assert.equal(apollonius(1).x, 1.5);
});

test('coordinate-geometry/region: 2x + 3y is largest, 12, at (3, 2); ties along an edge', () => {
  assert.deepEqual(regionValues(2, 3), [0, 10, 12, 9]);
  assert.equal(maxValue(2, 3), 12);
  assert.deepEqual(argMax(2, 3), [[3, 2]]);
  assert.equal(maxValue(1, 2), 7);
  assert.equal(argMax(1, 1).length, 2);
});

test('geometric-reasoning/construction: the bisector point P and the circles that meet', () => {
  near(ANGLE.P[0], 0.98, 0.01);
  near(ANGLE.P[1], 0.30, 0.01);
  assert.equal(bisectorPoints(3).length, 1); // r = 3: the two circles touch
  assert.equal(bisectorPoints(2).length, 0);
  nearPt(circleMeet([0, 0], 1, [3, 0], 2)[0], [1, 0]);
});

test('pythagoras/sides: 6, 8 and a right angle give c² = 100, c = 10', () => {
  assert.equal(pyTriangle(6, 8, 90).c2, 100);
  assert.equal(compare(90), 'equal');
  assert.equal(compare(60), 'greater');
  assert.equal(sqrtText(100), '10');
  assert.equal(sqrtText(50), '5√2');
});

test('similarity/inscribed-angle: the inscribed angle is half the central 110°, as measured', () => {
  assert.equal(inscribed(90, 110), 55);
  near(measured(90, 110), 55);
  const onArcP = A_AT + 50;
  assert.equal(inscribed(onArcP, 110), 125);
  near(measured(onArcP, 110), 125);
});

test('similarity/similarity: ×1.5 makes AB′ 6, height 4.5, area 13.5, area ratio 2.25', () => {
  const s = scaled(1.5);
  near(s.base, 6);
  near(s.height, 4.5);
  near(s.area, 13.5);
  near(s.areaRatio, 2.25);
});

test('transformations/moves: T(3, 1) turned 90° counterclockwise is T′(−1, 3), and the other moves', () => {
  assert.deepEqual(apply('ccw', [3, 1]), [-1, 3]);
  assert.deepEqual(apply('cw', [3, 1]), [1, -3]);
  assert.deepEqual(apply('half', [2, 3]), [-2, -3]);
  assert.deepEqual(apply('flipX', [3, 1]), [3, -1]);
  assert.deepEqual(apply('translate', [3, 1], -2, 1), [1, 2]);
  assert.equal(rule('ccw'), '(x, y) → (−y, x)');
  assert.equal(rule('translate', -2, 1), '(x, y) → (x − 2, y + 1)');
  assert.equal(coord([-1, 3]), '(−1, 3)');
  assert.equal(fixed('ccw', [0, 0]), 'origin');
  assert.equal(fixed('flipX', [3, 0]), 'axis');
  // Every turn and reflection of a flag with T within −4 to 4 stays inside −6 to 6.
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) for (const m of ['flipX', 'flipY', 'ccw', 'cw', 'half']) assert.ok(fits(m, [x, y]));
  // The translation's bounds always hold 0, keep the image inside, and a and b are pulled back only as far as needed.
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) {
    const [a0, a1] = aBounds(x), [b0, b1] = bBounds(y);
    assert.ok(a0 <= 0 && a1 >= 0 && b0 <= 0 && b1 >= 0);
    assert.ok(fits('translate', [x, y], a0, b0) && fits('translate', [x, y], a1, b1));
    assert.ok(!fits('translate', [x, y], a1 + 1, 0) || a1 === 3);
  }
  assert.deepEqual(fixTranslation([4, 4], 3, 3), [0, 1]);
});

test('triangle-properties/centers: the presets\' centers, and H = A + B + C − 2O', () => {
  const [A, B, C] = PRESETS.acute;
  nearPt(centroid(A, B, C), [-1 / 3, 0]);
  assert.equal(triKind(A, B, C).kind, 'acute');
  const right = PRESETS.right;
  nearPt(circumcenter(...right), [0, 0.5]);
  nearPt(orthocenter(...right), [-3, -2]); // H is the right-angle vertex B
  assert.equal(triKind(...right).kind, 'right');
  const obtuse = PRESETS.obtuse;
  nearPt(circumcenter(...obtuse), [0, -4.75]);
  nearPt(orthocenter(...obtuse), [-1, 5.5]);
  assert.ok(!inside(orthocenter(...obtuse), ...obtuse));
  assert.ok(inside(incenter(...obtuse).I, ...obtuse));
  // The step's example: A(1, 5), B(−4, 2), C(6, −1) has G(1, 2).
  nearPt(centroid([1, 5], [-4, 2], [6, -1]), [1, 2]);
  assert.equal(triArea([0, 0], [1, 0], [0, 1]), 0.5);
});

test('triangle-properties/ceva-menelaus: products, matching E, and Menelaus always 1', () => {
  const c = ceva(0.5, 2 / 3, 0.5);
  near(c.product, 2);
  assert.equal(c.one, false);
  // The quick check: AF:FB = 1:2, BD:DC = 4:1, CE:EA = 1:2 meet at one point.
  const q = ceva(1 / 3, 0.8, 1 / 3);
  near(q.product, 1);
  assert.equal(q.one, true);
  const m = matchE(0.5, 2 / 3);
  assert.ok('e' in m);
  near(ceva(0.5, 2 / 3, m.e).product, 1);
  assert.ok('far' in matchE(0.06, 0.06));
  const mn = menelaus(0.5, 0.25);
  nearPt(mn.D, [9, 0]);
  near(mn.bd / mn.dc, 3);
  near(mn.product, 1);
  assert.equal(menelaus(0.5, 0.5).D, null); // the midline is parallel to BC
});

test('triangle-properties/power: PA = 3, PB = 12 through O, PA × PB = 36 = PT² at every angle', () => {
  const through = cut(OUT, 0);
  assert.equal(through.kind, 'two');
  near(through.PA, 3);
  near(through.PB, 12);
  for (const phi of [0, 10, 20, 30, 36]) { const c = cut(OUT, phi); assert.equal(c.kind, 'two'); near(c.product, 36); }
  assert.equal(cut(OUT, 37).kind, 'none');
  for (const phi of TANGENTS) { const t = cut(OUT, phi); assert.equal(t.kind, 'tangent'); near(t.PT, 6); }
  assert.equal(power(OUT), 36);
  for (const phi of [0, 45, 90, 179]) near(cut(IN, phi).product, 18);
  const up = cut(IN, 90);
  assert.ok(up.A[1] > 0); // equal distances: A is the upper point
});

test('triangle-trig/area: S = 10 sin C; 135° gives 5√2 with H outside; 180° − C keeps the height', () => {
  near(triTrigArea(90), 10);
  near(triTrigArea(135), 5 * Math.SQRT2);
  assert.equal(exact(135).area, '5√2');
  assert.ok(pointA(135)[0] < 0);
  near(height(50), height(130));
  assert.equal(areaAngleOf(-1, -0.1), 175);
  assert.equal(areaAngleOf(1, -0.1), 5);
});

test('triangle-trig/cosine-law: c² = 25 − 24 cos C against 25', () => {
  near(c2(90), 25);
  near(c2(10), 1.36, 0.01);
  near(c2(170), 48.64, 0.01);
  assert.equal(cosKind(75), 'acute');
  assert.equal(cosKind(90), 'right');
  assert.equal(cosKind(150), 'obtuse');
});

test('triangle-trig/ratios: 120° on the radius-2 semicircle is P(−1, √3); no −0.000; tan 90° not determined', () => {
  const v = ratioValues(120);
  assert.equal(dec3(v.x), '−1.000');
  assert.equal(dec3(v.y), '1.732');
  assert.equal(dec3(v.cos), '−0.500');
  assert.equal(dec3(v.tan), '−1.732');
  assert.equal(ratioValues(90).tan, null);
  assert.equal(dec3(ratioValues(90).x), '0.000');
  const end = ratioValues(180);
  assert.equal(dec3(end.y), '0.000');
  assert.equal(dec3(end.tan), '0.000');
});

test('triangle-trig/sine-law: a = √6, B = 45°: b = 2 gives A = 60° and 120°; √3 tangent; √6 one; < √3 none', () => {
  near(sinA(2), Math.sqrt(3) / 2);
  const two = solve(2);
  assert.equal(two.kind, 'two');
  const angles = two.triangles.map(t => t.angleA).sort((a, b) => a - b);
  near(angles[0], 60, 1e-6);
  near(angles[1], 120, 1e-6);
  const cs = two.triangles.map(t => t.angleC).sort((a, b) => a - b);
  near(cs[0], 15, 1e-6);
  near(cs[1], 75, 1e-6);
  const t = solve(SQ3);
  assert.equal(t.kind, 'tangent');
  near(t.triangles[0].angleA, 90, 1e-6);
  assert.equal(solve(SQ6).kind, 'atB');
  assert.equal(solve(1.73).kind, 'none');
  assert.equal(solve(1.74).kind, 'two');
  assert.equal(solve(3).kind, 'one');
});

// ---- Added with the review fixes (review/demos-G6.json) ----

test('triangle-properties/ceva-menelaus: the verdict never contradicts the product shown', () => {
  // The review's case: E at 0.335 gives 1.008, which must not say "one point".
  const c = ceva(0.5, 2 / 3, 0.335);
  assert.equal(productText(c.product), '1.008');
  assert.equal(c.one, false);
  assert.equal(c.point, null);
  // Snapping E onto the exact position gives 1.000 and one point.
  const e = snapCeva('E', 0.335, { F: 0.5, D: 2 / 3, E: 0.335 });
  near(e, 1 / 3);
  const s = ceva(0.5, 2 / 3, e);
  assert.equal(productText(s.product), '1.000');
  assert.equal(s.one, true);
  // Beyond the snap distance a drag follows the finger.
  assert.equal(snapCeva('E', 0.36, { F: 0.5, D: 2 / 3, E: 0.36 }), 0.36);
  // exactFor gives the product 1 for each point, or null near an end.
  for (const name of ['F', 'D', 'E']) {
    const t = { F: 0.4, D: 0.55, E: 0.5 };
    const v = exactFor(name, t);
    const u = { ...t, [name]: v };
    near(ceva(u.F, u.D, u.E).product, 1, 1e-12);
  }
  assert.equal(exactFor('E', { F: 0.9, D: 0.9, E: 0.5 }), null);
  // A sweep over the positions a key can reach (steps of 0.01): "one point" exactly when the product reads 1.000.
  let ones = 0;
  for (let i = 5; i <= 95; i++) for (let j = 5; j <= 95; j++) for (let k = 5; k <= 95; k += 3) {
    const r = ceva(i / 100, j / 100, k / 100);
    assert.equal(r.one, productText(r.product) === '1.000');
    assert.equal(r.one, isOne(r.product));
    if (r.one) ones++;
  }
  assert.ok(ones > 0);
  assert.ok(EDGE > 0);
});

test('similarity/similarity: the view holds the triangle at the largest scale factor', () => {
  const s = scaled(KMAX);
  assert.ok(s.B[0] < VIEW.XR - 0.5, 'B′ inside with room for its label');
  assert.ok(s.C[1] < VIEW.YT - 0.3, 'C′ inside with room for its label');
  assert.equal(KMAX, 3);
});

test('circle-solid/sector: π written as the lesson writes it, and the drag does not wrap', () => {
  assert.equal(piText([8, 3]), '8π/3');
  assert.equal(piText([1, 9]), 'π/9');
  assert.equal(piText([1, 1]), 'π');
  assert.equal(dragAngle(45, 47), 45);
  assert.equal(dragAngle(45, 48), 50);
  assert.equal(dragAngle(355, 3), 360);
  assert.equal(dragAngle(10, 350), 5);
  assert.equal(dragAngle(180, 2), 5);
});

test('pythagoras/sides: c written exactly, with a decimal when it is not whole', () => {
  assert.deepEqual(cText(100), { exact: '√100 = 10', about: null });
  assert.deepEqual(cText(8), { exact: '√8 = 2√2', about: '2.83' });
  assert.deepEqual(cText(13), { exact: '√13', about: '3.61' });
});

test('similarity/inscribed-angle: B pushes P along instead of stopping', () => {
  // P on arc AB, 54° from A (after "the other arc"): stepping the central angle down past it pushes P to B − 4°.
  const p = A_AT + 54;
  const r = moveB(110, A_AT + 56, p);
  assert.equal(r.c, 56);
  assert.equal(r.p, mod(A_AT + 56 - GAP));
  const r2 = moveB(56, A_AT + 40, r.p);
  assert.equal(r2.c, 40);
  assert.equal(r2.p, mod(A_AT + 36));
  // P past B: opening the angle towards it pushes it ahead.
  const r3 = moveB(110, A_AT + 150, A_AT + 140);
  assert.equal(r3.c, 150);
  assert.equal(r3.p, mod(A_AT + 154));
  // Far from P, P stays; the angle stays within 30°–180°.
  assert.deepEqual(moveB(110, A_AT + 112, 90), { c: 112, p: 90 });
  assert.equal(moveB(40, A_AT + 300, 90).c, 30);
  // Whatever B does, P stays at least 4° from A and B, and keeps its side.
  for (let c0 = 30; c0 <= 180; c0 += 2) for (let pr = 6; pr < 356; pr += 7) {
    if (Math.abs(pr - c0) < GAP) continue;
    for (const to of [30, 60, 100, 140, 180]) {
      const n = moveB(c0, A_AT + to, A_AT + pr), rel = mod(n.p - A_AT);
      assert.ok(Math.abs(rel - n.c) >= GAP - 1e-9 && rel >= GAP && rel <= 360 - GAP, `${c0} ${pr} ${to}`);
      assert.equal(rel < n.c, pr < c0, `side kept ${c0} ${pr} ${to}`);
    }
  }
  // The push keeps the inscribed angle correct.
  near(measured(r.p, r.c), inscribed(r.p, r.c));
});

test('triangle-properties/power: a step from the tangent goes to the next whole degree', () => {
  assert.equal(stepPhi(TANGENTS[0], 1), 37);
  assert.equal(stepPhi(TANGENTS[0], -1), 36);
  assert.equal(stepPhi(40, 1), 41);
  assert.equal(stepPhi(179, 1), 179);
  assert.equal(stepPhi(0, -1), 0);
});

test('triangle-trig/ratios: exact values as the lesson writes them', () => {
  assert.deepEqual(EXACT[120], ['√3/2', '−1/2', '−√3']);
  assert.equal(shown(EXACT[120][1], ratioValues(120).cos), '−1/2 = −0.500');
  assert.equal(shown(EXACT[120][2], ratioValues(120).tan), '−√3 ≈ −1.732');
  assert.equal(shown(EXACT[135][0], ratioValues(135).sin), '1/√2 ≈ 0.707');
  assert.equal(shown(null, ratioValues(50).sin), '0.766');
  // Each exact form agrees with the value.
  const val = x => Function(`return ${x.replace('−', '-').replace(/√(\d)/g, 'Math.sqrt($1)')}`)();
  for (const [th, row] of Object.entries(EXACT)) {
    const v = ratioValues(Number(th));
    [v.sin, v.cos, v.tan].forEach((x, i) => { if (row[i]) near(val(row[i]), x, 1e-12); });
  }
  // tan 180° is 0, not negative.
  assert.ok(!(ratioValues(180).tan < -1e-9));
});

test('triangle-trig/sine-law: from b = 2.8 one triangle; 180° − A is rejected', () => {
  const s = solve(2.8);
  assert.equal(s.kind, 'one');
  const A = s.triangles[0].angleA;
  near(A, Math.asin(SQ3 / 2.8) * 180 / Math.PI, 1e-9);
  assert.equal(A.toFixed(1), '38.2');
  assert.deepEqual(rejected(A), { other: 141.8, sum: 186.8 });
  for (let b = 2.46; b <= 3.5; b += 0.01) {
    const t = solve(b);
    assert.equal(t.kind, 'one');
    assert.ok(rejected(t.triangles[0].angleA).sum > 180);
  }
});
