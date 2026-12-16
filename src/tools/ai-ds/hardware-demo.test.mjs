import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, UNIT, barWidth, nextPlace, time } from './lesson-demos/nn/hardware-math.ts';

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
  assert.deepEqual(['none', 'cpu', 'gpu'].map(nextPlace), ['cpu', 'gpu', 'none']);
});
