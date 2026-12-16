import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import * as area from '../../src/components/math-lesson-demos/measurement/area-math.ts';
import * as circleArea from '../../src/components/math-lesson-demos/measurement/circle-area-math.ts';
import * as circumference from '../../src/components/math-lesson-demos/measurement/circumference-math.ts';
import * as rectArea from '../../src/components/math-lesson-demos/measurement/rect-area-math.ts';
import * as angleSum from '../../src/components/math-lesson-demos/shapes/angle-sum-math.ts';
import * as angles from '../../src/components/math-lesson-demos/shapes/angles-math.ts';
import * as circles from '../../src/components/math-lesson-demos/shapes/circles-math.ts';
import * as compass from '../../src/components/math-lesson-demos/shapes/compass-drawing-math.ts';
import * as congruentDrawing from '../../src/components/math-lesson-demos/shapes/congruent-drawing-math.ts';
import * as congruent from '../../src/components/math-lesson-demos/shapes/congruent-math.ts';
import * as cuboids from '../../src/components/math-lesson-demos/shapes/cuboids-math.ts';
import * as parallelDrawing from '../../src/components/math-lesson-demos/shapes/parallel-drawing-math.ts';
import * as transversal from '../../src/components/math-lesson-demos/shapes/perpendicular-parallel-math.ts';
import * as quad from '../../src/components/math-lesson-demos/shapes/quadrilaterals-math.ts';
import * as scale from '../../src/components/math-lesson-demos/symmetry/scale-math.ts';
import * as symmetry from '../../src/components/math-lesson-demos/symmetry/symmetry-math.ts';
import * as elapsed from '../../src/components/math-lesson-demos/time/elapsed-math.ts';
import * as clock from '../../src/components/math-lesson-demos/time/reading-math.ts';

// Group G5's lesson demos (elementary geometry, measurement and time): the math helpers behind each demo, checked
// against the numbers the lesson steps quote, the presets and the edge cases.

const G5 = [
  'measurement/area:shear', 'measurement/circle-area:sectors', 'measurement/circumference:unroll', 'measurement/rect-area:grid',
  'shapes/angle-sum:drag-vertex', 'shapes/angles:protractor', 'shapes/circles:chord', 'shapes/compass-drawing:triangle-arcs',
  'shapes/congruent-drawing:compass', 'shapes/congruent:overlay', 'shapes/cuboids:net-fold', 'shapes/parallel-drawing:slide',
  'shapes/perpendicular-parallel:transversal', 'shapes/quadrilaterals:family', 'symmetry/scale:center', 'symmetry/symmetry:fold-turn',
  'symmetry/symmetry:fold-turn:point', 'time/elapsed:timeline', 'time/reading:clock-hands',
];
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('every G5 demo id has its file and its name in the demos block', () => {
  assert.equal(G5.length, 19);
  for (const id of G5) {
    const at = id.indexOf(':'), file = new URL(`../../src/components/math-lesson-demos/${id.slice(0, at)}.tsx`, import.meta.url);
    assert.ok(existsSync(file), id);
    const block = readFileSync(file, 'utf8').match(/export const demos: LessonDemos = \{([\s\S]*?)\n\};/);
    assert.ok(block, id);
    const names = [...block[1].matchAll(/^\s*'([^']+)':/gm)].map(m => m[1]);
    assert.ok(names.includes(id.slice(at + 1)), id);
  }
});

test('measurement/area: shearing keeps base × height = 24, the triangle is half (12)', () => {
  for (const s of [-4, -1.5, 0, 2, 4]) {
    const p = area.parallelogram(s);
    const shoelace = Math.abs(p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y; }, 0)) / 2;
    close(shoelace, 24);
  }
  assert.equal(area.area(false), 24);
  assert.equal(area.area(true), 12);
  close(area.slantSide(3), 5);
  assert.equal(area.shearTriangles(0), null);
  assert.deepEqual(area.shearTriangles(2).out[0], [6, 0]);
  assert.deepEqual(area.baseExtension(-2), [-2, 0]);
  assert.deepEqual(area.baseExtension(9), [6, 9]);
  assert.equal(area.baseExtension(3), null);
});

test('measurement/circle-area: radius 5, the row tends to 15.7 × 5, neighbours share sides', () => {
  close(circleArea.HALF_CIRCUMFERENCE, 15.7);
  for (const n of circleArea.CUTS) {
    for (let i = 0; i + 1 < n; i++) {
      const a = circleArea.corners(n, i), b = circleArea.corners(n, i + 1);
      const shared = a.slice(1).some(p => b.slice(1).some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9) || Math.hypot(p[0] - b[0][0], p[1] - b[0][1]) < 1e-9);
      assert.ok(shared, `n=${n} i=${i}`);
    }
  }
  assert.ok(Math.abs(circleArea.rowWidth(64) - (15.7 + 5 * Math.sin(Math.PI / 64))) < 0.05);
  assert.ok(circleArea.rowWidth(4) > 17 && circleArea.rowWidth(4) < 18);
  assert.equal(circleArea.note(4), 'rough');
  assert.equal(circleArea.note(64), 'close');
  assert.equal(circleArea.turn(350, 10), 20);
  assert.equal(circleArea.turn(10, 190), 180);
});

test('measurement/circumference: diameter × 3.14 (4 cm → 12.56 cm), never the 6 cm of the quick check', () => {
  assert.equal(circumference.circumferenceText(4), '12.56');
  assert.equal(circumference.circumferenceText(3), '9.42');
  assert.equal(circumference.START_DIAMETER, 4);
  assert.ok(!circumference.DIAMETERS.includes(6));
  assert.equal(circumference.DIAMETERS[0], 3);
  assert.equal(circumference.DIAMETERS.at(-1), 8);
  for (const d of circumference.DIAMETERS) assert.ok(circumference.leftover(d) > 0.14 && circumference.leftover(d) < 0.15);
  assert.equal(circumference.nextDiameter(5.5, 1), 6.5);
  assert.equal(circumference.nextDiameter(8, 1), 8);
});

test('measurement/rect-area: the presets all have perimeter 20, areas 9, 16, 25', () => {
  assert.deepEqual(rectArea.PRESETS.map(p => rectArea.perimeter(p.tate, p.yoko)), [20, 20, 20]);
  assert.deepEqual(rectArea.PRESETS.map(p => rectArea.area(p.tate, p.yoko)), [9, 16, 25]);
  assert.equal(rectArea.area(rectArea.START.tate, rectArea.START.yoko), 16);
  assert.equal(rectArea.cellSize(10, 12), 24);
  assert.equal(rectArea.cellSize(1, 1), 40);
  assert.equal(rectArea.clampSide(0, 10), 1);
  assert.equal(rectArea.clampSide(13, 12), 12);
});

test('shapes/angle-sum: the three angles always show 180°', () => {
  const start = angleSum.shownAngles(angleSum.angles(angleSum.START));
  assert.deepEqual(start, [59, 45, 76]);
  assert.equal(start.reduce((s, x) => s + x, 0), 180);
  for (const q of [[5, 6], [0, 6], [10, 3], [4, 1]]) {
    const pts = angleSum.moveVertex(angleSum.START, 2, q);
    if (!angleSum.allowed(pts)) continue;
    assert.equal(angleSum.shownAngles(angleSum.angles(pts)).reduce((s, x) => s + x, 0), 180, String(q));
  }
  assert.ok(angleSum.angles([[0, 0], [4, 0], [0, 3]]).some(angleSum.isRight));
  assert.ok(!angleSum.allowed([[0, 0], [8, 0], [4, 0]]));
});

test('shapes/angles: reading a protractor (10° and 75° → 65°)', () => {
  assert.deepEqual(angles.reading(...angles.START), { kind: 'diff', big: 75, small: 10, angle: 65 });
  assert.deepEqual(angles.reading(0, 140), { kind: 'zero', angle: 140 });
  assert.deepEqual(angles.reading(30, 30), { kind: 'same' });
  assert.deepEqual(angles.reading(0, 180), { kind: 'straight' });
  assert.equal(angles.inner(40), 140);
  assert.ok(angles.tipsMerge(40, 50));
  assert.ok(!angles.tipsMerge(40, 55));
  // Grabbing a knob off-centre: the side keeps its mark until the finger moves, then moves by as much as the finger.
  assert.equal(angles.dragMark(75, 78.4, 78.4), 75);
  assert.equal(angles.dragMark(75, 78.4, 79.4), 75);
  assert.equal(angles.dragMark(75, 78.4, 88.4), 85);
  assert.equal(angles.dragMark(10, 12, -30), 0);
  assert.equal(angles.dragMark(170, 168, 200), 180);
  assert.equal(angles.outerAt(-1, 0), 0);
  close(angles.markAt(0, 1), 90);
});

test('shapes/circles: a chord is at most the diameter, 10 cm', () => {
  assert.equal(circles.lengthText(circles.chord(circles.START.p, circles.START.q)), '9.2');
  assert.equal(circles.lengthText(circles.chord(0, 165)), '9.9');
  assert.equal(circles.chord(0, 180), 10);
  assert.ok(circles.isDiameter(30, 210));
  for (let q = 0; q < 360; q += circles.STEP) if (!circles.isDiameter(0, q)) assert.ok(circles.chord(0, q) < 10);
  assert.equal(circles.opposite(270), 90);
  assert.ok(circles.samePoint(15, 375));
});

test('shapes/compass-drawing: the presets', () => {
  const kinds = compass.PRESETS.map(p => {
    const m = compass.meet(p.a, p.b, p.c);
    return m.kind === 'point' ? compass.kind(p.a, p.b, p.c) : m.kind;
  });
  assert.deepEqual(kinds, ['scalene', 'equilateral', 'isosceles', 'none']);
  assert.equal(compass.meet(6, 2, 4).kind, 'line');
  assert.equal(compass.meet(6, 1, 7).kind, 'line');
  close(compass.meet(5, 5, 5).y, 5 * Math.sqrt(3) / 2);
});

test('shapes/congruent-drawing: BC 7 cm, the start makes a triangle, 3 + 4 = 7 does not', () => {
  assert.equal(congruentDrawing.outcome(congruentDrawing.START.ab, congruentDrawing.START.ca), 'triangle');
  assert.equal(congruentDrawing.outcome(3, 4), 'onLine');
  assert.equal(congruentDrawing.outcome(8, 1), 'onLine');
  assert.equal(congruentDrawing.outcome(2, 3), 'none');
  // AB 8, CA 1: the sum 9 is more than 7, yet no triangle; the readout then shows the difference 8 − 1 = 7 = BC.
  assert.deepEqual(congruentDrawing.rule(8, 1), { kind: 'diff', abFirst: true, value: 7 });
  assert.deepEqual(congruentDrawing.rule(1, 8), { kind: 'diff', abFirst: false, value: 7 });
  assert.deepEqual(congruentDrawing.rule(3, 4), { kind: 'sum', value: 7 });
  assert.deepEqual(congruentDrawing.rule(congruentDrawing.START.ab, congruentDrawing.START.ca), { kind: 'sum', value: 10 });
  for (let ab = 1; ab <= 8; ab += 0.5) for (let ca = 1; ca <= 8; ca += 0.5) {
    const r = congruentDrawing.rule(ab, ca), out = congruentDrawing.outcome(ab, ca);
    // A sum shown is more than 7 exactly when there is a triangle (the difference covers the other no-triangle cases).
    if (r.kind === 'sum') assert.equal(r.value > 7, out === 'triangle', `${ab} ${ca}`);
    else assert.notEqual(out, 'triangle');
  }
  let top = 0;
  for (let ab = 1; ab <= 8; ab += 0.5) for (let ca = 1; ca <= 8; ca += 0.5) {
    const m = congruentDrawing.vertexA(ab, ca);
    if (m.kind === 'point') top = Math.max(top, m.y);
  }
  assert.ok(top < 7.3 && top > 7.1);
});

test('shapes/congruent: the copy fits only unflipped at turn 0, near the original', () => {
  assert.equal(congruent.status(congruent.LEFT, 0, false), 'fit');
  assert.equal(congruent.status(congruent.LEFT, 3, false), 'fit');
  assert.equal(congruent.status(congruent.LEFT, 90, false), 'turn');
  assert.equal(congruent.status(congruent.LEFT, 0, true), 'flip');
  assert.equal(congruent.status(congruent.RIGHT, 0, false), null);
  // "Flip it over and it will fit" only when flipping alone makes it fit: from the start pose (flipped, turned 120°),
  // dragged onto ABC, the copy needs a flip and then a turn, and after the flip it still has to be turned.
  assert.equal(congruent.status(congruent.LEFT, congruent.START.turn, congruent.START.flip), 'flipTurn');
  assert.equal(congruent.status(congruent.LEFT, 357, true), 'flip');
  for (let turn = 0; turn < 360; turn += 30) {
    const st = congruent.status(congruent.LEFT, turn, true);
    const after = congruent.flipped({ turn, flip: true });
    assert.equal(st === 'flip', congruent.status(congruent.LEFT, after.turn, after.flip) === 'fit', String(turn));
  }
  const afterFlip = congruent.flipped(congruent.START);
  assert.equal(congruent.status(congruent.LEFT, afterFlip.turn, afterFlip.flip), 'turn');
  const copy = congruent.placeCopy(congruent.LEFT, 0, false), orig = congruent.placeCopy(congruent.LEFT, 0, false);
  assert.deepEqual(copy, orig);
  assert.deepEqual(congruent.flipped({ turn: 120, flip: true }), { turn: 240, flip: false });
  const side = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  const c = congruent.placeCopy(congruent.RIGHT, 120, true);
  close(side(c[0], c[1]), congruent.AB, 1e-6);
  close(side(c[1], c[2]), congruent.BC, 1e-6);
  close(side(c[2], c[0]), congruent.CA, 1e-6);
  assert.deepEqual(congruent.clampAt([0, 500]), [84, 176]);
});

test('shapes/cuboids: every net folds into a cube; 1–6, 2–4, 3–5 face each other', () => {
  for (const net of Object.keys(cuboids.NETS)) {
    assert.deepEqual(cuboids.oppositePairs(net), [[1, 6], [2, 4], [3, 5]], net);
    const centres = cuboids.folded(net, 90).map(cuboids.centroid);
    for (let i = 0; i < centres.length; i++) for (let j = i + 1; j < centres.length; j++)
      assert.ok(Math.hypot(...centres[i].map((x, k) => x - centres[j][k])) > cuboids.SIDE / 2, `${net} ${i} ${j}`);
    assert.equal(cuboids.oppositeOf(net, 2), 4);
  }
});

test('shapes/parallel-drawing: sliding keeps the width the same at both places; a turned ruler does not', () => {
  const r = parallelDrawing.ruler1(40, 0);
  const [g] = parallelDrawing.gaps([{ p: r.corner, dir: r.dir }]);
  assert.ok(g.parallel);
  assert.equal(parallelDrawing.cmText(g.widths[0]), '1.0');
  assert.equal(parallelDrawing.cmText(g.widths[1]), '1.0');
  const turned = parallelDrawing.ruler1(40, parallelDrawing.turnAt(40, true));
  const [h] = parallelDrawing.gaps([{ p: turned.corner, dir: turned.dir }]);
  assert.ok(!h.parallel);
  assert.notEqual(parallelDrawing.cmText(h.widths[0]), parallelDrawing.cmText(h.widths[1]));
  assert.equal(parallelDrawing.withLine([1, 2, 3, 4], 5).length, parallelDrawing.MAX_LINES);
  // Turned by mistake, ruler 1 swings about the end of its short leg on the rail: it never crosses into ruler 2.
  for (let slide = 0; slide <= parallelDrawing.MAX_SLIDE_TURNING; slide += parallelDrawing.STEP) {
    const r1 = parallelDrawing.ruler1(slide, parallelDrawing.turnAt(slide, true));
    for (const p of [r1.corner, r1.long, r1.short]) assert.ok(parallelDrawing.rightOfRail(p) >= -1e-9, String(slide));
    if (slide >= 2 * parallelDrawing.STEP) {
      const [w] = parallelDrawing.gaps([{ p: r1.corner, dir: r1.dir }]);
      assert.ok(w.labelled && !w.parallel && w.widths[1] > w.widths[0], String(slide));
    }
  }
  const { RULER2 } = parallelDrawing;
  for (const p of [RULER2.corner, RULER2.long, RULER2.short]) assert.ok(parallelDrawing.rightOfRail(p) <= 1e-9);
});

test('shapes/perpendicular-parallel: same angle with c (60°) means parallel', () => {
  assert.equal(transversal.angleAtP(0), 60);
  assert.equal(transversal.angleAtP(transversal.START_TURN), 45);
  assert.ok(transversal.isParallel(0));
  assert.equal(transversal.meeting(0), null);
  close(transversal.P[1], transversal.A_Y - 90);
  const m = transversal.meeting(30);
  assert.ok(m.inside && Math.abs(m.x - 26) < 1);
  assert.deepEqual([transversal.meeting(15).inside, transversal.meeting(15).side], [false, 'left']);
  assert.equal(transversal.meeting(-10).side, 'right');
  assert.equal(transversal.turnAt(10, 10), 30);
  assert.equal(transversal.turnAt(100, 1), 0);
  assert.equal(transversal.turnAt(-5, -5), -30);
  // Grabbing the knob off-centre does not make line b jump; it turns by as much as the finger does.
  assert.equal(transversal.dragTurn(15, 18.6, 18.6), 15);
  assert.equal(transversal.dragTurn(15, 18.6, 26), 20);
  assert.equal(transversal.dragTurn(15, 18.6, 90), 30);
  assert.equal(transversal.dragTurn(-25, -20, -90), -30);
  assert.equal(transversal.angleAt(-3, 1), 90);
});

test('shapes/quadrilaterals: names, conditions and the family', () => {
  const at = (ab, ad, angle, trap = false, t = ab) => ({ ab, ad, angle, trap, t });
  assert.deepEqual(quad.PRESETS.map(p => quad.name(at(p.ab, p.ad, p.angle))), ['parallelogram', 'rhombus', 'rectangle', 'square']);
  assert.deepEqual(quad.family('square'), ['rectangle', 'rhombus', 'parallelogram']);
  assert.deepEqual(quad.family('rhombus'), ['parallelogram']);
  assert.deepEqual(quad.family('parallelogram'), []);
  assert.deepEqual(quad.conditions(at(5, 5, 90)), { pairs: 2, equalSides: true, rightAngles: true });
  assert.equal(quad.name(at(6, 4, 70, true, 3)), 'trapezoid');
  assert.equal(quad.conditions(at(6, 4, 70, true, 3)).pairs, 1);
  assert.equal(quad.name(at(6, 4, 70, true, 6)), 'parallelogram');
  assert.equal(quad.clampT(7, 5), 5);
  assert.equal(quad.clampT(0, 5), 1);
  // Diagonals: always bisect in a parallelogram; equal in a rectangle; perpendicular in a rhombus.
  const d = s => { const g = quad.diagonals(s); return [g.bisect, g.equal, g.perpendicular]; };
  assert.deepEqual(d(at(6, 4, 70)), [true, false, false]);
  assert.deepEqual(d(at(7, 4, 90)), [true, true, false]);
  assert.deepEqual(d(at(5, 5, 50)), [true, false, true]);
  assert.deepEqual(d(at(5, 5, 90)), [true, true, true]);
  assert.equal(d(at(6, 4, 70, true, 3))[0], false);
  // The widest and tallest shapes fit the frame at 18 px a cm (269 px across, 144 px up).
  for (const s of [at(8, 8, 30), at(8, 8, 150), at(8, 8, 150, true, 8), at(8, 8, 30, true, 8)]) {
    const b = quad.bounds(s);
    assert.ok((b.right - b.left) * 18 <= 270 && b.height * 18 <= 144.01, JSON.stringify(s));
  }
});

test('symmetry/scale: corresponding sides grow by the factor, angles stay, AB ∥ DE', () => {
  const r = k => scale.readings(k);
  // Two decimals, so that the factor checks out on the numbers shown: 2.83 × 2 = 5.66, 2.83 × 3 = 8.49.
  assert.deepEqual([r(2).ab, r(2).de, r(2).bc, r(2).ef], [3, 6, 2.83, 5.66]);
  assert.deepEqual([r(3).de, r(3).ef], [9, 8.49]);
  assert.deepEqual([r(0.5).de, r(0.5).ef], [1.5, 1.41]);
  for (const k of [2, 3]) close(r(k).ef, Math.round(r(k).bc * k * 100) / 100);
  assert.equal(scale.numText(r(2).ef), '5.66');
  assert.equal(scale.numText(1.5), '1.5');
  for (const k of scale.FACTORS) {
    assert.equal(r(k).angleB, 45);
    assert.equal(r(k).angleE, 45);
    assert.ok(scale.parallel(k));
  }
  assert.deepEqual(scale.image(3).E, [12, 3]);
  assert.deepEqual(scale.image(3).F, [6, 9]);
  assert.ok(!scale.FACTORS.includes(1));
  assert.equal(scale.factorText(0.5), '1/2');
});

test('symmetry/symmetry: line mode (BG = FG = 3) and point mode (OP = OS ≈ 4.1)', () => {
  assert.ok(symmetry.lineSymmetric());
  assert.ok(symmetry.pointSymmetric());
  const b = symmetry.lineInfo(1);
  assert.deepEqual([b.onAxis, symmetry.LINE_NAMES[b.mate], b.toG, b.mateToG, b.G], [false, 'F', 3, 3, [0, 5]]);
  const c = symmetry.lineInfo(2);
  assert.deepEqual([symmetry.LINE_NAMES[c.mate], c.toG, c.mateToG], ['E', 2, 2]);
  assert.equal(symmetry.lineInfo(0).onAxis, true);
  assert.equal(symmetry.lineInfo(3).onAxis, true);
  assert.deepEqual(symmetry.mateSides(1), [[4, 5], [5, 0]]);
  assert.deepEqual([0, 1, 2].map(i => symmetry.pointInfo(i).d), [4.1, 4.5, 3.6]);
  for (let i = 0; i < 6; i++) assert.equal(symmetry.pointInfo(i).d, symmetry.pointInfo(i).mateD);
  assert.equal(symmetry.POINT_NAMES[symmetry.pointInfo(0).mate], 'S');
  assert.ok(symmetry.covers(180));
  assert.ok(!symmetry.covers(90));
  assert.ok(!symmetry.covers(60));
  assert.deepEqual([symmetry.foldScale(0), symmetry.foldScale(0.5), symmetry.foldScale(1)], [1, 0, -1]);
});

test('time/elapsed: split at the o\'clock times and add the parts', () => {
  const eq = (a, b, lang = 'ja') => elapsed.equation(lang, a, b);
  assert.equal(eq(470, 505), '10分 ＋ 25分 ＝ 35分');
  assert.equal(eq(605, 640), '35分');
  assert.equal(eq(455, 600), '25分 ＋ 2時間 ＝ 2時間25分');
  assert.equal(eq(685, 790), '35分 ＋ 1時間 ＋ 10分 ＝ 1時間45分');
  assert.equal(eq(470, 535), '10分 ＋ 55分 ＝ 65分 ＝ 1時間5分');
  assert.equal(eq(420, 600), '3時間');
  assert.equal(eq(470, 505, 'en'), '10 min + 25 min = 35 min');
  assert.equal(eq(685, 790, 'zh'), '35分 + 1小时 + 10分 = 1小时45分');
  for (const lang of ['en', 'zh']) assert.ok(!/[＋＝：・]/.test(eq(470, 535, lang) + eq(455, 600, lang)), lang);
  assert.equal(elapsed.clockText('ja', 470), '午前7時50分');
  assert.equal(elapsed.clockText('ja', 730), '午後0時10分');
  assert.equal(elapsed.clockText('ja', 720), '正午');
  assert.equal(elapsed.clockText('en', 790), '1:10 p.m.');
  assert.equal(elapsed.clockText('zh', 730), '中午12时10分');
  assert.deepEqual(elapsed.axis(470, 505), { from: 420, to: 540 });
  assert.deepEqual(elapsed.axis(455, 600), { from: 420, to: 600 });
  // The buttons stop at 6 a.m., 6 p.m. and 5 minutes apart.
  assert.deepEqual(elapsed.moves('start', { start: 360, end: 400 }), [null, null, 365, null]);
  assert.deepEqual(elapsed.moves('end', { start: 360, end: 1080 }), [1020, 1075, null, null]);
  assert.deepEqual(elapsed.moves('end', { start: 500, end: 505 }), [null, null, 510, 565]);
  assert.deepEqual(elapsed.PRESETS.map(p => elapsed.total(p.start, p.end)), [35, 35, 105]);
});

test('time/reading: the long hand counts by 5s; passing 12 moves the hour', () => {
  const r = clock.reading(clock.START);
  assert.deepEqual([r.h, r.m, r.digital, r.minute.kind, r.minute.n], [10, 20, '10:20', 'on', 4]);
  assert.deepEqual([r.hour.a, r.hour.b], [10, 11]);
  const z = clock.reading(3 * 60);
  assert.deepEqual([z.hour.kind, z.minute.kind, z.digital], ['on', 'twelve', '3:00']);
  const b = clock.reading(12 * 60 + 23);
  assert.deepEqual([b.h, b.hour.b, b.minute.a, b.minute.b, b.minute.base, b.minute.past], [12, 1, 4, 5, 20, 3]);
  const e = clock.reading(2);
  assert.deepEqual([e.minute.a, e.minute.b, e.minute.base], [12, 1, 0]);
  assert.equal(clock.reading(clock.step(12 * 60 + 59, 1)).digital, '1:00');
  assert.equal(clock.reading(clock.step(60, -1)).digital, '12:59');
  // Dragging the long hand past 12 clockwise adds an hour, back past 12 takes one away.
  assert.equal(clock.reading(clock.dragTo(10 * 60 + 58, 6)).digital, '11:01');
  assert.equal(clock.reading(clock.dragTo(11 * 60 + 1, 354)).digital, '10:59');
  assert.equal(clock.reading(clock.dragTo(10 * 60 + 20, 180)).digital, '10:30');
  close(clock.hourAngle(10 * 60 + 30), 315);
  assert.deepEqual(clock.PRESETS.map(p => clock.reading(p.t).digital), ['10:20', '6:30', '1:45', '12:10']);
});
