import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { MODES } from '../../../public/cat-walk/js/modes.js';
import { World } from '../../../public/cat-walk/js/world.js';

const game = new URL('../../../public/cat-walk/', import.meta.url);
const read = path => readFileSync(new URL(path, game), 'utf8');
const scripts = readdirSync(new URL('js/', game)).filter(name => name.endsWith('.js') && !name.startsWith('three'));

test('every script the game imports is there, and its page loads nothing from another host', () => {
  for (const name of scripts) {
    for (const [, path] of read(`js/${name}`).matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(new URL(path, new URL('js/', game))), `${name}: ${path}`);
    assert.doesNotMatch(read(`js/${name}`).replace(/\/\/.*$/gm, ''), /https?:\/\//, name);
  }
  const page = read('game.html');
  assert.doesNotMatch(page, /https?:\/\//);
  for (const [, path] of page.matchAll(/(?:src|")\s*[:=]\s*"(\.\/[^"]+)"/g)) assert.ok(existsSync(new URL(path, game)), path);
});

test('the words of the game are the same set in the three languages, and the credits are listed', () => {
  const source = read('js/text.js');
  const all = new Function(`return ${source.slice(source.indexOf('{', source.indexOf('const ALL')), source.indexOf('export const T')).trim().replace(/;$/, '')}`)();
  assert.deepEqual(Object.keys(all), ['ja', 'en', 'zh']);
  for (const locale of ['en', 'zh']) {
    assert.deepEqual(Object.keys(all[locale]).sort(), Object.keys(all.ja).sort(), locale);
    for (const key of ['times', 'how']) assert.equal(all[locale][key].length, all.ja[key].length, `${locale}.${key}`);
  }
  for (const [, key] of read('game.html').matchAll(/data-[tl]="(\w+)"/g)) assert.ok(all.ja[key], key);
  const credits = JSON.parse(read('assets/credits.json'));
  const notice = read('NOTICE.md');
  assert.equal(credits.ja.length, credits.en.length);
  for (const [heading, lines] of credits.en) {
    assert.ok(notice.includes(`### ${heading}`), heading);
    for (const line of lines) assert.ok(notice.includes(line), line);
  }
});

test('a way to play, when there is one, has an id of its own, a label and something to load', () => {
  assert.equal(new Set(MODES.map(mode => mode.id)).size, MODES.length);
  for (const { id, label, load } of MODES) assert.ok(/^[a-z-]+$/.test(id) && label && typeof load === 'function', id);
});

test('the cat can reach every part of the town, and can always get back', () => {
  const town = JSON.parse(read('assets/town.json'));
  const bounds = /new World\(H\.cols, (\[[^\]]+\])\)/.exec(read('js/main.js'))[1];
  const world = new World(town.cols, JSON.parse(bounds));
  // Places on foot or by a jump from the start, on a grid; then the same paths backwards.
  const size = 0.45, seen = new Map(), places = [], from = [];
  const place = ({ x, y, z }, previous) => {
    const key = [x / size, z / size, y / 0.4].map(Math.round).join();
    if (!seen.has(key)) { seen.set(key, places.length); places.push({ x, y, z }); from.push([]); }
    if (previous !== undefined) from[seen.get(key)].push(previous);
  };
  place({ x: 3.3, y: 0, z: 6.15 });
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    for (let turn = 0; turn < 8; turn++) {
      const yaw = turn * Math.PI / 4, length = size * (turn % 2 ? Math.SQRT2 : 1) / 6;
      let at = p;
      for (let n = 0; n < 6; n++) {
        const next = world.move(at, Math.sin(yaw) * length, Math.cos(yaw) * length, yaw);
        at = { x: next.x, z: next.z, y: world.height(next.x, next.z, at.y + 0.24) };
      }
      place(at, i);
      for (const jump of [world.landing(p, yaw), world.drop(p, yaw)]) if (jump) place(jump, i);
    }
  }
  const back = new Set([0]);
  for (const i of back) for (const previous of from[i]) back.add(previous);
  const stuck = places.filter((_, i) => !back.has(i));
  assert.deepEqual(stuck, [], 'nowhere to be stuck');
  const near = (name, x, z, y = 0) => assert.ok(places.some(p => Math.hypot(p.x - x, p.z - z) < 1 && Math.abs(p.y - y) < 0.5), name);
  near('the shrine', -5, -26, 0.9);
  near('the shopping street', 6, 33);
  near('the playground', -13, 33);
  near('the river bank', 6, 52.5, 3);
  assert.ok(places.some(p => p.z > 24 && p.z < 42 && p.y > 5), 'a roof');
});
