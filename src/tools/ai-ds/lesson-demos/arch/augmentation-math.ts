// The verdicts behind arch/augmentation's label-check demo (./augmentation.tsx), apart so that the tests can check them
// (../../augmentation-demo.test.mjs). ○: the label is kept and such images exist; △: the label is kept but such images
// hardly exist; ×: the label changes, or the image can be taken for another class.

export type TaskKey = 'pets' | 'digits' | 'signs';
export type TransformKey = 'flipH' | 'flipV' | 'rot180' | 'rot10' | 'bright' | 'crop';
export type Mark = '○' | '△' | '×';

export const TASKS: { key: TaskKey; label: string }[] = [
  { key: 'pets', label: '犬と猫の写真分類' },
  { key: 'digits', label: '手書き数字 0〜9' },
  { key: 'signs', label: '交通標識（右折禁止・左折禁止など）' },
];
export const TRANSFORMS: { key: TransformKey; label: string }[] = [
  { key: 'flipH', label: '左右反転' },
  { key: 'flipV', label: '上下反転' },
  { key: 'rot180', label: '180 度回転' },
  { key: 'rot10', label: '±10 度の小さな回転' },
  { key: 'bright', label: '明るさ変化' },
  { key: 'crop', label: 'ランダムクロップ（物体が残る範囲）' },
];
export const MARK_MEANING: Record<Mark, string> = {
  '○': 'ラベルが保たれ、現実にもある画像',
  '△': 'ラベルは保たれるが、現実にはほとんどない画像になる',
  '×': 'ラベルが変わる、または別のクラスに見えることがある',
};

const SAFE = {
  rot10: ['○', '少し傾いた画像はよくあり、ラベルも変わりません。'],
  bright: ['○', '明るさが違っても中身は同じで、暗い所や明るい所で撮った画像も実際にあります。'],
  crop: ['○', '物体が残る範囲で切り抜くなら、ラベルは変わりません。'],
} as const;

export const VERDICTS: Record<TaskKey, Record<TransformKey, readonly [Mark, string]>> = {
  pets: {
    flipH: ['○', '左右反転しても犬は犬のままで、反対向きの犬の写真も普通にあります。'],
    flipV: ['△', '犬は犬のままですが、逆さまの犬はほとんど写りません。'],
    rot180: ['△', '犬は犬のままですが、逆さまの犬はほとんど写りません。'],
    ...SAFE,
  },
  digits: {
    flipH: ['△', '数字の種類は変わりませんが、鏡文字になり、現実の手書きではほとんど見ません。'],
    flipV: ['×', '6 が鏡文字の 9 のような形になるなど、別の数字と紛らわしくなります。'],
    rot180: ['×', '6 と 9 が入れ替わり、ラベルが変わってしまいます。'],
    ...SAFE,
  },
  signs: {
    flipH: ['×', '右折禁止の矢印が左向きになり、左折禁止の標識に見えてラベルと食い違います。'],
    flipV: ['×', '矢印の向きが変わり、別の標識や実在しない標識に見えます。'],
    rot180: ['×', '矢印の向きが変わり、別の標識や実在しない標識に見えます。'],
    ...SAFE,
  },
};
