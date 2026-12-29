import assert from 'node:assert/strict';
import test from 'node:test';
import { CELLS, MODES, PC, PRESETS, assembly, resolve, run } from './lesson-demos/architecture/instructions-math.ts';

const [adding, looping, unstopped] = PRESETS.map(preset => run(preset.memory));

test('instructions: the machine adds, loops and stops, as the lesson says', () => {
  assert.deepEqual([108, 209, 310, 407, 501, 0].map(assembly), ['LOAD 8', 'ADD 9', 'STORE 10', 'SUB 7', 'JNZ 1', 'HALT']);
  assert.equal(adding.at(-1).memory[9], 180);
  assert.equal(looping.at(-1).memory[9], 15, '5 × 3 by adding');
  assert.equal(looping.filter(s => s.jumped).length, 2);
  for (const states of [adding, looping, unstopped]) {
    assert.ok(states.at(-1).halted);
    assert.ok(states.slice(0, -1).every(s => !s.halted));
    // The PC is already at the next address once an instruction is fetched.
    assert.ok(states.filter(s => s.phase === 'fetch').every(s => s.pc === s.at + 1));
  }
  assert.equal(run([107, 408, 309, 0, 0, 0, 500, 120, 0]).at(-1).memory[8], 380, 'the worked example');
});

test('instructions: without HALT the price is run as LOAD 8 and the answer in A is lost', () => {
  const stray = unstopped.find(s => s.phase === 'fetch' && s.at === 4), at = unstopped.indexOf(stray);
  assert.equal(at, 10, 'the demo turns its status red from this state on');
  assert.equal(assembly(stray.ir), 'LOAD 8');
  assert.deepEqual([unstopped[at].a, unstopped[at + 2].a], [180, 0]);
  assert.equal(unstopped.at(-1).memory[5], 180, 'what was stored stays');
});

test('instructions: five ways of reading the same operand', () => {
  assert.deepEqual(MODES.map(({ value }) => resolve(value, 5, 2).value), [5, 9, 2, 11, 8]);
  assert.deepEqual(resolve('indirect', 5, 0).looked, [5, 9]);
  for (const { value: mode } of MODES) for (let operand = 1; operand <= 6; operand++) for (let x = 0; x <= 6; x++) {
    const { address, value } = resolve(mode, operand, x);
    assert.ok(Number.isInteger(value) && (address === null || (address >= 1 && address <= CELLS.length)), `${mode} ${operand} ${x}`);
  }
  assert.equal(PC, 3);
});
