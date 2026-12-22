import assert from 'node:assert/strict';
import test from 'node:test';
import { bytesOf, journey, linkOf, packed, wrapRun } from './lesson-demos/networks/layers-math.ts';

test('layers: each layer wraps what the one above gave it, and 12 bytes leave as 70', () => {
  assert.deepEqual(packed(12).map(bytesOf), [12, 32, 52, 70]);
  for (const data of [12, 120, 1460]) {
    const layers = packed(data);
    assert.equal(bytesOf(layers[3]) - data, 58);
    assert.deepEqual([layers[1].slice(1), layers[2].slice(1), layers[3].slice(1, -1)], layers.slice(0, 3), 'what is inside an envelope is untouched');
    assert.ok(bytesOf(layers[2]) >= 46 && bytesOf(layers[2]) <= 1500, 'fits an Ethernet frame without padding');
  }
  assert.equal(new TextEncoder().encode('おはよう').length, 12);
});

test('layers: down four layers and up four; a damaged frame gets no further than the lowest one', () => {
  assert.deepEqual(wrapRun(false).map(s => `${s.side[0]}${s.layer}`), ['s0', 's1', 's2', 's3', 'r3', 'r2', 'r1', 'r0']);
  assert.deepEqual(wrapRun(true).at(-1), { side: 'receive', layer: 3, lost: true });
});

test('layers: the outer address changes at each router, not at a switch or an access point', () => {
  for (const wireless of [false, true]) {
    const stops = journey(wireless);
    assert.deepEqual(stops.map(stop => stop.opens), [4, 1, 2, 2, 4]);
    stops.slice(1, -1).forEach((stop, at) => assert.equal(stop.next !== stops[at].next, stop.opens >= 2));
    assert.deepEqual(stops.slice(0, -1).map((_, at) => linkOf(at, wireless)), [wireless ? '無線LAN' : '有線LAN', '有線LAN', '有線LAN', '有線LAN']);
  }
});
