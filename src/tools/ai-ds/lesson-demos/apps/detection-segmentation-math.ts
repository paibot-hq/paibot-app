// The numbers behind apps/detection-segmentation's demos (./detection-segmentation.tsx), apart so that the tests can check
// them (../../detection-segmentation-demo.test.mjs). A box is [x1, y1, x2, y2] with x1 < x2, y1 < y2.

export type Box = readonly [number, number, number, number];

export const boxArea = ([x1, y1, x2, y2]: Box) => Math.max(0, x2 - x1) * Math.max(0, y2 - y1);

// The overlap of two boxes (null when they do not overlap).
export function intersection(a: Box, b: Box): Box | null {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]), x2 = Math.min(a[2], b[2]), y2 = Math.min(a[3], b[3]);
  return x2 > x1 && y2 > y1 ? [x1, y1, x2, y2] : null;
}

export interface Iou { inter: number; union: number; iou: number }

// IoU = overlap ÷ (area a + area b − overlap); 0 when the union is empty (two empty boxes).
export function iou(a: Box, b: Box): Iou {
  const box = intersection(a, b), inter = box ? boxArea(box) : 0, union = boxArea(a) + boxArea(b) - inter;
  return { inter, union, iou: union > 0 ? inter / union : 0 };
}

// iou-overlap: the true 10×10 box at the origin; the prediction moved right by dx and down by dy (0..12).
export const IOU_SIDE = 10;
export const IOU_TRUTH: Box = [0, 0, IOU_SIDE, IOU_SIDE];
export const iouShifted = (dx: number, dy: number) => iou(IOU_TRUTH, [dx, dy, dx + IOU_SIDE, dy + IOU_SIDE]);

// nms: five boxes of the class "person" in a 100×60 image. B and C are duplicates of person 1 (A); D is person 2, next to A.
export interface Detection { name: string; box: Box; score: number }
export const NMS_BOXES: readonly Detection[] = [
  { name: 'A', box: [10, 10, 30, 50], score: 0.9 },
  { name: 'B', box: [12, 12, 32, 52], score: 0.8 },
  { name: 'C', box: [14, 8, 34, 48], score: 0.6 },
  { name: 'D', box: [20, 10, 40, 50], score: 0.75 },
  { name: 'E', box: [70, 15, 90, 55], score: 0.7 },
];

// One step of NMS: the highest-scoring box not yet handled is kept, and every box left whose IoU with it is at least the
// threshold is dropped (`by` the kept box, with that IoU).
export interface NmsStep { kept: string; dropped: { name: string; by: string; iou: number }[] }

export function nmsSteps(boxes: readonly Detection[], threshold: number): NmsStep[] {
  const left = [...boxes].sort((a, b) => b.score - a.score), steps: NmsStep[] = [];
  while (left.length) {
    const top = left.shift()!, dropped: NmsStep['dropped'] = [];
    for (let i = left.length - 1; i >= 0; i--) {
      const value = iou(top.box, left[i].box).iou;
      if (value >= threshold - 1e-9) { dropped.unshift({ name: left[i].name, by: top.name, iou: value }); left.splice(i, 1); }
    }
    steps.push({ kept: top.name, dropped });
  }
  return steps;
}

// The boxes left in the end, in the order they were kept.
export const nmsKept = (boxes: readonly Detection[], threshold: number) => nmsSteps(boxes, threshold).map(step => step.kept);
