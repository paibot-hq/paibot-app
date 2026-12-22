import assert from 'node:assert/strict';
import test from 'node:test';
import { PIECES, congestionRun, deliverRun } from './lesson-demos/networks/transport-math.ts';

const all = Array.from({ length: PIECES }, (_, k) => k + 1);

test('transport: TCP gives the application every piece in order, UDP what arrives', () => {
  for (const lost of [0, ...all]) {
    const tcp = deliverRun('tcp', lost), udp = deliverRun('udp', lost);
    assert.deepEqual(tcp.at(-1).app, all);
    assert.deepEqual(udp.at(-1).app, all.filter(n => n !== lost));
    for (const s of tcp) assert.deepEqual(s.app, all.slice(0, s.app.length), 'never out of order');
    assert.ok(udp.every(s => s.ack === null));
    const again = tcp.filter(s => s.event === 'fast' || s.event === 'timeout').map(s => s.event);
    assert.deepEqual(again, lost === 0 ? [] : [PIECES - lost >= 3 ? 'fast' : 'timeout'], 'three repeats are needed to resend early');
  }
  const two = deliverRun('tcp', 2);
  assert.deepEqual(two.filter(s => s.event === 'arrive').map(s => s.ack), [2, 2, 2, 2, 2]);
  assert.equal(two.at(-2).same, 4);
});

test('transport: the window doubles, then climbs by one, and halves or starts over when something is lost', () => {
  const windows = (...args) => congestionRun(...args).map(round => round.window);
  assert.deepEqual(windows(12, 'acks', 12), [1, 2, 4, 8, 9, 10, 11, 12, 13, 6, 7, 8]);
  assert.deepEqual(windows(12, 'timeout', 14), [1, 2, 4, 8, 9, 10, 11, 12, 13, 1, 2, 4, 6, 7]);
  assert.deepEqual(windows(5, 'acks', 6), [1, 2, 4, 8, 4, 5]);
  for (let capacity = 5; capacity <= 20; capacity++) for (const notice of ['acks', 'timeout']) {
    const run = congestionRun(capacity, notice, 25);
    run.forEach((round, k) => { assert.equal(round.lost, round.window > capacity); if (k && !run[k - 1].lost) assert.ok(round.window <= 2 * run[k - 1].window); });
    assert.ok(run.some(round => round.lost), 'something is lost within the figure');
  }
});
