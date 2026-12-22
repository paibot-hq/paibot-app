import assert from 'node:assert/strict';
import test from 'node:test';
import { HOMES, MINE, NAT_START, SENDERS, STRANGE_PORT, answer, bitsOf, block, maskOf, send, stranger } from './lesson-demos/networks/addressing-math.ts';

test('addressing: a prefix cuts the last number into blocks, and the same network means the same leading bits', () => {
  assert.deepEqual(block(77, 26), { size: 64, first: 64, last: 127, usable: 62 });
  assert.deepEqual([24, 25, 26, 27, 28, 29, 30].map(p => block(0, p).usable), [254, 126, 62, 30, 14, 6, 2]);
  assert.deepEqual([24, 25, 26, 27, 28, 29, 30].map(maskOf), [0, 128, 192, 224, 240, 248, 252]);
  for (let p = 24; p <= 30; p++) for (let x = 0; x < 256; x++) {
    const { first, last } = block(x, p);
    assert.equal(first, x & maskOf(p), 'the network address is address AND mask');
    assert.ok(first <= x && x <= last);
    assert.equal(first === block(MINE, p).first, bitsOf(x).slice(0, p - 24).join() === bitsOf(MINE).slice(0, p - 24).join());
  }
  // The lesson's turn: A and .130 are together at /24, apart from /25 on; A is never a network or a broadcast address.
  assert.deepEqual([24, 25].map(p => block(130, p).first === block(MINE, p).first), [true, false]);
  for (let p = 24; p <= 30; p++) assert.ok(block(MINE, p).first < MINE && MINE < block(MINE, p).last);
});

test('addressing: the routers keep apart machines with the same address and the same port', () => {
  let state = NAT_START;
  for (const { id } of SENDERS) state = send(state, id);
  assert.deepEqual(state.tables, [[{ sender: 'pc', port: 40001 }, { sender: 'phone', port: 40002 }], [{ sender: 'next', port: 40001 }]]);
  assert.equal(SENDERS[0].address, SENDERS[2].address);
  assert.equal(new Set(state.tables.flatMap((table, h) => table.map(e => `${HOMES[h].address}:${e.port}`))).size, 3, 'outside, all three differ');
  for (const { id } of SENDERS) assert.equal(answer(send(state, id)).event.sender, id, 'an answer finds its sender');
  assert.equal(send(state, 'phone').tables, state.tables, 'a sender already in the table keeps its number');
  assert.ok(state.tables[0].every(entry => entry.port !== STRANGE_PORT));
  assert.equal(stranger(state).tables, state.tables);
});
