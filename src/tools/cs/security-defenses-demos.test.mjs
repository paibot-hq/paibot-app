import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTEMPTS, PACKETS, decide, outcome, rulesOf } from './lesson-demos/security/defenses-math.ts';

test('defenses: the first rule that matches decides, so a rule added at the bottom never stops the caller', () => {
  const run = (place, rest) => PACKETS.map(packet => decide(rulesOf(place), rest, packet).action);
  const wrong = (place, rest) => PACKETS.filter((packet, i) => run(place, rest)[i] !== packet.want).map(packet => packet.name);
  assert.deepEqual(wrong('last', 'drop'), ['迷惑→443']);
  assert.deepEqual(wrong('first', 'drop'), []);
  assert.deepEqual(wrong('first', 'pass'), ['外→22', '外→DB'], 'what no rule names is opened');
  assert.deepEqual(wrong('last', 'pass'), ['迷惑→443', '外→22', '外→DB']);
  const nuisance = PACKETS.find(packet => packet.name === '迷惑→443');
  assert.equal(decide(rulesOf('last'), 'drop', nuisance).by, 0, 'the lesson: the first row lets it in');
  assert.equal(decide(rulesOf('last'), 'drop', PACKETS.at(-1)).by, null);
});

test('defenses: no single measure closes every way in, and together only the public table is left', () => {
  const reach = (...names) => ATTEMPTS.map(attempt => outcome(attempt, { waf: false, bind: false, least: false, ...Object.fromEntries(names.map(name => [name, true])) }).reach);
  assert.deepEqual(reach(), ['all', 'all', 'all']);
  assert.deepEqual(reach('waf'), ['none', 'all', 'all']);
  assert.deepEqual(reach('bind'), ['none', 'none', 'all']);
  assert.deepEqual(reach('least'), ['items', 'items', 'items']);
  assert.deepEqual(reach('waf', 'bind', 'least'), ['none', 'none', 'items']);
  for (const one of ['waf', 'bind', 'least']) assert.ok(reach(one).some(r => r !== 'none'), `${one} alone leaves something`);
});
