import assert from 'node:assert/strict';
import test from 'node:test';
import { CLOCK_START, LATCH_START, clocked, fullAdder, latch, nand, ripple, valueOf, xor } from './lesson-demos/architecture/circuits-math.ts';

const bits = text => [...text].map(Number);

test('circuits: the adder adds, and its two half adders never both carry', () => {
  for (let k = 0; k < 8; k++) {
    const [a, b, c] = [k >> 2, (k >> 1) & 1, k & 1], g = fullAdder(a, b, c);
    assert.equal(g.sum + 2 * g.carryOut, a + b + c);
    assert.ok(!(g.carry1 && g.carry2));
  }
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    const digits = ripple(bits(a.toString(2).padStart(4, '0')), bits(b.toString(2).padStart(4, '0')));
    assert.equal(valueOf([digits[3].carryOut, ...digits.map(d => d.sum).reverse()]), a + b);
  }
  // The demo starts with 0111 + 0001: the carry of the ones place runs up to the eights place.
  assert.deepEqual(ripple(bits('0111'), bits('0001')).map(d => d.carryOut), [1, 1, 1, 0]);
  assert.deepEqual(ripple(bits('1011'), bits('0110')).map(d => [d.sum, d.carryOut]), [[1, 0], [0, 1], [0, 1], [0, 1]], 'the worked example');
});

test('circuits: NOT, AND and OR out of NAND, as the lesson\'s table says', () => {
  for (const a of [0, 1]) {
    assert.equal(nand(a, a), 1 - a);
    for (const b of [0, 1]) {
      assert.equal(nand(nand(a, b), nand(a, b)), a & b);
      assert.equal(nand(nand(a, a), nand(b, b)), a | b);
      const p = nand(a, b);
      assert.equal(nand(nand(a, p), nand(b, p)), xor(a, b), 'the third problem');
    }
  }
});

test('circuits: the loop keeps the last press, and S and R together break it', () => {
  const press = (state, s, r) => latch(latch(state, s, r), 0, 0);
  let state = LATCH_START;
  for (const [s, r, q] of [[1, 0, 1], [0, 1, 0], [1, 0, 1], [1, 0, 1], [0, 1, 0], [0, 1, 0]]) {
    state = press(state, s, r);
    assert.deepEqual([state.q, state.notQ], [q, 1 - q]);
  }
  const both = latch(LATCH_START, 1, 1);
  assert.deepEqual([both.q, both.notQ], [0, 0]);
  assert.equal(latch(both, 1, 0).q, 1);
  assert.equal(latch(both, 0, 1).q, 0);
});

test('circuits: a flip-flop takes D as the clock rises, a latch for as long as it is 1', () => {
  const run = (clock, d) => {
    let state = CLOCK_START;
    return bits(clock).map((c, i) => (state = clocked(state, c, Number(d[i]))));
  };
  const text = (states, key) => states.map(s => s[key]).join('');
  assert.equal(text(run('011010', '110001'), 'edge'), '011100', 'the table of the lesson');
  assert.equal(run('011010', '110001')[2].level, 0);
  assert.equal(text(run('1101001', '0111000'), 'edge'), '0001110', 'the worked example');
  assert.equal(text(run('01100110', '11001011'), 'edge'), '01111000', 'the fourth problem');
  assert.equal(text(run('01100110', '11001011'), 'level'), '01000011', 'and what a latch would do');
});
