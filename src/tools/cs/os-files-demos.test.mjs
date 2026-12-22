import assert from 'node:assert/strict';
import test from 'node:test';
import { NIGHTS, PATHS, PLACES, TREE, backupSize, partsOf, restore, walkPath, written } from './lesson-demos/os/files-math.ts';

test('files: the tree is whole, and the same relative path works from one place only', () => {
  for (const e of TREE.slice(1)) assert.ok(TREE.some(up => up.folder && up.path === (e.path.slice(0, e.path.lastIndexOf('/')) || '/')), `${e.path} is in a folder`);
  const results = path => PLACES.map(place => walkPath(place, path).at(-1).result);
  assert.deepEqual(results(PATHS[0]), ['found', 'missing', 'missing']);
  assert.deepEqual(results(PATHS[1]), ['found', 'missing', 'missing']);
  assert.deepEqual(results(PATHS[2]), ['found', 'found', 'found']);
  assert.equal(walkPath('/home/hana/ai', '../photo/cat.png').at(-1).at, '/home/hana/photo/cat.png');
  assert.equal(walkPath('/home/ken', '../hana/./ai').at(-1).at, '/home/hana/ai');
  assert.equal(walkPath('/', '..').at(-1).at, '/', 'above the root is the root');
  assert.deepEqual(partsOf('/home/ken'), ['/', 'home', 'ken']);
});

test('files: what each kind of backup needs to restore', () => {
  assert.deepEqual(restore('differential', 5).used, [0, 5]);
  assert.deepEqual(restore('incremental', 5).used, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([written('differential', 5), written('incremental', 5)], [250, 150]);
  assert.deepEqual([restore('differential', 5).read, restore('incremental', 5).read], [150, 150]);
  assert.deepEqual(restore('incremental', 5, 2).state, 1, 'without Tuesday\'s, nothing after Monday can be put back');
  assert.deepEqual(restore('differential', 5, 2).state, 5);
  assert.deepEqual(restore('differential', 2, 2), { used: [0, 1], state: 1, read: 110 });
  for (const method of ['differential', 'incremental']) assert.deepEqual(restore(method, 0, 2), { used: [0], state: 0, read: 100 });
  assert.equal(NIGHTS.length, 6);
  assert.equal(backupSize('differential', 3), 30);
});
