import assert from 'node:assert/strict';
import test from 'node:test';
import { exposureFor, minuteOfDay, monthOf, skyAt, sunAlt, sunTimes } from './sky.ts';
import { airFor, CLOUDS, seasonAt, soundsFor, WEATHERS, windowsLit } from './weather.ts';

const at = text => Date.parse(`${text}+09:00`);
const near = (value, want, within, message) => assert.ok(Math.abs(value - want) <= within, `${message}: ${value}, expected ${want}`);

test('the sun stands where an almanac puts it over Lake Kawaguchi', () => {
  // At noon by the sun it is due south, 90 - latitude + declination high.
  const winter = skyAt(at('2026-12-22T11:43')).sun, summer = skyAt(at('2026-06-21T11:47')).sun;
  near(winter.az, 180, 1.5, 'winter noon, azimuth'); near(winter.alt, 90 - 35.517 - 23.44, 0.2, 'winter noon, height');
  near(summer.az, 180, 3, 'summer noon, azimuth'); near(summer.alt, 90 - 35.517 + 23.44, 0.2, 'summer noon, height');
  // Ahead (z) is a little west of south, right (x) is west: the evening sun is on the right, the morning sun on the left.
  assert.ok(skyAt(at('2026-12-22T16:00')).sun.dir[0] > 0.5);
  assert.ok(skyAt(at('2026-12-22T08:00')).sun.dir[0] < -0.5);
});

test('sunrise and sunset, to a few minutes', () => {
  const winter = sunTimes(at('2026-12-22T12:00')), summer = sunTimes(at('2026-06-21T12:00'));
  near(winter.rise, 6 * 60 + 50, 4, 'winter sunrise'); near(winter.set, 16 * 60 + 35, 4, 'winter sunset');
  near(summer.rise, 4 * 60 + 28, 5, 'summer sunrise'); near(summer.set, 19 * 60 + 5, 5, 'summer sunset');
  assert.ok(sunAlt(at('2026-12-22T00:00')) < -60);
});

test('the moon: full on 24 December 2026, opposite the sun, and new two weeks before', () => {
  assert.ok(skyAt(at('2026-12-24T10:28')).moon.lit > 0.995);
  assert.ok(skyAt(at('2026-12-09T09:50')).moon.lit < 0.01);
  const evening = skyAt(at('2026-12-24T17:00'));
  assert.ok(evening.sun.alt < 0 && evening.moon.alt > 0, 'a full moon rises as the sun sets');
  near(evening.moon.radius, 0.0047, 0.0004, 'its size');
});

test('the picture opens up step by step as the light goes', () => {
  let last = 0;
  for (let minute = 12 * 60; minute < 19 * 60; minute += 10) {
    const now = exposureFor(skyAt(at('2026-12-10T00:00') + minute * 60000));
    assert.ok(now >= last * 0.98, `${minute}`);
    last = now;
  }
  assert.ok(exposureFor(skyAt(at('2026-12-22T12:00')), 0.3) > exposureFor(skyAt(at('2026-12-22T12:00'))), 'more under cloud');
});

test('clock and calendar are Japan\'s wherever the page is read', () => {
  assert.equal(minuteOfDay(at('2026-12-22T00:05')), 5);
  assert.equal(monthOf(at('2027-01-01T00:30')), 1);
});

test('seasons run on over the year\'s end, and snow is low in winter and gone in summer', () => {
  near(seasonAt(12.99).snowLine, seasonAt(1).snowLine, 0.05, 'December to January');
  assert.ok(seasonAt(2).snowLine < 1.5 && seasonAt(8).snowLine > 3);
  for (let m = 1; m < 13; m += 0.25) for (const value of Object.values(seasonAt(m))) assert.ok(Number.isFinite(value) && value >= 0, `${m}`);
});

test('weather, windows and sounds stay in range', () => {
  for (const weather of WEATHERS) {
    const air = airFor(weather, CLOUDS[weather]);
    assert.ok([...air.cloud, ...air.fog, air.haze, air.light].every(Number.isFinite) && air.light > 0.1 && air.light <= 1, weather);
    for (const wind of [0, 0.5, 1]) for (const month of [1, 9]) for (const value of Object.values(soundsFor(weather, wind, month, -10))) assert.ok(value >= 0 && value <= 1, weather);
  }
  for (let m = 0; m <= 1440; m += 15) assert.ok(windowsLit(m) > 0 && windowsLit(m) < 0.6);
  assert.equal(soundsFor('rain', 0.3, 9, -10).insects, 0);
  assert.ok(soundsFor('clear', 0.1, 9, -10).insects > 0.3);
  assert.equal(soundsFor('clear', 0.1, 1, -10).insects, 0);
});
