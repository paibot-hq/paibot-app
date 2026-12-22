import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { FILTER, MAILS, countWords, crossEntropy, gradient, odds, probability, sigmoid, sort, straightLine, surprise, train } from './labs/spam-math.ts';

test('the twelve mails and the numbers the lessons quote', () => {
  assert.equal(MAILS.length, 12);
  const line = straightLine();
  assert.ok(close(line.a * 9 + line.b, 1.5), 'the straight line says 150% at 9 words');
  assert.ok(close(odds(1), 2.72, 0.005));
  for (const z of [-3, 0.5, 2]) assert.ok(close(sigmoid(z), odds(z) / (odds(z) + 1)));
  for (const [p, loss] of [[0.5, 0.69], [0.1, 2.30], [0.2, 1.61], [0.01, 4.61], [0.8, 0.223]]) assert.ok(close(surprise(p, 1), loss, 0.005), `−log ${p}`);
  assert.ok(surprise(0.01, 1) / surprise(0.5, 1) > 6);
});

test('training from nothing finds the filter z = x − 3, nearly', () => {
  const zero = { w: 0, b: 0 }, h = 1e-6, at = { w: 0.7, b: -1 }, g = gradient(at);
  assert.ok(close(crossEntropy(zero), 0.693, 0.0005));
  assert.ok(close((crossEntropy({ ...at, w: at.w + h }) - crossEntropy({ ...at, w: at.w - h })) / (2 * h), g.w, 1e-6));
  assert.ok(close((crossEntropy({ ...at, b: at.b + h }) - crossEntropy({ ...at, b: at.b - h })) / (2 * h), g.b, 1e-6));
  const learned = train(zero, 300);
  assert.ok(close(learned.w, 1, 0.05) && close(learned.b, -3, 0.1), `${learned.w}, ${learned.b}`);
  assert.ok(close(crossEntropy(learned), 0.424, 0.001) && close(crossEntropy(train(zero, 5000)), 0.424, 0.001));
});

test('no threshold makes both kinds of mistake 0', () => {
  for (let t = 0; t <= 1; t += 0.01) { const s = sort(t); assert.ok(s.wrongly + s.missed > 0); }
  assert.deepEqual([sort(0.5).wrongly, sort(0.5).missed], [2, 1]);
});

test('counting words in a text', () => {
  assert.equal(countWords('無料！今すぐ無料'), 3);
  assert.equal(countWords('本日限定！送料無料。今すぐクリックして'), 4);
  assert.equal(countWords(''), 0);
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('spam'), {
    '1-1': `${100 * probability(FILTER, 3)}%`, '1-3': 50 * 0.8,
    '2-1': 1 - 3, '2-2': 9 / 10, '2-3': sigmoid(0),
    '3-1': 1 - 0.9, '3-2': -Math.log(0.1 * 0.2),
    '4-1': (0.7 - 1) * 2, '4-3': 8 / 2, '5-1': sort(0.5).wrongly, '5-3': -1.5 - 1,
  }, 0.005);
});
