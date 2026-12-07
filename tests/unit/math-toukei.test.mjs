import assert from 'node:assert/strict';
import { MATH_CATALOG } from '../../src/lib/math-catalog.ts';
import { TOUKEI_LEVELS, toukeiItems } from '../../src/lib/math-toukei.ts';

// The 統計検定 levels, easiest first, each a list of learning items that exist, none named twice.
assert.deepEqual(TOUKEI_LEVELS.map(level => level.id), ['4', '3']);
const keys = new Set(MATH_CATALOG.flatMap(unit => unit.items.map(item => `${unit.id}/${item.id}`)));
const named = TOUKEI_LEVELS.flatMap(level => level.items);
for (const key of named) assert.ok(keys.has(key), `unknown item ${key}`);
assert.equal(new Set(named).size, named.length, 'an item belongs to one level');
// Level 3 includes level 4; level 4 includes nothing.
assert.deepEqual(toukeiItems('4'), TOUKEI_LEVELS[0].items);
assert.deepEqual(toukeiItems('3'), [...TOUKEI_LEVELS[1].items, ...TOUKEI_LEVELS[0].items]);
assert.deepEqual(toukeiItems('2'), []);
// The topics level 3 added for this exam are there: regression, standard scores, correlation and causation, the normal
// approximation, the distribution of the sample mean.
for (const key of ['statistics/regression', 'statistics/standard-score', 'statistics/causation', 'distributions/normal-approx', 'inference/sample-mean'])
  assert.ok(TOUKEI_LEVELS[1].items.includes(key), key);
console.log('PASS: 統計検定 levels name existing items once, level 3 includes level 4');

// The 統計検定 chapter of docs/plans/math-kentei.md is generated from the levels and must be current.
import { readFileSync } from 'node:fs';
import { DOC, render } from '../../scripts/math-toukei-doc.mjs';
assert.equal(readFileSync(DOC, 'utf8'), render(), 'the 統計検定 chapter of docs/plans/math-kentei.md is stale: run node scripts/math-toukei-doc.mjs');
console.log('PASS: the 統計検定 chapter of docs/plans/math-kentei.md is current');
