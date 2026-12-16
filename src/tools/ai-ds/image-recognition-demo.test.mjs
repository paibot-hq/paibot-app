import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VIT_PATCHES, VIT_SIZES, swinGlobalWeights, swinWindowOf, swinWindowWeights, swinWindows, vitCounts, vitToken,
} from './lesson-demos/apps/image-recognition-math.ts';

test('vit-patches: the counts of the lesson (224, P = 16)', () => {
  assert.deepEqual(vitCounts(224, 16), { side: 14, n: 196, values: 768, seq: 197, weights: 38809, tappable: true });
  // The quick check: 32 × 32 at P = 8 is 16 patches.
  assert.equal(vitCounts(32, 8).n, 16);
});

test('vit-patches: every choice divides, and more than 14 a side (224/8, 384/8, 384/16) is too fine to tap', () => {
  const fine = [];
  for (const h of VIT_SIZES) for (const p of VIT_PATCHES) {
    assert.equal(h % p, 0, `${h} / ${p}`);
    const c = vitCounts(h, p);
    assert.equal(c.side * p, h);
    if (!c.tappable) fine.push(`${h}/${p}:${c.side}`);
  }
  assert.deepEqual(fine, ['224/8:28', '384/8:48', '384/16:24']);
});

test('vit-patches: tokens are numbered from 1, row by row', () => {
  assert.equal(vitToken(0, 0, 14), 1);
  assert.equal(vitToken(0, 13, 14), 14);
  assert.equal(vitToken(1, 0, 14), 15);
  assert.equal(vitToken(13, 13, 14), 196);
});

test('swin-windows: normal and shifted windows and their weights', () => {
  assert.equal(swinWindows('normal').length, 4);
  assert.equal(swinWindows('shifted').length, 9);
  assert.deepEqual(swinWindows('shifted').map(w => w.patches).sort((a, b) => a - b), [4, 4, 4, 4, 8, 8, 8, 8, 16]);
  assert.equal(swinGlobalWeights(), 4096);
  assert.equal(swinWindowWeights('normal'), 1024);
  assert.equal(swinWindowWeights('shifted'), 576);
  // Every patch is in exactly one window.
  for (const mode of ['normal', 'shifted']) assert.equal(swinWindows(mode).reduce((s, w) => s + w.patches, 0), 64);
});

test('swin-windows: patch (2, 2) is in the top-left window, and in the middle 4×4 one when shifted', () => {
  assert.deepEqual(swinWindowOf('normal', 2, 2), { r0: 0, r1: 4, c0: 0, c1: 4, patches: 16 });
  assert.deepEqual(swinWindowOf('shifted', 2, 2), { r0: 2, r1: 6, c0: 2, c1: 6, patches: 16 });
  assert.deepEqual(swinWindowOf('shifted', 0, 7), { r0: 0, r1: 2, c0: 6, c1: 8, patches: 4 });
  assert.deepEqual(swinWindowOf('shifted', 7, 3), { r0: 6, r1: 8, c0: 2, c1: 6, patches: 8 });
});
