import assert from 'node:assert/strict';
import test from 'node:test';
import { START, allDone, decide, stageStates, stoppedAt } from './lesson-demos/ethics/contracts-math.ts';

test('staged-dev: going on and stopping', () => {
  assert.deepEqual(stageStates(START), ['active', 'waiting', 'waiting', 'waiting']);
  let d = decide(START, 0, 'go');
  assert.deepEqual(stageStates(d), ['done', 'active', 'waiting', 'waiting']);
  assert.deepEqual(decide(d, 2, 'go'), d, 'a stage not under way cannot be decided');
  const stopped = decide(d, 1, 'stop');
  assert.deepEqual(stageStates(stopped), ['done', 'stopped', 'skipped', 'skipped']);
  assert.equal(stoppedAt(stopped), 1);
  for (let i = 1; i < 4; i++) d = decide(d, i, 'go');
  assert.ok(allDone(d));
  assert.deepEqual(stageStates(d), ['done', 'done', 'done', 'done']);
});
