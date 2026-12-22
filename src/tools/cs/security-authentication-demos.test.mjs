import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { AUTHORITY, EDITED, FAKE, ORDER, PEOPLE, SENDER, WORDS, bigSeconds, calculations, cracked, howLong, receive, recover, signWith, smallHash, stored } from './lesson-demos/security/authentication-math.ts';

const lesson = JSON.stringify(JSON.parse(readFileSync(new URL('./lessons/security/authentication.json', import.meta.url), 'utf8')));

test('authentication: what a stolen list gives away, by how it was kept', () => {
  assert.equal(PEOPLE[0].password, PEOPLE[2].password);
  assert.equal(stored('hash', 0), stored('hash', 2));
  for (const store of ['salt', 'slow']) assert.equal(new Set(PEOPLE.map((_, who) => stored(store, who))).size, PEOPLE.length);
  assert.deepEqual(cracked('plain', 0), PEOPLE.map(() => true));
  for (const store of ['hash', 'salt', 'slow']) {
    assert.deepEqual(cracked(store, 0), PEOPLE.map(() => false));
    assert.deepEqual(cracked(store, WORDS.length), PEOPLE.map(person => WORDS.includes(person.password)));
    assert.equal(cracked(store, WORDS.length).at(-1), false, 'the long sentence is not in the dictionary');
  }
  assert.equal(calculations('hash', 6), 6);
  assert.equal(calculations('salt', 6), 30);
  assert.equal(howLong(bigSeconds('hash')), '0.01秒');
  assert.equal(howLong(bigSeconds('slow')), '約1.6年');
  for (const said of ['0.01秒', '約1.6年']) assert.ok(lesson.includes(said), said);
});

test('authentication: signatures catch an edit and a forger; only the certificate catches a swapped key', () => {
  for (const keys of [SENDER, FAKE, AUTHORITY]) for (let hash = 0; hash < 50; hash++) assert.equal(recover(keys, signWith(keys, hash)), hash);
  assert.notEqual(smallHash(ORDER), smallHash(EDITED));
  assert.deepEqual(['none', 'edit', 'forge', 'swap'].map(trouble => receive(trouble).match), [true, false, false, true]);
  assert.deepEqual(['none', 'edit', 'forge', 'swap'].map(trouble => receive(trouble).certificate), [true, true, true, false]);
  assert.notEqual(receive('edit').signature, smallHash(ORDER));
});
