import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EDITS, LOCK, ORIGINAL, SECRETS, bitsOf, changedBits, hex, openWith, powMod, rsaKeys, sha256, smallestFactor, sumHash } from './lesson-demos/security/cryptography-math.ts';

const lesson = JSON.stringify(JSON.parse(readFileSync(new URL('./lessons/security/cryptography.json', import.meta.url), 'utf8')));

test('cryptography: the private key opens the lock, the public key does not', () => {
  assert.deepEqual(LOCK, { p: 3, q: 11, n: 33, e: 3, d: 7 });
  for (let m = 0; m < LOCK.n; m++) assert.equal(openWith('private', powMod(m, LOCK.e, LOCK.n), LOCK), m);
  for (const m of SECRETS) {
    const c = powMod(m, LOCK.e, LOCK.n);
    assert.notEqual(c, m);
    assert.notEqual(openWith('public', c, LOCK), m);
    assert.equal(openWith('factor', c, LOCK), m);
  }
  assert.equal(powMod(4, 3, 33), 31);
  assert.equal(smallestFactor(LOCK.n), LOCK.p);
  assert.equal(rsaKeys(5, 11, 3).d, 27);
});

test('cryptography: the key exchange worked out in the lesson', () => {
  const [a, b] = [powMod(5, 3, 23), powMod(5, 7, 23)];
  assert.deepEqual([a, b, powMod(b, 3, 23), powMod(a, 7, 23)], [10, 17, 14, 14]);
});

test('cryptography: the fingerprints are real SHA-256, and the sum misses a swap', () => {
  for (const text of ['', 'abc', ORIGINAL, ...EDITS.map(edit => edit.text), 'あ'.repeat(60), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64)])
    assert.equal(hex(sha256(text)), createHash('sha256').update(text).digest('hex'));
  assert.equal(bitsOf(sha256(ORIGINAL)).length, 256);
  const [thirteen, twentyOne] = EDITS.map(edit => edit.text);
  assert.deepEqual(sumHash(twentyOne), sumHash(ORIGINAL));
  assert.notDeepEqual(sumHash(thirteen), sumHash(ORIGINAL));
  assert.equal(changedBits(sha256(ORIGINAL), sha256(thirteen)), 144);
  assert.equal(changedBits(sha256(ORIGINAL), sha256(twentyOne)), 128);
  for (const said of ['144ビット', '128ビット']) assert.ok(lesson.includes(said), said);
});
