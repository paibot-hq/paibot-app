import assert from 'node:assert/strict';
import test from 'node:test';
import { FALLBACK, ITEMS, PRESETS, ROOM_INPUTS, ROOM_RULES, glossOf, planned, reply, runRobot, shapes } from './lesson-demos/history/debates-math.ts';

test('chinese-room: each sentence and its reply', () => {
  assert.deepEqual(ROOM_INPUTS.map(x => reply(x.text).out), ['我很好，谢谢。', '我很喜欢。', '今天天气很好。', '请再说一遍。']);
  assert.equal(reply('你叫什么名字？').rule, -1, 'a sentence not in the book falls to the last line');
  assert.deepEqual(shapes('你好吗？'), ['你', '好', '吗', '？']);
});

test('frame-robot: the three robots and a good choice', () => {
  assert.deepEqual(runRobot(PRESETS.r1, 'r1'), { order: [], left: [], outcome: 'bomb', stopAt: 0 });
  assert.equal(planned(PRESETS.r2, 'r2'), 64);
  const r2 = runRobot(PRESETS.r2, 'r2');
  assert.equal(r2.outcome, 'timeout');
  assert.equal(r2.stopAt, 4, 'past 30 s at the fourth check (32 s)');
  assert.equal(planned(PRESETS.r3, 'r3'), 32);
  const r3 = runRobot(PRESETS.r3, 'r3');
  assert.equal(r3.outcome, 'timeout');
  assert.equal(r3.stopAt, 8);
  assert.deepEqual(r3.left.slice(-2), [2, 0]);
  const onlyBomb = ITEMS.map((_, i) => i === 0);
  assert.equal(runRobot(onlyBomb, 'custom').outcome, 'success');
  const three = ITEMS.map((_, i) => i < 3);
  assert.equal(runRobot(three, 'custom').outcome, 'success', '24 s is within 30');
  const four = ITEMS.map((_, i) => i < 4);
  assert.equal(runRobot(four, 'custom').outcome, 'timeout');
  const wrong = ITEMS.map((_, i) => i === 1 || i === 2);
  assert.equal(runRobot(wrong, 'custom').outcome, 'bomb');
});

const JA = /[\u3040-\u30ff]/, CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

test('chinese-room and frame-robot: en and zh text', () => {
  const glosses = [...ROOM_INPUTS.map(x => x.gloss), ...ROOM_RULES.map(r => r.outGloss), FALLBACK.outGloss];
  for (const g of glosses) {
    assert.match(glossOf(g), JA, 'ja by default');
    assert.doesNotMatch(glossOf(g, 'en'), CJK);
    assert.equal(glossOf(g, 'zh'), null, 'a Chinese reader reads the sentence itself');
  }
  assert.equal(glossOf(reply('你叫什么名字？').outGloss, 'en'), 'Please say that again.');
  for (const x of ROOM_INPUTS) assert.doesNotMatch(x.label.zh, JA);
  assert.equal(ITEMS.length, 8);
  for (const item of ITEMS) { assert.doesNotMatch(item.en, CJK); assert.doesNotMatch(item.zh, JA); assert.match(item.ja, JA); }
});
