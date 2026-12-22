// The verdicts behind arch/augmentation's label-check demo (./augmentation.tsx), apart so that the tests can check them
// (../../augmentation-demo.test.mjs). ○: the label is kept and such images exist; △: the label is kept but such images
// hardly exist; ×: the label changes, or the image can be taken for another class.

import type { Lang } from '../lang';

export type TaskKey = 'pets' | 'digits' | 'signs';
export type TransformKey = 'flipH' | 'flipV' | 'rot180' | 'rot10' | 'bright' | 'crop';
export type Mark = '○' | '△' | '×';
export type Texts = Record<Lang, string>;

export const TASKS: { key: TaskKey; label: Texts }[] = [
  { key: 'pets', label: { ja: '犬と猫の写真分類', en: 'Dog vs. cat photos', zh: '猫狗照片分类' } },
  { key: 'digits', label: { ja: '手書き数字 0〜9', en: 'Handwritten digits 0–9', zh: '手写数字 0～9' } },
  { key: 'signs', label: { ja: '交通標識（右折禁止・左折禁止など）', en: 'Traffic signs (No right turn, No left turn, …)', zh: '交通标志（禁止右转、禁止左转等）' } },
];
export const TRANSFORMS: { key: TransformKey; label: Texts }[] = [
  { key: 'flipH', label: { ja: '左右反転', en: 'Horizontal flip', zh: '左右翻转' } },
  { key: 'flipV', label: { ja: '上下反転', en: 'Vertical flip', zh: '上下翻转' } },
  { key: 'rot180', label: { ja: '180 度回転', en: '180° rotation', zh: '旋转 180 度' } },
  { key: 'rot10', label: { ja: '±10 度の小さな回転', en: 'Small rotation (±10°)', zh: '±10 度的小旋转' } },
  { key: 'bright', label: { ja: '明るさ変化', en: 'Brightness change', zh: '亮度变化' } },
  { key: 'crop', label: { ja: 'ランダムクロップ（物体が残る範囲）', en: 'Random crop (keeping the object)', zh: '随机裁剪（保留物体的范围内）' } },
];
export const MARK_MEANING: Record<Lang, Record<Mark, string>> = {
  ja: {
    '○': 'ラベルが保たれ、現実にもある画像',
    '△': 'ラベルは保たれるが、現実にはほとんどない画像になる',
    '×': 'ラベルが変わる、または別のクラスに見えることがある',
  },
  en: {
    '○': 'The label is kept, and such images exist in reality',
    '△': 'The label is kept, but such images hardly exist in reality',
    '×': 'The label changes, or the image can look like another class',
  },
  zh: {
    '○': '标签保持不变，现实中也有这样的图像',
    '△': '标签保持不变，但现实中几乎没有这样的图像',
    '×': '标签会改变，或者看起来像别的类别',
  },
};

const SAFE = {
  rot10: ['○', {
    ja: '少し傾いた画像はよくあり、ラベルも変わりません。',
    en: 'Slightly tilted images are common, and the label doesn\'t change.',
    zh: '稍微倾斜的图像很常见，标签也不会变。',
  }],
  bright: ['○', {
    ja: '明るさが違っても中身は同じで、暗い所や明るい所で撮った画像も実際にあります。',
    en: 'The content is the same at any brightness, and photos taken in dark or bright places really exist.',
    zh: '亮度不同，内容还是一样的，在暗处或亮处拍的照片也确实存在。',
  }],
  crop: ['○', {
    ja: '物体が残る範囲で切り抜くなら、ラベルは変わりません。',
    en: 'As long as the crop keeps the object, the label doesn\'t change.',
    zh: '只要裁剪后物体还在，标签就不会变。',
  }],
} as const;

// [mark, the one sentence why, in each language]; verdict() below picks the page's language.
export const VERDICTS: Record<TaskKey, Record<TransformKey, readonly [Mark, Texts]>> = {
  pets: {
    flipH: ['○', {
      ja: '左右反転しても犬は犬のままで、反対向きの犬の写真も普通にあります。',
      en: 'A flipped dog is still a dog, and photos of dogs facing the other way are perfectly normal.',
      zh: '左右翻转后狗还是狗，朝另一边的狗的照片也很常见。',
    }],
    flipV: ['△', {
      ja: '犬は犬のままですが、逆さまの犬はほとんど写りません。',
      en: 'It\'s still a dog, but upside-down dogs almost never show up in photos.',
      zh: '狗还是狗，但几乎拍不到倒过来的狗。',
    }],
    rot180: ['△', {
      ja: '犬は犬のままですが、逆さまの犬はほとんど写りません。',
      en: 'It\'s still a dog, but upside-down dogs almost never show up in photos.',
      zh: '狗还是狗，但几乎拍不到倒过来的狗。',
    }],
    ...SAFE,
  },
  digits: {
    flipH: ['△', {
      ja: '数字の種類は変わりませんが、鏡文字になり、現実の手書きではほとんど見ません。',
      en: 'The digit stays the same, but it becomes mirror writing, which you hardly ever see in real handwriting.',
      zh: '数字的种类不变，但会变成镜像字，现实的手写中几乎见不到。',
    }],
    flipV: ['×', {
      ja: '6 が鏡文字の 9 のような形になるなど、別の数字と紛らわしくなります。',
      en: 'A 6, for example, turns into something like a mirrored 9, so it can be confused with another digit.',
      zh: '例如 6 会变成像镜像的 9 那样的形状，容易和别的数字混淆。',
    }],
    rot180: ['×', {
      ja: '6 と 9 が入れ替わり、ラベルが変わってしまいます。',
      en: 'A 6 and a 9 swap places, so the label changes.',
      zh: '6 和 9 会互换，标签就变了。',
    }],
    ...SAFE,
  },
  signs: {
    flipH: ['×', {
      ja: '右折禁止の矢印が左向きになり、左折禁止の標識に見えてラベルと食い違います。',
      en: 'The No right turn arrow points left, so it looks like a No left turn sign and no longer matches the label.',
      zh: '禁止右转的箭头变成朝左，看起来像禁止左转的标志，与标签不符。',
    }],
    flipV: ['×', {
      ja: '矢印の向きが変わり、別の標識や実在しない標識に見えます。',
      en: 'The arrow changes direction, so it looks like a different sign or one that doesn\'t exist.',
      zh: '箭头方向变了，看起来像别的标志或不存在的标志。',
    }],
    rot180: ['×', {
      ja: '矢印の向きが変わり、別の標識や実在しない標識に見えます。',
      en: 'The arrow changes direction, so it looks like a different sign or one that doesn\'t exist.',
      zh: '箭头方向变了，看起来像别的标志或不存在的标志。',
    }],
    ...SAFE,
  },
};

// The verdict of a pair, its sentence in the given language.
export function verdict(task: TaskKey, transform: TransformKey, lang: Lang = 'ja'): [Mark, string] {
  const [mark, why] = VERDICTS[task][transform];
  return [mark, why[lang]];
}
