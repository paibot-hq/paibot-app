import assert from 'node:assert/strict';
import test from 'node:test';
import { OPERATIONS, PEOPLE, PRESETS, START, classes, elementsOf, inA, inB, judge, nextRegion, regionsOf, toggled } from './lesson-demos/discrete/sets-math.ts';

const where = holds => START.flatMap((region, at) => holds(region) ? [at + 1] : []);
const elements = id => elementsOf(OPERATIONS.find(o => o.id === id), START);

test('sets: the Venn diagram starts with the lesson\'s A and B and gives the lesson\'s results', () => {
  assert.deepEqual(where(inA), [1, 2, 4, 6]);
  assert.deepEqual(where(inB), [2, 3, 6, 7]);
  assert.deepEqual(elements('both'), [2, 6]);
  assert.deepEqual(elements('either'), [1, 2, 3, 4, 6, 7]);
  assert.deepEqual(elements('a-b'), [1, 4]);
  assert.deepEqual(elements('b-a'), [3, 7]);
  assert.deepEqual(elements('neither'), [5, 8]);
  // De Morgan: the complement of a union is what is in neither, that of an intersection what misses at least one.
  for (const [id, holds] of [['neither', r => !inA(r) && !inB(r)], ['not-both', r => !inA(r) || !inB(r)]]) assert.deepEqual(elements(id), where(holds));
  assert.equal(new Set(OPERATIONS.map(o => regionsOf(o).join())).size, OPERATIONS.length, 'each operation fills another part');
  let region = 'none';
  const visited = Array.from({ length: 4 }, () => region = nextRegion(region));
  assert.deepEqual(visited, ['a', 'both', 'b', 'none']);
});

test('relations: each example has the properties the lesson says, and a counterexample is a real one', () => {
  const holds = id => { const { reflexive, symmetric, transitive } = judge(PRESETS.find(p => p.id === id).relation); return [!reflexive, !symmetric, !transitive]; };
  assert.deepEqual(holds('seen'), [true, true, false]);
  assert.deepEqual(holds('follow'), [false, false, false]);
  assert.deepEqual(holds('taller'), [false, false, true]);
  assert.deepEqual(holds('month'), [true, true, true]);
  const { transitive } = judge(PRESETS[0].relation);
  assert.deepEqual(transitive.map(at => PEOPLE[at]), ['あや', 'けん', 'みお']);
  assert.deepEqual(classes(PRESETS[3].relation), [[0, 1], [2, 3]]);
  assert.equal(classes(PRESETS[0].relation), null);

  // Every relation on three of them, against the definitions.
  for (let bits = 0; bits < 512; bits++) {
    const r = [0, 1, 2].map(i => [0, 1, 2].map(j => (bits >> (i * 3 + j) & 1) === 1)), all = [0, 1, 2];
    const verdict = judge(r);
    assert.equal(verdict.reflexive === null, all.every(i => r[i][i]));
    assert.equal(verdict.symmetric === null, all.every(i => all.every(j => !r[i][j] || r[j][i])));
    assert.equal(verdict.transitive === null, all.every(i => all.every(j => all.every(k => !(r[i][j] && r[j][k]) || r[i][k]))));
    if (verdict.transitive) { const [i, j, k] = verdict.transitive; assert.ok(r[i][j] && r[j][k] && !r[i][k]); }
    const groups = classes(r);
    if (groups) assert.deepEqual(groups.flat().sort(), all);
  }
  assert.equal(toggled(PRESETS[1].relation, 0, 0)[0][0], true);
  assert.equal(PRESETS[1].relation[0][0], false, 'the example itself is left as it was');
});
