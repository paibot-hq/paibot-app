import assert from 'node:assert/strict';
import test from 'node:test';
import { encryptWith, holders, signWith } from './lesson-demos/dataeng/security-math.ts';

test('key-picker: who can decrypt what A encrypted', () => {
  assert.deepEqual(holders('Bpub'), ['A', 'B', 'C']);
  assert.deepEqual(holders('Bpriv'), ['B']);
  const b = encryptWith('Bpub');
  assert.deepEqual([b.readers, b.tone], [['B'], 'ok'], 'only B: as intended');
  const a = encryptWith('Apub');
  assert.deepEqual([a.readers, a.tone], [['A'], 'ng'], 'only A: B cannot read it');
  const priv = encryptWith('Apriv');
  assert.deepEqual([priv.readers, priv.tone], [['A', 'B', 'C'], 'ng'], 'anyone, C too, with A\'s public key');
  assert.equal(encryptWith('Bpriv').usable, false, 'A does not hold B\'s private key');
});

test('key-picker-sign: A\'s private key, checked with A\'s public key', () => {
  assert.equal(signWith('Apriv', 'Apub', false).result, 'ok');
  for (const v of ['Apriv', 'Bpub', 'Bpriv']) assert.equal(signWith('Apriv', v, false).result, 'fail', v);
  assert.equal(signWith('Apub', 'Apub', false).result, 'not-signature');
  assert.equal(signWith('Bpub', 'Bpriv', false).result, 'not-signature');
  assert.equal(signWith('Bpriv', 'Bpub', false).result, 'unusable');
  assert.equal(signWith('Apriv', 'Apub', true).result, 'fail', 'one character changed after signing');
});
