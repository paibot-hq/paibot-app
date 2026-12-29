import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY, TABLES, choose, hops, matches, send, without } from './lesson-demos/networks/routing-lan-math.ts';

const path = (tables, ip) => hops(tables, ip).map(state => state.at).join(' ');
const end = (tables, ip) => hops(tables, ip).at(-1).result;

test('routing-lan: each machine hands the packet on by the longest match of its own table', () => {
  assert.equal(choose(TABLES.R1, '198.51.100.200').via, 'R3');
  assert.equal(TABLES.R1.filter(route => matches(route, '198.51.100.200')).length, 3);
  assert.equal(choose(TABLES.R1, '198.51.100.7').via, 'R2');
  assert.equal(path(TABLES, '198.51.100.200'), 'PC R1 R3 B');
  assert.equal(path(TABLES, '198.51.100.7'), 'PC R1 R2 A');
  assert.equal(path(TABLES, '203.0.113.9'), 'PC R1 R2 R4 C');
  assert.deepEqual([path(TABLES, '10.0.0.5'), end(TABLES, '10.0.0.5')], ['PC R1 R2', 'noroute']);
});

test('routing-lan: a missing row means a detour or a loop that the TTL ends', () => {
  assert.equal(path(without(TABLES, 'R1', '198.51.100.128/25'), '198.51.100.200'), 'PC R1 R2 R3 B');
  const loop = hops(without(TABLES, 'R4', '203.0.113.0/24'), '203.0.113.9');
  assert.equal(loop.map(state => state.at).join(' '), 'PC R1 R2 R4 R2 R4');
  assert.deepEqual([loop.at(-1).result, loop.at(-1).ttl], ['expired', 0]);
});

test('routing-lan: a switch floods what it does not know, learns from the sender, and a hub never learns', () => {
  let s = send(EMPTY, 'switch', 'A', 'C');
  assert.deepEqual([s.last.how, s.extra, s.table], ['flood', 2, ['A']]);
  s = send(s, 'switch', 'C', 'A');
  assert.deepEqual([s.last.how, s.last.got, s.extra, s.table], ['direct', ['A'], 2, ['A', 'C']]);
  s = send(s, 'switch', 'A', 'C');
  assert.deepEqual([s.last.how, s.extra], ['direct', 2]);
  assert.deepEqual(send(s, 'switch', 'A', 'all').last.got, ['B', 'C', 'D']);
  let hub = EMPTY;
  for (const [from, to] of [['A', 'C'], ['C', 'A'], ['A', 'C']]) hub = send(hub, 'hub', from, to);
  assert.deepEqual([hub.extra, hub.table], [6, []]);
});
