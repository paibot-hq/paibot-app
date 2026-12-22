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

// English and Chinese: no Japanese left, the same stages in the same order.
import { STAGES, stages } from './lesson-demos/ethics/contracts-math.ts';
const NOT_EN = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/, NOT_ZH = /[\u3040-\u30ff]/;

test('staged-dev: the stages in English and Chinese', () => {
  assert.deepEqual(stages(), STAGES);
  for (const [lang, bad] of [['en', NOT_EN], ['zh', NOT_ZH]]) {
    const list = stages(lang);
    assert.deepEqual(list.map(s => s.delegation), STAGES.map(s => s.delegation));
    for (const s of list) for (const text of [s.name, s.purpose, s.contract]) assert.doesNotMatch(text, bad, `${lang}: ${text}`);
  }
  assert.equal(stages('en')[1].name, 'PoC');
});
