import assert from 'node:assert/strict';
import test from 'node:test';
import { A_CORES, CARDS, UNIT, barWidth, cardOrder, coreStep, time } from './lesson-demos/nn/hardware-math.ts';

test('parallel-workers: the times', () => {
  assert.equal(time('independent', 8, UNIT.a), 125);
  assert.equal(time('independent', 1024, UNIT.b), 4);
  assert.equal(time('chain', 8, UNIT.a), 1000);
  assert.equal(time('chain', 1024, UNIT.b), 4000);
  assert.equal(time('independent', 64, UNIT.a), 16);
  assert.equal(time('independent', 64, UNIT.b), 64);
  assert.equal(time('independent', 4096, UNIT.b), 4, 'more cores than jobs: no faster');
  assert.equal(barWidth(4, 4000, 300), 2, 'under a pixel: 2px');
  assert.equal(barWidth(4000, 4000, 300), 300);
  assert.equal(barWidth(0, 0, 300), 0);
});

test('cpu-gpu-sort: the cards', () => {
  assert.equal(CARDS.length, 8);
  assert.equal(CARDS.filter(c => c.answer === 'gpu').length, 3);
});

test('cpu-gpu-sort: the order shown is a fixed shuffle that does not give the answers away', () => {
  const first = cardOrder(0);
  assert.deepEqual(cardOrder(0), first, 'the same order every time (server and browser)');
  assert.deepEqual([...first].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.notDeepEqual(first, [0, 1, 2, 3, 4, 5, 6, 7]);
  const sides = first.map(i => CARDS[i].answer);
  assert.notDeepEqual(sides.slice(0, 3), ['gpu', 'gpu', 'gpu'], 'the GPU cards are not all at the top');
  let run = 1, longest = 1;
  for (let k = 1; k < sides.length; k++) { run = sides[k] === sides[k - 1] ? run + 1 : 1; longest = Math.max(longest, run); }
  assert.ok(longest <= 2, `no more than two of a side in a row (${sides.join(' ')})`);
  assert.notDeepEqual(cardOrder(1), first, 'やり直す shows another order');
});

test('parallel-workers: halving and doubling the cores', () => {
  assert.equal(A_CORES[coreStep(3, -1, A_CORES.length)], 4);
  assert.equal(A_CORES[coreStep(3, 1, A_CORES.length)], 16);
  assert.equal(coreStep(0, -1, A_CORES.length), 0);
  assert.equal(coreStep(A_CORES.length - 1, 1, A_CORES.length), A_CORES.length - 1);
});

test('cpu-gpu-sort: every card has its English and Chinese text and reason, with no Japanese', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const c of CARDS) {
    assert.ok(c.text.ja && c.why.ja);
    for (const k of ['text', 'why']) {
      assert.ok(c[k].en && !cjk.test(c[k].en), c[k].en);
      assert.ok(c[k].zh && !kana.test(c[k].zh), c[k].zh);
    }
  }
});
