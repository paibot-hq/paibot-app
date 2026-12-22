import assert from 'node:assert/strict';
import test from 'node:test';
import { FP_RANGE, MISS_RANGE, RESULTS, judge, tenths, verdictText } from './lesson-demos/practice/projects-math.ts';

const at = (miss, fp) => RESULTS.map(r => verdictText(judge(r, { miss, fp })));

test('poc-gate: with the first limits A goes on, B stops on the miss rate, C on false alarms', () => {
  assert.deepEqual(at(MISS_RANGE.start, FP_RANGE.start), ['開発に進む', '進まない（見逃し率が上限を超えた）', '進まない（過検出率が上限を超えた）']);
  assert.deepEqual(RESULTS.map(r => judge(r, null).kind), ['none', 'none', 'none']);
  assert.equal(verdictText(judge(RESULTS[0], null)), '基準がないので判断できません');
});

test('poc-gate: equal to a limit passes, compared in tenths', () => {
  assert.equal(tenths(0.1 + 0.7), 8);
  assert.equal(judge(RESULTS[0], { miss: 0.1 + 0.7, fp: 4 }).kind, 'go', '0.8 = 0.8 even as 0.1 + 0.7');
  assert.equal(judge(RESULTS[2], { miss: 0.5, fp: 9 }).kind, 'go');
  assert.equal(judge(RESULTS[1], { miss: 1.4, fp: 1.5 }).over.join(), 'miss,fp', 'the miss rate (見逃し率) and the false-alarm rate (過検出率)');
});

test('poc-gate: verdictText in English and Chinese (no Japanese)', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const both = judge(RESULTS[1], { miss: 1.4, fp: 1.5 });
  const en = [...RESULTS.map(r => verdictText(judge(r, { miss: MISS_RANGE.start, fp: FP_RANGE.start }), 'en')), verdictText(both, 'en'), verdictText(judge(RESULTS[0], null), 'en')];
  const zh = [...RESULTS.map(r => verdictText(judge(r, { miss: MISS_RANGE.start, fp: FP_RANGE.start }), 'zh')), verdictText(both, 'zh'), verdictText(judge(RESULTS[0], null), 'zh')];
  for (const x of en) assert.doesNotMatch(x, cjk, x);
  for (const x of zh) assert.doesNotMatch(x, kana, x);
  assert.deepEqual(en.slice(0, 3), ['Go ahead with development', "Don't go ahead (the miss rate went over the limit)", "Don't go ahead (the false-alarm rate went over the limit)"]);
  assert.equal(zh[3], '不进入开发（漏检率和误检率超过了上限）');
  assert.equal(verdictText(both), '進まない（見逃し率と過検出率が上限を超えた）', 'Japanese by default');
});
