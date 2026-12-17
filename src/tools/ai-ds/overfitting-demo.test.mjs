import assert from 'node:assert/strict';
import test from 'node:test';
import { argmins, digitsFor, nFromPos, posFromN, rows } from './lesson-demos/eval/overfitting-math.ts';

const pick = (n, key) => argmins(rows(n).map(r => r[key])).map(i => 'ABC'[i]).join('');

test('aic-bic: the presets', () => {
  assert.deepEqual(rows(20).map(r => r.aic.toFixed(1)), ['52.0', '53.6', '60.4']);
  assert.deepEqual(rows(20).map(r => r.bic.toFixed(1)), ['54.0', '57.6', '68.4']);
  assert.deepEqual(rows(50).map(r => r.aic.toFixed(1)), ['124.0', '122.0', '127.0']);
  assert.deepEqual(rows(50).map(r => r.bic.toFixed(1)), ['127.8', '129.6', '142.3']);
  assert.deepEqual(rows(200).map(r => r.aic.toFixed(1)), ['484.0', '464.0', '460.0']);
  assert.deepEqual(rows(200).map(r => r.bic.toFixed(1)), ['490.6', '477.2', '486.4']);
  assert.deepEqual([pick(20, 'aic'), pick(20, 'bic'), pick(50, 'aic'), pick(50, 'bic'), pick(200, 'aic'), pick(200, 'bic'), pick(1000, 'aic'), pick(1000, 'bic')],
    ['A', 'A', 'B', 'A', 'C', 'B', 'C', 'C']);
});

test('aic-bic: where the choices switch, and BIC is never more complex than AIC', () => {
  assert.deepEqual([pick(33, 'aic'), pick(34, 'aic'), pick(133, 'aic'), pick(134, 'aic')], ['A', 'B', 'B', 'C']);
  assert.deepEqual([pick(71, 'bic'), pick(72, 'bic'), pick(399, 'bic'), pick(400, 'bic')], ['A', 'B', 'B', 'C']);
  for (let n = 8; n <= 2000; n++) assert.ok(pick(n, 'bic') <= pick(n, 'aic'), `n = ${n}`);
});

test('aic-bic: ties, digits and the log slider', () => {
  assert.deepEqual(argmins([3, 1, 1]), [1, 2]);
  assert.equal(digitsFor([83.2, 83.24, 89.84]), 2, 'n = 33: 83.20 against 83.24');
  assert.equal(digitsFor([124, 122, 127]), 1);
  assert.equal(digitsFor([1.0001, 1.0004]), 3, 'at most 3');
  assert.equal(nFromPos(0), 8); assert.equal(nFromPos(1000), 2000);
  for (const n of [8, 20, 50, 200, 1000, 2000]) assert.ok(Math.abs(nFromPos(posFromN(n)) - n) <= n * 0.006);
});
