import assert from 'node:assert/strict';
import test from 'node:test';
import { DNS_START, MOVED, RECORD_MINUTES, SHOP_START, ask, forget, lookUp, move, wait } from './lesson-demos/networks/applications-math.ts';

test('applications: the resolver asks only below what it remembers', () => {
  let s = lookUp(DNS_START, 'www.example.com');
  assert.deepEqual(s.last.asked.map(a => a.step), [1, 2, 3]);
  s = lookUp(s, 'www.example.com');
  assert.deepEqual([s.last.asked.length, s.last.answer], [0, '192.0.2.10']);
  s = lookUp(s, 'api.example.com');
  assert.deepEqual(s.last.asked.map(a => a.step), [3]);
  s = lookUp(s, 'www.example.org');
  assert.deepEqual(s.last.asked.map(a => a.step), [1, 2, 3]);
  assert.equal(s.total, 7, 'the count of the worked example');
});

test('applications: a moved server is found again only when the record has run out', () => {
  let s = move(lookUp(DNS_START, 'www.example.com'));
  for (let t = 0; t < RECORD_MINUTES; t++) {
    s = lookUp(s, 'www.example.com');
    assert.deepEqual([s.last.answer, s.last.stale, s.last.left], ['192.0.2.10', true, RECORD_MINUTES - t]);
    s = wait(s, 1);
  }
  s = lookUp(s, 'www.example.com');
  assert.deepEqual([s.last.answer, s.last.stale, s.last.asked.length], [MOVED, false, 1]);
});

test('applications: the cart fills only for a browser that sends its number back', () => {
  let s = SHOP_START;
  for (let i = 1; i <= 3; i++) { s = ask(s, 'add', true); assert.equal(s.last.count, i); }
  assert.deepEqual([s.carts, s.last.request[2], s.last.response.some(line => line.startsWith('Set-Cookie'))], [[3], 'Cookie: id=1', false]);
  s = ask(forget(s), 'see', true);
  assert.deepEqual([s.last.count, s.carts, s.cookie], [0, [3, 0], 2]);
  assert.equal(ask(s, 'typo', true).last.response[0], 'HTTP/1.1 404 Not Found');
  let off = SHOP_START;
  for (let i = 0; i < 3; i++) { off = ask(off, 'add', false); assert.equal(off.last.count, 1); }
  assert.deepEqual([off.carts, off.cookie], [[1, 1, 1], null]);
});
