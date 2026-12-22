import assert from 'node:assert/strict';
import test from 'node:test';
import { duration, megabits, place, sendSeconds, trip } from './lesson-demos/networks/transmission-math.ts';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);

test('transmission: the numbers of the lesson come out of the figure\'s arithmetic', () => {
  assert.equal(megabits(50), 400);
  near(sendSeconds(1000, 1000, 100), 8); // a gigabyte over a gigabit line
  near(sendSeconds(100, 100, 50), 16);
  near(sendSeconds(240, 80, 75), 32);
  for (const [size, speed, percent] of [[10, 10, 10], [500, 1000, 100], [120, 100, 35]]) near(sendSeconds(size, speed, 100) / (percent / 100), sendSeconds(size, speed, percent));
});

test('transmission: a short message is all distance, a long one all sending', () => {
  near(trip(2000, 100e6, 9000).travel, 0.045);
  const gain = (bytes, km) => trip(bytes, 100e6, km).total / trip(bytes, 1e9, km).total;
  assert.ok(gain(2_000, 9_000) < 1.01);
  assert.ok(gain(200_000_000, 9_000) > 9.5 && gain(200_000_000, 9_000) < 10);
  assert.ok(gain(2_000_000, 9_000) > 3 && gain(2_000_000, 9_000) < 4);
});

test('transmission: the first bit leaves at once, the last one arrives at the end', () => {
  for (const bytes of [2_000, 2_000_000, 200_000_000]) for (const km of [50, 1_000, 9_000]) {
    const way = trip(bytes, 100e6, km);
    assert.deepEqual(place(way, 0), { head: 0, tail: 0 });
    near(place(way, way.travel).head, 1);
    near(place(way, way.send).tail, 0);
    near(place(way, way.total).tail, 1);
    for (let k = 0; k <= 20; k++) { const { head, tail } = place(way, way.total * k / 20); assert.ok(head >= tail); }
  }
  assert.deepEqual([duration(16), duration(0.045), duration(0.0001)], ['16 秒', '45 ミリ秒', '0.1 ミリ秒']);
});
