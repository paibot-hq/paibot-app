import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CROWD, GONE, KEYS, SHELVES, WANTED, averageLooks, crowdTable, hashTrace, home } from './lesson-demos/data-structures/hashing-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/data-structures/hashing.json', import.meta.url), 'utf8'));
const last = (...run) => hashTrace(...run).at(-1);

test('hashing: both ways keep every key, open addressing on the first free shelf from its own', () => {
  const { slots } = last('open', 'insert');
  assert.deepEqual(slots.filter(x => x !== null).sort((a, b) => a - b), [...KEYS].sort((a, b) => a - b));
  for (const key of KEYS) for (let at = home(key); slots[at] !== key; at = (at + 1) % SHELVES) assert.notEqual(slots[at], null, `${key} can be reached`);
  const { chains } = last('chain', 'insert');
  assert.deepEqual(chains, Array.from({ length: SHELVES }, (_, at) => KEYS.filter(key => home(key) === at)));
});

test('hashing: the chains are those of the table in step 4', () => {
  const { chains } = last('chain', 'insert');
  for (const [name, content] of lesson.steps[3].blocks[0].table.slice(1)) {
    const [from, to = from] = [...name.matchAll(/\d/g)].map(([x]) => Number(x));
    for (let at = from; at <= to; at++) assert.equal(chains[at].join(' → ') || '空', content);
  }
});

test('hashing: a shelf emptied carelessly hides the key behind it, a mark does not', () => {
  assert.deepEqual([last('open', 'search').what, last('open', 'search').looked], ['found', 4]);
  assert.deepEqual([last('chain', 'search').what, last('chain', 'search').looked], ['found', 3]);
  assert.equal(last('open', 'removed').what, 'missing');
  assert.ok(last('open', 'removed').slots.includes(WANTED) && !last('open', 'removed').slots.includes(GONE));
  assert.equal(last('open', 'removed', true).what, 'found');
  assert.equal(last('chain', 'removed').what, 'found');
});

test('hashing: the averages of the experiment are those of the theory, and those the lesson says', () => {
  // Knuth's exact average for linear probing (a search that succeeds), and that of chaining.
  const theory = (n, m) => {
    let term = 1, sum = 0;
    for (let k = 0; k < n; k++) { sum += term; term *= (n - 1 - k) / m; }
    return { open: (1 + sum) / 2, chain: 1 + (n - 1) / (2 * m) };
  };
  for (const n of [10, 50, 75, 90, 95]) {
    const got = averageLooks(n), want = theory(n, CROWD);
    assert.ok(Math.abs(got.open - want.open) < 0.06 * want.open, `open ${n}: ${got.open} ${want.open}`);
    assert.ok(Math.abs(got.chain - want.chain) < 0.03, `chain ${n}: ${got.chain} ${want.chain}`);
    assert.equal(crowdTable(n).filter(Boolean).length, n);
  }
  assert.equal(averageLooks(90).open.toFixed(1), '3.7');
  assert.ok(averageLooks(50).open < 2 && averageLooks(50).chain < 2);
});
