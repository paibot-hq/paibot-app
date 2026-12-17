import assert from 'node:assert/strict';
import test from 'node:test';
import { NMS_BOXES, iou, iouShifted, nmsKept, nmsSteps } from './lesson-demos/apps/detection-segmentation-math.ts';

const close = (a, b, tol = 5e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);
const box = name => NMS_BOXES.find(b => b.name === name).box;

test('iou-overlap: the starting shift and the presets', () => {
  const start = iouShifted(2, 0);
  assert.equal(start.inter, 80);
  assert.equal(start.union, 120);
  assert.equal(start.iou.toFixed(2), '0.67');
  assert.equal(iouShifted(0, 0).iou, 1);
  close(iouShifted(5, 0).iou, 50 / 150);
  const apart = iouShifted(12, 0);
  assert.deepEqual([apart.inter, apart.union, apart.iou], [0, 200, 0]);
  assert.equal(iouShifted(10, 3).iou, 0, 'touching edges do not overlap');
  assert.equal(iouShifted(12, 12).union, 200);
});

test('iou: empty boxes do not divide by 0', () => {
  assert.equal(iou([0, 0, 0, 0], [0, 0, 0, 0]).iou, 0);
});

test('nms: the IoUs of the spec', () => {
  const want = { AB: 0.747, AC: 0.613, AD: 0.333, BC: 0.681, BD: 0.399, CD: 0.498 };
  for (const [pair, value] of Object.entries(want)) close(iou(box(pair[0]), box(pair[1])).iou, value);
  for (const other of 'ABCD') assert.equal(iou(box('E'), box(other)).iou, 0);
});

test('nms: the boxes left at each threshold', () => {
  for (let i = 2; i <= 18; i++) {
    const t = i / 20, kept = nmsKept(NMS_BOXES, t).join('');
    const want = t <= 0.3 + 1e-9 ? 'AE' : t <= 0.6 + 1e-9 ? 'ADE' : t <= 0.7 + 1e-9 ? 'ADEC' : 'ABDEC';
    assert.equal(kept, want, `threshold ${t}`);
  }
});

test('nms: a box is dropped by the kept box it overlaps, with that IoU; equal to the threshold drops it', () => {
  const steps = nmsSteps(NMS_BOXES, 0.5);
  assert.deepEqual(steps.map(s => s.kept), ['A', 'D', 'E']);
  assert.deepEqual(steps[0].dropped.map(d => `${d.name}<${d.by}`), ['B<A', 'C<A']);
  close(steps[0].dropped[0].iou, 0.747);
  const exact = [{ name: 'P', box: [0, 0, 10, 10], score: 1 }, { name: 'Q', box: [5, 0, 15, 10], score: 0.5 }];
  assert.deepEqual(nmsKept(exact, 1 / 3), ['P'], 'IoU exactly 1/3 at threshold 1/3 is dropped');
  assert.deepEqual(nmsSteps([], 0.5), []);
});
