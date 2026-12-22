import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED, KEY, LAST, PIECES, PROGRAM, START, press, step, waitRun } from './lesson-demos/architecture/io-math.ts';

// Runs the program to its end, pressing the key before the steps listed.
function runTo(keep, pressAt) {
  let s = START;
  for (let i = 0; s.at !== null; i++) {
    assert.ok(i < 60, 'the program ends');
    if (pressAt.includes(i)) s = press(s);
    s = step(s, keep);
  }
  return s;
}

test('io: with the register put aside the sum is right whenever the key is pressed; without, it is wrong once the sum has begun', () => {
  assert.equal(PROGRAM.split('\n').length, 8);
  assert.equal(runTo(true, []).shown, EXPECTED);
  for (let at = 0; at < LAST; at++) {
    const kept = runTo(true, [at]), lost = runTo(false, [at]);
    assert.deepEqual([kept.shown, kept.keys, lost.keys], [EXPECTED, 1, 1]);
    assert.equal(lost.shown === EXPECTED, at === 0, `pressed before step ${at}`);
  }
  assert.equal(runTo(false, [4]).shown, KEY);
  assert.equal(runTo(true, [1, 3, 9]).shown, EXPECTED, 'a key pressed while another is being handled waits');
  assert.equal(runTo(true, [1, 3]).keys, 2);
});

test('io: asking leaves the CPU nothing, interrupts call once a piece, DMA once in all', () => {
  for (let slow = 1; slow <= 8; slow++) {
    const [ask, interrupt, dma] = ['ask', 'interrupt', 'dma'].map(method => waitRun(method, slow));
    assert.equal(ask.own, 0);
    assert.deepEqual([interrupt.interrupts, dma.interrupts], [PIECES, 1]);
    assert.ok(dma.own > interrupt.own && dma.own / dma.end > interrupt.own / interrupt.end);
    for (const run of [ask, interrupt, dma]) {
      assert.equal(run.cpu.at(-1).to, run.end);
      assert.equal(run.cpu.filter(bar => bar.kind === 'own').reduce((sum, bar) => sum + bar.to - bar.from, 0), run.own);
      run.cpu.reduce((at, bar) => { assert.equal(bar.from, at); return bar.to; }, 0);
    }
  }
  const quick = waitRun('interrupt', 1);
  assert.ok(quick.own < quick.end - quick.own, 'with a quick device the care outweighs what is gained');
  assert.ok(waitRun('ask', 1).end < quick.end);
});
