import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { addOne, addTen, blocksOf, countOf, removeOne } from '../../src/components/math-lesson-demos/place-value/to-100-math.ts';
import { kanji, leadGroup, numerals, shift, withUnits, words } from '../../src/components/math-lesson-demos/place-value/ten-thousands-math.ts';
import { lookedDigit, roundCase, roundTo } from '../../src/components/math-lesson-demos/rounding/rounding-math.ts';
import { answer, equation, fits, ruleOf, switchMode } from '../../src/components/math-lesson-demos/signed/four-operations-math.ts';
import { mixedOf, nearestNumerator } from '../../src/components/math-lesson-demos/fraction/meaning-math.ts';
import { canMerge, canSplit, lowest, pushChain } from '../../src/components/math-lesson-demos/fraction/simplify-math.ts';
import { common, less, tail } from '../../src/components/math-lesson-demos/fraction/add-sub-math.ts';
import { areaOf, perOne } from '../../src/components/math-lesson-demos/fraction/mul-div-math.ts';
import { makeTen, placesAfter, takeFromTen } from '../../src/components/math-lesson-demos/addition/carry-math.ts';
import { addOk, addParts, subOk, subParts } from '../../src/components/math-lesson-demos/addition/two-digit-math.ts';
import { repeated, turned } from '../../src/components/math-lesson-demos/multiplication/times-table-math.ts';
import { columnRows, partials } from '../../src/components/math-lesson-demos/multiplication/by-two-digit-math.ts';
import { clampSplit, distribute } from '../../src/components/math-lesson-demos/arith/rules-math.ts';
import { factors, pairs, squarest } from '../../src/components/math-lesson-demos/divisors/divisors-math.ts';
import { commonFactors, fitSide, gcd, tiling } from '../../src/components/math-lesson-demos/divisors/gcd-lcm-math.ts';
import { refit } from '../../src/components/math-lesson-demos/division/basic-math.ts';
import { clampN, divide } from '../../src/components/math-lesson-demos/division-remainder/remainder-math.ts';
import { area } from '../../src/components/math-lesson-demos/decimal/mul-div-math.ts';
import { absLine, arg, argLine, form, mul, W_CHOICES, wrap } from '../../src/components/math-lesson-demos/complex/plane-math.ts';
import { digitChar, maxValue, rebase, step, valueOf } from '../../src/components/math-lesson-demos/integers/base-n-math.ts';
import { congruent, divmod } from '../../src/components/math-lesson-demos/integers/congruence-math.ts';
import { divisions, squares } from '../../src/components/math-lesson-demos/integers/euclid-math.ts';

// Group G1's lesson demos (the number units): the math helpers behind each demo, checked against the numbers the
// lesson steps quote, the presets and the edge cases.

const G1 = [
  'place-value/to-100:bundle', 'place-value/ten-thousands:shift-table', 'place-value/ten-thousands:shift-table:large',
  'rounding/rounding:number-line', 'signed/four-operations:number-line', 'fraction/meaning:number-line',
  'fraction/meaning:number-line:mixed', 'fraction/simplify:regroup', 'fraction/add-sub:common-cut', 'fraction/mul-div:area-grid',
  'fraction/mul-div:double-line', 'addition/carry:ten-frame', 'addition/two-digit:blocks', 'multiplication/times-table:array',
  'multiplication/by-two-digit:area', 'arith/rules:array-split', 'divisors/divisors:rectangles', 'divisors/gcd-lcm:tiles',
  'division/basic:share-group', 'division-remainder/remainder:groups', 'decimal/mul-div:area-grid', 'complex/plane:multiply',
  'integers/base-n:counter', 'integers/congruence:clock', 'integers/euclid:squares',
];

test('every G1 demo id has its file and its name in the demos block', () => {
  assert.equal(G1.length, 25);
  for (const id of G1) {
    const at = id.indexOf(':'), file = new URL(`../../src/components/math-lesson-demos/${id.slice(0, at)}.tsx`, import.meta.url);
    assert.ok(existsSync(file), id);
    const block = readFileSync(file, 'utf8').match(/export const demos: LessonDemos = \{([\s\S]*?)\n\};/);
    assert.ok(block, id);
    const names = [...block[1].matchAll(/^\s*'([^']+)':/gm)].map(m => m[1]);
    assert.ok(names.includes(id.slice(at + 1)), id);
  }
});

test('place-value/to-100: ten loose blocks bundle into a rod', () => {
  const at19 = blocksOf(19), next = addOne(at19);
  assert.equal(countOf(at19), 19);
  assert.equal(countOf(next.shown), 20);
  assert.equal(next.shown.loose.length, 10);
  assert.deepEqual([next.final.rods.length, next.final.loose.length], [2, 0]);
  const back = removeOne(blocksOf(20));
  assert.equal(back.shown.loose.length, 10);
  assert.equal(countOf(back.final), 19);
  assert.equal(countOf(addTen(blocksOf(18)).final), 28);
  assert.equal(countOf(removeOne(blocksOf(0)).final), 0);
});

test('place-value/ten-thousands: shifting by places and reading the result', () => {
  assert.equal(shift('350', 1, 8), '3500');
  assert.equal(shift('350', 2, 8), '35000');
  assert.equal(kanji('35000', 'ja'), '三万五千');
  assert.equal(kanji('350', 'ja'), '三百五十');
  assert.equal(shift('8000', -1, 8), '800');
  assert.equal(shift('47', -1, 8), null);
  assert.equal(kanji('110', 'zh'), '一百一十');
  assert.equal(kanji('4070', 'zh'), '四千零七十');
  assert.equal(words('35000'), 'thirty-five thousand');
  assert.equal(numerals('35000', 'en'), '35,000');
  const big = shift(`2${'0'.repeat(11)}`, 1, 16);
  assert.equal(withUnits(big, 'ja'), '2兆');
  assert.equal(withUnits(big, 'zh'), '2万亿');
  assert.equal(withUnits(big, 'en'), '2 trillion');
  assert.equal(withUnits(shift(`3${'0'.repeat(11)}`, -1, 16), 'ja'), '300億');
  assert.equal(withUnits('470000000', 'ja'), '4億7000万');
  assert.equal(withUnits('470000000', 'en'), '470 million');
  assert.equal(leadGroup('35000', 4), 1);
});

test('rounding: 347 and the presets', () => {
  assert.equal(roundTo(347, 10), 350);
  assert.equal(roundTo(347, 100), 300);
  assert.equal(roundTo(345, 10), 350);
  assert.equal(roundTo(962, 100), 1000);
  assert.equal(lookedDigit(347, 100), 4);
  assert.deepEqual(['345', '340', '347', '342'].map(n => roundCase(Number(n), 10)), ['middle', 'same', 'up', 'down']);
});

test('signed/four-operations: moves on the number line', () => {
  assert.equal(answer(2, -5, 'add'), -3);
  assert.equal(equation(2, -5, 'add'), '2 + (−5) = −3');
  assert.equal(answer(-6, 4, 'add'), -2);
  assert.equal(equation(-1, 7, 'sub'), '(−1) − (+7) = −8');
  assert.deepEqual([ruleOf(3, 0), ruleOf(0, 4), ruleOf(3, -3), ruleOf(3, 4), ruleOf(2, -5)], ['zero-move', 'zero-start', 'cancel', 'same', 'different']);
  assert.ok(fits(2, -5, 'add'));
  assert.deepEqual(switchMode(2, -5, 'add'), { b: -5, reset: false });
});

test('fraction/meaning: snapping to the new denominator and mixed numbers', () => {
  assert.equal(nearestNumerator(3, 4, 8, 0, 16), 6);
  assert.equal(nearestNumerator(3, 4, 6, 0, 12), 4);
  assert.equal(nearestNumerator(1, 2, 3, 0, 6), 1); // 1.5 is a tie: the smaller one
  assert.deepEqual(mixedOf(5, 3), { q: 1, r: 2 });
  assert.deepEqual(mixedOf(13, 6), { q: 2, r: 1 });
  assert.deepEqual(mixedOf(9, 4), { q: 2, r: 1 });
});

test('fraction/simplify: splitting and merging pieces', () => {
  assert.ok(canSplit(12, 2));
  assert.ok(!canSplit(13, 2));
  assert.ok(canMerge(6, 16, 2));
  assert.ok(!canMerge(5, 20, 2));
  assert.ok(lowest(1, 2) && !lowest(5, 20) && !lowest(7, 21));
  assert.deepEqual(pushChain([[1, 2], [2, 4], [3, 6], [4, 8]], [5, 10]), [[2, 4], [3, 6], [4, 8], [5, 10]]);
});

test('fraction/add-sub: common denominators and the answer', () => {
  assert.deepEqual(common(1, 2, 1, 4, 'add'), { L: 4, A: 2, C: 1, S: 3 });
  assert.deepEqual(common(2, 5, 1, 3, 'add'), { L: 15, A: 6, C: 5, S: 11 });
  assert.deepEqual(common(3, 5, 1, 6, 'sub'), { L: 30, A: 18, C: 5, S: 13 });
  assert.deepEqual(tail(3, 4), []);
  assert.deepEqual(tail(4, 4), ['1']);
  assert.deepEqual(tail(2, 6), ['\\frac{1}{3}']);
  assert.deepEqual(tail(10, 6), ['1\\frac{4}{6}', '1\\frac{2}{3}']);
  assert.ok(less(1, 2, 3, 4) && !less(3, 4, 1, 2));
});

test('fraction/mul-div: the area grid and the double number line', () => {
  assert.deepEqual(areaOf(2, 3, 3, 5), { squares: 15, shaded: 6, simple: [2, 5] });
  assert.deepEqual(areaOf(3, 4, 5, 6), { squares: 24, shaded: 15, simple: [5, 8] });
  assert.deepEqual(perOne(2, 5, 3, 4), { perPart: [2, 15], answer: [8, 15] });
});

test('addition/carry: making ten and taking from ten', () => {
  assert.deepEqual(makeTen(8, 5), { big: 'a', give: 2, rest: 3, sum: 13, steps: '8 + 5 = 8 + 2 + 3 = 10 + 3 = 13' });
  assert.equal(makeTen(2, 9).steps, '2 + 9 = 1 + 1 + 9 = 1 + 10 = 11');
  assert.equal(makeTen(3, 4), null);
  assert.equal(makeTen(6, 4).steps, '6 + 4 = 10');
  assert.deepEqual(takeFromTen(4, 9), { fromTen: true, result: 5, steps: '14 − 9 = (10 − 9) + 4 = 1 + 4 = 5' });
  assert.equal(takeFromTen(6, 2).fromTen, false);
  const after = placesAfter(8, 5);
  assert.deepEqual(after.b.filter(([frame]) => frame === 0).length, 2);
});

test('addition/two-digit: carrying and borrowing', () => {
  assert.deepEqual(addParts(38, 45), { ones: 13, carry: 1, onesDigit: 3, tens: 8, sum: 83 });
  assert.equal(subParts(61, 27).diff, 34);
  assert.ok(subParts(61, 27).borrow);
  assert.ok(addOk(38, 45) && !addOk(60, 45));
  assert.ok(subOk(61, 27) && !subOk(27, 61));
});

test('multiplication: the times-table array and the 2-digit area', () => {
  assert.equal(repeated(3, 5), '3 + 3 + 3 + 3 + 3');
  assert.deepEqual(turned(0, 0, 5), { row: 0, col: 4 });
  assert.deepEqual(partials(24, 36), { tens: 30, ones: 6, top: 720, bottom: 144, total: 864 });
  assert.deepEqual(columnRows(24, 36), { first: 144, second: 72 });
  assert.equal(partials(35, 42).total, 1470);
  assert.equal(partials(19, 50).total, 950);
});

test('arith/rules: the distributive law on the array', () => {
  assert.deepEqual(distribute(10, 3, 4, 'add'), ['(10 + 3) × 4 = 10 × 4 + 3 × 4', '= 40 + 12 = 52']);
  assert.deepEqual(distribute(8, 2, 7, 'add'), ['(8 + 2) × 7 = 8 × 7 + 2 × 7', '= 56 + 14 = 70']);
  assert.deepEqual(distribute(12, 2, 5, 'sub'), ['(12 − 2) × 5 = 12 × 5 − 2 × 5', '= 60 − 10 = 50']);
  assert.deepEqual([clampSplit(0, 13), clampSplit(20, 13)], [1, 12]);
});

test('divisors: rectangles, common factors and tiles', () => {
  assert.deepEqual(pairs(24), [[1, 24], [2, 12], [3, 8], [4, 6]]);
  assert.deepEqual(factors(24), [1, 2, 3, 4, 6, 8, 12, 24]);
  assert.equal(squarest(24), 3);
  assert.deepEqual(pairs(16).at(-1), [4, 4]);
  assert.deepEqual(factors(45), [1, 3, 5, 9, 15, 45]);
  assert.deepEqual(commonFactors(12, 18), [1, 2, 3, 6]);
  assert.equal(gcd(12, 18), 6);
  assert.deepEqual(tiling(12, 18, 3), { down: 4, across: 6, restH: 0, restW: 0 });
  assert.deepEqual(tiling(12, 18, 4), { down: 3, across: 4, restH: 0, restW: 2 });
  assert.equal(fitSide(9, 8, 12), 8);
  assert.deepEqual(commonFactors(21, 35), [1, 7]);
});

test('division: sharing, grouping and the remainder', () => {
  assert.equal(refit(12, 3, 5), 20);
  assert.deepEqual(divide(14, 3), { q: 4, r: 2 });
  assert.deepEqual(divide(29, 9), { q: 3, r: 2 });
  assert.deepEqual(divide(35, 5), { q: 7, r: 0 });
  assert.deepEqual([clampN(40, 3), clampN(1, 3)], [29, 3]);
});

test('decimal/mul-div: tenths times tenths on the hundred grid', () => {
  assert.equal(area(16, 23).trimmed, '3.68');
  assert.deepEqual([area(12, 25).raw, area(12, 25).trimmed, area(12, 25).trailing], ['3.00', '3', true]);
  assert.deepEqual([area(3, 2).trimmed, area(3, 2).under100], ['0.06', true]);
  assert.deepEqual([area(2, 5).raw, area(2, 5).trimmed], ['0.10', '0.1']);
  assert.equal(area(5, 5).trimmed, '0.25');
});

test('complex/plane: multiplying turns and stretches', () => {
  assert.deepEqual(mul({ re: 2, im: 1 }, { re: 0, im: 1 }), { re: -1, im: 2 });
  assert.equal(form({ re: -1, im: 2 }), '−1 + 2i');
  assert.equal(arg({ re: 0, im: 0 }), null);
  assert.equal(arg({ re: -1, im: 0 }), Math.PI);
  assert.equal(wrap(4).turns, -1);
  assert.ok(Math.abs(wrap(4).angle - (4 - 2 * Math.PI)) < 1e-12);
  assert.equal(wrap(-Math.PI).angle, Math.PI);
  assert.deepEqual(W_CHOICES.map(c => c.key), ['i', '-1', 'r3', '2i', 'half']);
});

test('complex/plane: the readout never joins rounded numbers with "="', () => {
  const w = key => W_CHOICES.find(c => c.key === key).w;
  // 2 + i with 2i: |z| = √5 ≈ 2.236, so 2.24 × 2.00 is not 4.47.
  assert.equal(absLine({ re: 2, im: 1 }, w('2i')), '2.24 × 2.00 ≈ 4.47');
  // Exact numbers keep "=": 2i (|z| = 2) with i.
  assert.equal(absLine({ re: 0, im: 2 }, w('i')), '2.00 × 1.00 = 2.00');
  assert.equal(absLine({ re: 2, im: 0 }, w('half')), '2.00 × 0.50 = 1.00');
  // Angles in radians are rounded: "≈"; 0 + 0 = 0 is exact.
  assert.deepEqual(argLine(arg({ re: 2, im: 1 }), arg(w('i'))), { text: '0.46 + 1.57 ≈ 2.03', turns: 0 });
  assert.deepEqual(argLine(0, 0), { text: '0.00 + 0.00 = 0.00', turns: 0 });
  // −2 + 2i with i: the sum 3.93 leaves −π..π; the sum comes first, then the angle it becomes.
  assert.deepEqual(argLine(arg({ re: -2, im: 2 }), arg(w('i'))), { text: '2.36 + 1.57 ≈ 3.93 → −2.36', turns: -1 });
  // −2 − 2i with −1: −2.36 + 3.14 = 0.79, no wrap.
  assert.deepEqual(argLine(arg({ re: -2, im: -2 }), arg(w('-1'))), { text: '−2.36 + 3.14 ≈ 0.79', turns: 0 });
});

test('integers/base-n: carrying and changing the base', () => {
  assert.equal(valueOf([1, 0, 1, 1, 0], 2), 22);
  assert.equal(valueOf([0, 1, 1, 0, 1], 2), 13);
  assert.equal(valueOf([0, 0, 2, 1, 2], 3), 23);
  assert.deepEqual(step([0, 1, 1, 1, 1], 2, 1), { digits: [1, 0, 0, 0, 0], changed: [0, 1, 2, 3] });
  assert.deepEqual(step([0, 0, 9, 9, 9], 10, 1).digits, [0, 1, 0, 0, 0]);
  assert.deepEqual(step([0, 0, 0, 15, 15], 16, 1).digits, [0, 0, 1, 0, 0]);
  assert.deepEqual(step([1, 0, 0, 0, 0], 2, -1).digits, [0, 1, 1, 1, 1]);
  assert.equal(step([1, 1, 1, 1, 1], 2, 1), null);
  assert.equal(step([0, 0, 0, 0, 0], 2, -1), null);
  assert.deepEqual([maxValue(2), maxValue(16)], [31, 1048575]);
  assert.deepEqual(rebase([1, 0, 1, 1, 0], 2, 16), { digits: [0, 0, 0, 1, 6], fits: true });
  assert.deepEqual(rebase([0, 0, 9, 9, 9], 10, 2), { digits: [0, 0, 0, 0, 0], fits: false });
  assert.deepEqual([digitChar(9), digitChar(10), digitChar(15)], ['9', 'A', 'F']);
});

test('integers/congruence: remainders and congruent numbers', () => {
  assert.deepEqual(divmod(16, 7), { q: 2, r: 2 });
  assert.deepEqual(divmod(100, 7), { q: 14, r: 2 });
  assert.deepEqual(divmod(15, 12), { q: 1, r: 3 });
  assert.deepEqual(divmod(-3, 7), { q: -1, r: 4 });
  assert.deepEqual(divmod(-7, 5), { q: -2, r: 3 });
  // A window of 6 numbers in a row, a as near its middle as the ends allow, and where the list was cut ("…").
  assert.deepEqual(congruent(16, 7, 0, 60), { list: [2, 9, 16, 23, 30, 37], before: false, after: true });
  assert.deepEqual(congruent(58, 7, 0, 60), { list: [23, 30, 37, 44, 51, 58], before: true, after: false });
  assert.deepEqual(congruent(37, 7, 0, 60), { list: [23, 30, 37, 44, 51, 58], before: true, after: false });
  assert.deepEqual(congruent(30, 7, 0, 60), { list: [16, 23, 30, 37, 44, 51], before: true, after: true });
  assert.deepEqual(congruent(15, 12, 0, 60), { list: [3, 15, 27, 39, 51], before: false, after: false });
  assert.deepEqual(congruent(-3, 7, -20, 60), { list: [-17, -10, -3, 4, 11, 18], before: false, after: true });
  // Never a jump: the numbers shown are always m apart, and a is among them.
  for (let m = 2; m <= 12; m++) for (let a = 0; a <= 60; a++) {
    const { list } = congruent(a, m, 0, 60);
    assert.ok(list.includes(a), `${a} mod ${m}`);
    for (let i = 1; i < list.length; i++) assert.equal(list[i] - list[i - 1], m, `${a} mod ${m}`);
  }
});

test('integers/euclid: divisions and the squares they cut', () => {
  assert.deepEqual(divisions(30, 21), [{ a: 30, b: 21, q: 1, r: 9 }, { a: 21, b: 9, q: 2, r: 3 }, { a: 9, b: 3, q: 3, r: 0 }]);
  assert.equal(divisions(34, 21).length, 7);
  assert.equal(divisions(34, 21).at(-1).b, 1);
  assert.equal(divisions(40, 24).at(-1).b, 8);
  assert.deepEqual(divisions(5, 5), [{ a: 5, b: 5, q: 1, r: 0 }]);
  let most = 0;
  for (let a = 1; a <= 40; a++) for (let b = 1; b <= a; b++) most = Math.max(most, divisions(a, b).length);
  assert.equal(most, 7); // the 7-row equation area is always enough
  const cut = squares(30, 21);
  assert.equal(cut.length, 6);
  assert.equal(cut.reduce((sum, s) => sum + s.side ** 2, 0), 30 * 21);
  assert.deepEqual(cut.at(-1), { x: 27, y: 18, side: 3, step: 2 }); // the 9 × 3 strip at the bottom right
});
