import assert from 'node:assert/strict';
import test from 'node:test';
import { CHECKPOINT, END, LEAVES, PAGES, SCAN, TXS, fate, page, search } from './lesson-demos/databases/recovery-math.ts';

const fates = (crash, checkpoint = null) => Object.fromEntries(TXS.map(tx => [tx.name, fate(tx, crash, checkpoint)]));

test('recovery: only a commit before the power cut saves a transaction, and the checkpoint only saves work', () => {
  assert.deepEqual(fates(8), { T1: 'redo', T2: 'redo', T3: 'undo', T4: 'undo', T5: 'none' });
  // The lesson: with the checkpoint at 5, T1 needs nothing.
  assert.deepEqual(fates(8, CHECKPOINT), { T1: 'saved', T2: 'redo', T3: 'undo', T4: 'undo', T5: 'none' });
  for (let crash = 1; crash < END; crash++) for (const tx of TXS) {
    const without = fate(tx, crash, null), given = fate(tx, crash, CHECKPOINT);
    assert.equal(without === 'redo', tx.commit !== null && tx.commit <= crash);
    assert.equal(given === 'undo', without === 'undo', 'what is undone does not depend on the checkpoint');
    if (crash < CHECKPOINT) assert.equal(given, without);
  }
  assert.ok(TXS.some(tx => tx.start < CHECKPOINT && tx.commit > CHECKPOINT), 'one runs across the checkpoint');
});

test('recovery: the B+ tree is a B+ tree', () => {
  const keys = LEAVES.flatMap(leaf => leaf.keys);
  assert.deepEqual(keys, [...keys].sort((a, b) => a - b));
  const smallest = id => page(id).children ? smallest(page(id).children[0]) : page(id).keys[0];
  const depth = id => page(id).children ? 1 + new Set(page(id).children.map(depth)).values().next().value : 1;
  for (const p of PAGES.filter(p => p.children)) {
    assert.equal(p.children.length, p.keys.length + 1);
    assert.equal(new Set(p.children.map(depth)).size, 1);
    // Each key is the smallest number to its right, and is in a leaf as well.
    p.keys.forEach((key, n) => { assert.equal(key, smallest(p.children[n + 1])); assert.ok(keys.includes(key)); });
  }
  assert.equal(depth('root'), 3);
  assert.equal(SCAN, keys.length / 2);
});

test('recovery: searches find what is there, reading one page a level', () => {
  const keys = LEAVES.flatMap(leaf => leaf.keys);
  for (let key = 0; key <= 60; key++) {
    const looks = search({ kind: 'one', key });
    assert.equal(looks.length, 3);
    assert.deepEqual(looks.at(-1).hits, keys.includes(key) ? [key] : []);
  }
  for (let from = 0; from <= 60; from += 3) for (let to = from; to <= 63; to += 4) {
    assert.deepEqual(search({ kind: 'range', from, to }).flatMap(look => look.hits), keys.filter(k => k >= from && k <= to));
  }
  assert.deepEqual(search({ kind: 'range', from: 20, to: 30 }).map(look => look.id), ['root', 'i1', 'l3', 'l4']);
});
