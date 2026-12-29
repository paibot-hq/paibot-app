import assert from 'node:assert/strict';
import test from 'node:test';
import { SHOPS, capacity, memoryMap, rulesOf, screenOf } from './lesson-demos/systems/configurations-math.ts';
import { counter, meanService, meanWait, visits, waitTimes } from './lesson-demos/systems/evaluation-math.ts';
import { canRead, canWrite, copiesAt, limitOf, readings, shared } from './lesson-demos/systems/parallel-math.ts';
import { START, availability, breakdowns, counts, phases, working, works } from './lesson-demos/systems/reliability-math.ts';

test('configurations: where the discount lives says how many machines to fix, and who stops with whom', () => {
  assert.equal(rulesOf('terminal').length, 5);
  assert.equal(rulesOf('server').length, 1);
  const prices = (place, updated, stopped = []) => SHOPS.map(shop => screenOf(place, shop, updated, stopped));
  assert.deepEqual(prices('terminal', ['1', '3']), [900, 950, 900, 950, 950], 'half updated terminals disagree');
  assert.deepEqual(prices('server', []), [950, 950, 950, 950, 950]);
  assert.deepEqual(prices('server', ['AP']), [900, 900, 900, 900, 900]);
  assert.deepEqual(prices('terminal', [], ['2']), [950, null, 950, 950, 950]);
  assert.ok(prices('server', [], ['AP']).every(price => price === null));
  for (const place of ['terminal', 'server']) assert.ok(prices(place, [], ['DB']).every(price => price === null));
});

test('configurations: containers leave out the guest systems, so more applications fit', () => {
  assert.deepEqual([capacity('vm'), capacity('container')], [10, 15]);
  for (const way of ['vm', 'container']) for (let count = 0; count <= 16; count++) {
    const cells = memoryMap(way, count), of = use => cells.filter(x => x === use).length, held = Math.min(count, capacity(way));
    assert.equal(cells.length, 32);
    assert.deepEqual([of('base'), of('app'), of('guest')], [2, 2 * held, way === 'vm' ? held : 0]);
  }
});

test('reliability: twice as long between failures is worth as much as repairs in half the time', () => {
  assert.equal(availability(START), 0.8);
  const longer = { ...START, mtbf: 160 }, faster = { ...START, mttr: 10 };
  assert.equal(availability(longer), availability(faster));
  assert.equal(availability(longer).toFixed(3), '0.889');
  assert.ok(breakdowns(longer) < breakdowns(faster));
  for (const machine of [START, longer, faster, { mtbf: 20, mttr: 50 }]) {
    const run = phases(machine);
    assert.deepEqual([run[0].from, run.at(-1).to], [0, 500]);
    assert.ok(run.every((phase, k) => phase.to > phase.from && (k === 0 || (phase.from === run[k - 1].to && phase.up !== run[k - 1].up))));
  }
});

test('reliability: the hundred cells multiply what works in series and what fails in parallel', () => {
  assert.deepEqual(counts(9, 8), { both: 72, a: 18, b: 8, none: 2 });
  assert.deepEqual([working('series', 9, 8), working('parallel', 9, 8)], [72, 98]);
  for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) {
    assert.equal(working('series', a, b), a * b);
    assert.equal(working('parallel', a, b), 100 - (10 - a) * (10 - b));
  }
  assert.deepEqual(['both', 'a', 'b', 'none'].map(at => works('parallel', at)), [true, true, true, false]);
});

test('evaluation: the same ten customers wait only when their times vary', () => {
  for (const service of [2, 2.5, 3, 3.5, 4, 4.5, 5]) {
    const [even, come, both] = ['even', 'come', 'both'].map(pattern => visits(pattern, service));
    assert.equal(meanWait(even), 0);
    for (const run of [even, come, both]) {
      assert.equal(run.length, 10);
      assert.ok(Math.abs(meanService(run) - service) < 1e-9, 'the same work in every pattern');
      assert.ok(run.every((v, k) => v.start >= v.come && (k === 0 || v.start >= run[k - 1].end)) && run.at(-1).end <= 60 && run.at(-1).come === 45);
    }
    assert.ok(meanWait(come) >= 0 && meanWait(both) > meanWait(come));
  }
  assert.equal(meanWait(visits('come', 4)), 1.5);
});

test('evaluation: the wait is busy over idle, and the bakery of the hook waits four minutes', () => {
  assert.deepEqual([0.5, 0.75, 0.8, 0.9, 0.95].map(rho => Math.round(waitTimes(rho) * 1e6) / 1e6), [1, 3, 4, 9, 19]);
  const shop = counter(48, 60);
  assert.ok(Math.abs(shop.rho - 0.8) < 1e-9 && Math.abs(shop.wait - 4) < 1e-9 && Math.abs(shop.stay - 5) < 1e-9 && Math.abs(shop.waiting - 3.2) < 1e-9);
  assert.equal(counter(60, 60).wait, null);
  assert.equal(counter(66, 60).wait, null);
  assert.ok(Math.abs(counter(48, 30).wait * 60 - 20) < 1e-9, 'twice as fast: twenty seconds');
});

test('parallel: what cannot be shared sets the limit', () => {
  assert.equal(shared(90, 1).total, 100);
  assert.equal(shared(90, 10).total, 19);
  assert.equal(shared(90, 10).speedup.toFixed(1), '5.3');
  assert.equal(shared(90, 1000).total.toFixed(1), '10.1');
  assert.deepEqual([50, 80, 90, 95, 99].map(limitOf), [2, 5, 10, 20, 100]);
  for (const percent of [50, 80, 90, 95, 99]) for (let k = 0; k <= 10; k++) {
    const { speedup } = shared(percent, 2 ** k);
    assert.ok(speedup < limitOf(percent) && speedup <= 2 ** k + 1e-9);
  }
  // The table of the lesson's formal section.
  assert.deepEqual([[50, 10], [50, 100], [90, 10], [90, 100], [99, 10], [99, 100]].map(([p, n]) => Number(shared(p, n).speedup.toPrecision(3))), [1.82, 1.98, 5.26, 9.17, 9.17, 50.3]);
});

test('parallel: a read always meets the last write just when w + r > 3', () => {
  for (const w of [1, 2, 3]) for (const r of [1, 2, 3]) {
    const s = { w, r, cut: false }, found = readings('after', s);
    assert.equal(found.length, [3, 3, 1][r - 1]);
    assert.equal(found.every(x => x.seen === 13), w + r > 3, `w ${w}, r ${r}`);
    assert.ok(readings('later', s).every(x => x.seen === 13) && readings('before', s).every(x => x.seen === 12));
    const cut = { ...s, cut: true };
    assert.deepEqual([canWrite(cut), canRead(cut)], [w < 3, r < 3]);
    assert.equal(copiesAt('later', cut)[2], 12, 'nothing reaches C while its line is cut');
    if (w === 3) assert.deepEqual(copiesAt('after', cut), [12, 12, 12]);
  }
});
