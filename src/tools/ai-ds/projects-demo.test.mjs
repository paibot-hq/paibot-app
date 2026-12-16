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
  assert.equal(judge(RESULTS[1], { miss: 1.4, fp: 1.5 }).over.join(), '見逃し率,過検出率');
});
