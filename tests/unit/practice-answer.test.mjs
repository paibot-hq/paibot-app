import assert from 'node:assert/strict';
import test from 'node:test';
import { judgeAnswer, parseAnswerNumber } from '../../src/lib/practice-answer.ts';

test('a typed number is read in any of the usual ways', () => {
  assert.deepEqual(parseAnswerNumber('０．５'), { value: 0.5, percent: false });
  assert.deepEqual(parseAnswerNumber('−2'), { value: -2, percent: false });
  assert.deepEqual(parseAnswerNumber('1/4'), { value: 0.25, percent: false });
  assert.deepEqual(parseAnswerNumber('80 %'), { value: 80, percent: true });
  assert.deepEqual(parseAnswerNumber('1,000'), { value: 1000, percent: false });
  assert.equal(parseAnswerNumber('1/0'), null);
  assert.equal(parseAnswerNumber('abc'), null);
});

test('a quick answer is judged within 0.1%, a percentage counting as its value', () => {
  assert.equal(judgeAnswer('0.5', '0.5'), 'right');
  assert.equal(judgeAnswer('1/2', '0.5'), 'right');
  assert.equal(judgeAnswer('50%', '0.5'), 'right');
  assert.equal(judgeAnswer('0.3333', '1/3'), 'right');
  assert.equal(judgeAnswer('0.33', '1/3'), 'wrong');
  assert.equal(judgeAnswer('95', '95%'), 'right');
  assert.equal(judgeAnswer('ー1', '-1'), 'right');
  assert.equal(judgeAnswer('わからない', '2'), 'not-a-number');
});
