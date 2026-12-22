import assert from 'node:assert/strict';
import test from 'node:test';
import { HEIGHT, METHODS, WIDTH, enough, folded, meanError, quantize, samples, scene, stepSize, unseen, waveAt } from './lesson-demos/media/digitization-math.ts';
import { MOVES, SAME, SHAPE, TIP, after, apply, journey, project, rasterize, same, stage, together } from './lesson-demos/media/graphics-math.ts';
import { AWKWARD, GLARE, PAIRS, PLAIN, contrast, inGrey, isGoal, luminance, pressAwkward, pressPlain, shade } from './lesson-demos/media/ui-math.ts';
import { TEXTS, decode, encode, formOf, pack, roundTrip, textOf, uPlus } from './lesson-demos/media/characters-math.ts';

test('characters: UTF-8 is packed as the platform packs it', () => {
  for (const letter of ['A', '~', 'é', 'Я', 'あ', '山', '川', '月', '\uFFFD', '😀', '🌸']) {
    const code = letter.codePointAt(0), packed = pack(code);
    assert.deepEqual(packed.map(p => p.byte), [...new TextEncoder().encode(letter)], letter);
    assert.equal(packed.length, formOf(code).bytes);
    assert.ok(packed.every(p => p.mark.length + p.bits.length === 8));
  }
  assert.equal(uPlus('あ'.codePointAt(0)), 'U+3042');
  assert.deepEqual([0x7F, 0x80, 0x7FF, 0x800, 0xFFFF, 0x10000].map(code => formOf(code).bytes), [1, 2, 2, 3, 3, 4]);
});

test('characters: the misread texts are what a browser shows', () => {
  for (const text of TEXTS) for (const saved of ['utf-8', 'shift_jis']) for (const read of ['utf-8', 'shift_jis']) {
    const run = roundTrip(text, saved, read), at = `${text} ${saved} ${read}`;
    for (const [bytes, encoding, pieces] of [[run.bytes, read, run.seen], [run.again, saved, run.back]]) {
      assert.equal(textOf(pieces), new TextDecoder(encoding, { ignoreBOM: true }).decode(Uint8Array.from(bytes)), at);
      assert.deepEqual(pieces.flatMap(piece => piece.bytes), [...bytes], at);
    }
    assert.equal(textOf(decode(encode(text, saved), saved)), text, at);
    assert.equal(run.same, saved === read, at);
  }
  assert.equal(textOf(roundTrip('こんにちは', 'utf-8', 'shift_jis').seen), '縺薙ｓ縺ｫ縺｡縺ｯ');
  assert.equal(roundTrip('こんにちは', 'utf-8', 'shift_jis').restored, true, 'the lesson: this one comes back');
  assert.equal(roundTrip('文字化け', 'utf-8', 'shift_jis').restored, false, 'the lesson: this one does not');
  assert.equal(roundTrip('こんにちは', 'shift_jis', 'utf-8').restored, false);
  assert.ok(textOf(roundTrip('AI入門', 'utf-8', 'shift_jis').seen).startsWith('AI'));
});

test('digitization: too few samples give the slower wave the lesson names', () => {
  assert.equal(folded(7, 8), -1);
  assert.equal(folded(2, 16), 2);
  for (let frequency = 1; frequency <= 12; frequency++) for (let rate = 4; rate <= 40; rate++) {
    const slow = folded(frequency, rate);
    assert.ok(Math.abs(slow) <= rate / 2);
    if (enough(frequency, rate)) assert.equal(slow, frequency);
    // Whatever the rate, both waves go through every dot.
    for (const dot of samples(frequency, rate, 3)) assert.ok(Math.abs(waveAt(slow, dot.t) - dot.height) < 1e-9, `${frequency} Hz at ${rate}`);
    // The dots lie flat exactly when the demo says so, and are then written down at one height, not two.
    assert.equal(unseen(frequency, rate), samples(frequency, rate, 3).every(dot => dot.height === 0), `${frequency} Hz at ${rate}`);
    if (unseen(frequency, rate)) assert.equal(new Set(samples(frequency, rate, 3).map(dot => dot.level)).size, 1);
    if (rate === 2 * frequency) assert.ok(samples(frequency, rate, 3).every(dot => Math.abs(dot.height) < 1e-9), 'at exactly twice, every dot is at 0');
  }
});

test('digitization: a height is off by half a step at most, and a bit halves the step', () => {
  for (let bits = 1; bits <= 6; bits++) {
    const levels = new Set();
    for (let height = -1; height <= 1; height += 1 / 512) {
      const { level, height: rounded } = quantize(height, bits);
      levels.add(level);
      assert.ok(Math.abs(rounded - height) <= stepSize(bits) / 2 + 1e-12);
    }
    assert.equal(levels.size, 2 ** bits);
    assert.equal(stepSize(bits), 2 * stepSize(bits + 1));
  }
});

test('digitization: at the same size, leaving out the faint waves keeps the picture best', () => {
  const picture = scene();
  assert.equal(picture.data.length, WIDTH * HEIGHT * 3);
  for (const make of Object.values(METHODS)) assert.equal(meanError(picture, make(picture, 1)), 0, 'nothing left out, nothing lost');
  for (const share of [2, 4, 8]) {
    const [pixels, colours, detail] = ['pixels', 'colours', 'detail'].map(method => METHODS[method](picture, share));
    assert.ok(Math.abs(pixels.width * pixels.height / (WIDTH * HEIGHT) - 1 / share) < 0.01);
    for (let k = 0; k < 3; k++) assert.ok(new Set(colours.data.filter((_, i) => i % 3 === k)).size <= 2 ** (8 / share));
    const [a, b, c] = [pixels, colours, detail].map(made => meanError(picture, made));
    assert.ok(c < a && a < b, `${share}: ${a} ${b} ${c}`);
  }
});

test('ui: the awkward screen lets a wrong booking pass, the plain one says what it does', () => {
  const awkward = keys => keys.reduce(pressAwkward, AWKWARD), plain = keys => keys.reduce(pressPlain, PLAIN);
  // Three for three o'clock: the screen says it is done, and the booking is for one o'clock.
  const guess = awkward(['+10', '+1', 3, 'run']);
  assert.deepEqual([guess.line, guess.note, guess.booked, guess.slips], ['処理済', 'wrong', { day: 12, time: 2 }, 1]);
  const right = awkward(['+10', '+1', 'run', 3, 'run', 4, 'run']);
  assert.deepEqual([right.note, right.presses, right.slips, isGoal(right.booked)], ['done', 7, 2, true]);
  assert.equal(awkward(['+10', 'end']).code, 1);
  assert.equal(awkward(['+10', '+10', '+10']).code, 1, 'past the 30th it is the 1st again');
  const good = plain([{ day: 12 }, { time: 3 }, 'change']);
  assert.deepEqual([good.note, good.presses, good.slips, isGoal(good.booked)], ['done', 3, 0, true]);
  assert.equal(plain([{ day: 12 }, 'change']).presses, 1, 'nothing happens until both are chosen');
  assert.deepEqual(plain([{ day: 11 }, { time: 3 }, 'change', 'undo']).booked, PLAIN.booked);
});

test('ui: contrast ratios', () => {
  assert.ok(Math.abs(contrast([0, 0, 0], [255, 255, 255]) - 21) < 1e-9);
  assert.equal(contrast([9, 80, 7], [9, 80, 7]), 1);
  assert.ok(Math.abs(luminance([128, 128, 128]) - 0.216) < 5e-4, 'the grey of the worked example');
  // The familiar border case: #767676 on white just passes 4.5, #777777 does not.
  assert.ok(contrast([0x76, 0x76, 0x76], [255, 255, 255]) >= 4.5 && contrast([0x77, 0x77, 0x77], [255, 255, 255]) < 4.5);
  for (const { text, back } of PAIRS) {
    assert.ok(contrast(text, back, GLARE) < contrast(text, back));
    assert.ok(Math.abs(contrast(inGrey(text), inGrey(back)) - contrast(text, back)) < 0.12, 'without colour the ratio stays');
    assert.ok([-100, 100].some(percent => contrast(shade(text, percent), back) >= 4.5), 'every pair can be mended');
  }
  const [red] = PAIRS.filter(pair => pair.name === '赤と緑');
  assert.ok(contrast(red.text, red.back) < 1.1, 'the lesson: hardly any difference in brightness');
});

test('graphics: the moves the lesson works by hand', () => {
  assert.deepEqual(apply(MOVES.right.matrix, [2, 1]), [5, 1]);
  assert.deepEqual(apply(MOVES.double.matrix, [2, 1]), [4, 2]);
  assert.deepEqual(apply(MOVES.turn.matrix, TIP), [-1, 2]);
  assert.deepEqual(journey(['right', 'turn'], [1, 0]).at(-1).map(x => x + 0), [0, 4]);
  assert.deepEqual(journey(['turn', 'right'], [1, 0]).at(-1), [3, 1]);
  assert.ok(!same(together(['right', 'turn']), together(['turn', 'right'])));
  assert.ok(same(together(['right', 'up']), together(['up', 'right'])));
  assert.ok(same(together(['turn', 'turn', 'turn', 'turn']), SAME));
  // One matrix for the whole list does what the steps do one at a time.
  const names = Object.keys(MOVES);
  for (const a of names) for (const b of names) for (const c of names) for (const point of SHAPE) {
    const [x, y] = journey([a, b, c], point).at(-1), [u, v] = apply(together([a, b, c]), point);
    assert.ok(Math.abs(x - u) < 1e-9 && Math.abs(y - v) < 1e-9);
  }
  assert.deepEqual(after(MOVES.up.matrix, MOVES.double.matrix), [2, 0, 0, 0, 2, 2]);
});

test('graphics: the depth buffer keeps the nearest face, whatever the order', () => {
  const [near, far] = [project([1, 1, 5]), project([1, 1, 10])];
  assert.ok(Math.abs((far[0] - 0.5) * 2 - (near[0] - 0.5)) < 1e-12, 'twice as far, half as large');
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const scene = stage(degrees), turned = { ...scene, triangles: [...scene.triangles].reverse() };
    assert.ok(scene.points.every(point => project(point).every(v => v > 0.02 && v < 0.98)), `${degrees}: inside the picture`);
    const [one, two] = [scene, turned].map(s => rasterize(s, 48, { depth: true, light: true }));
    assert.equal(one.filled, two.filled);
    assert.ok(one.nearest.every((z, i) => z === two.nearest[i] || Math.abs(z - two.nearest[i]) < 1e-9));
  }
  // Where the demo opens, the blue block is behind the box, and covers it when distance is not looked at.
  const scene = stage(305), blue = ({ pixels }) => pixels.filter((_, i) => i % 4 === 2 && pixels[i] > pixels[i - 2]).length;
  assert.ok(blue(rasterize(scene, 96, { depth: false, light: false })) > blue(rasterize(scene, 96, { depth: true, light: false })) + 100);
  assert.equal(scene.points.length, 16);
});
