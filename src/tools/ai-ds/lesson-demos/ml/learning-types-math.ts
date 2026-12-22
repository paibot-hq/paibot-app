// The cards and the rules behind ml/learning-types's sort-cards demo (./learning-types.tsx), apart so that the tests can check
// them (../../learning-types-demo.test.mjs).

import type { Lang } from '../lang';

export type Kind = 'supervised' | 'unsupervised' | 'semi' | 'reinforcement';

export const BOXES: readonly { kind: Kind; label: Record<Lang, string> }[] = [
  { kind: 'supervised', label: { ja: '教師あり学習', en: 'Supervised learning', zh: '监督学习' } },
  { kind: 'unsupervised', label: { ja: '教師なし学習', en: 'Unsupervised learning', zh: '无监督学习' } },
  { kind: 'semi', label: { ja: '半教師あり学習', en: 'Semi-supervised learning', zh: '半监督学习' } },
  { kind: 'reinforcement', label: { ja: '強化学習', en: 'Reinforcement learning', zh: '强化学习' } },
];

// The eight cards, in the order they are shown.
export const CARDS: readonly { text: Record<Lang, string>; kind: Kind }[] = [
  { kind: 'supervised', text: {
    ja: '過去の物件の広さ・駅距離と実際の家賃の記録から、新しい物件の家賃を予測',
    en: 'Predict a new apartment\'s rent from records of past apartments\' floor area, distance to the station and actual rent',
    zh: '根据过去房源的面积、离车站距离与实际租金的记录，预测新房源的租金' } },
  { kind: 'supervised', text: {
    ja: '犬・猫の名前が付いた写真から、新しい写真が犬か猫かを判定',
    en: 'From photos labeled "dog" or "cat", tell whether a new photo is a dog or a cat',
    zh: '根据标有“狗”或“猫”的照片，判定新照片是狗还是猫' } },
  { kind: 'unsupervised', text: {
    ja: '購買履歴だけで顧客を似た者どうしに分ける',
    en: 'Group similar customers using nothing but their purchase histories',
    zh: '仅凭购买记录，把顾客分成相似的群组' } },
  { kind: 'unsupervised', text: {
    ja: '50 個の検査項目を2つの軸に要約して散布図にする',
    en: 'Summarize 50 test items into 2 axes and draw a scatter plot',
    zh: '把 50 个检查项目概括为 2 个坐标轴，画成散点图' } },
  { kind: 'semi', text: {
    ja: 'ラベル付き 300 枚とラベルなし 5 万枚の画像で不良品判定を学ぶ',
    en: 'Learn to spot defective products from 300 labeled images and 50,000 unlabeled ones',
    zh: '用 300 张带标签和 5 万张无标签的图像学习判定次品' } },
  { kind: 'semi', text: {
    ja: '医師が一部だけ診断名を付けた大量のレントゲン画像で学ぶ',
    en: 'Learn from a large set of X-ray images, only some of which a doctor has given a diagnosis',
    zh: '用大量 X 光图像学习，其中只有一部分由医生标注了诊断名' } },
  { kind: 'reinforcement', text: {
    ja: '囲碁で勝敗の報酬だけから打ち方を学ぶ',
    en: 'Learn how to play Go from nothing but the reward of winning or losing',
    zh: '在围棋中只凭胜负的奖励学习下法' } },
  { kind: 'reinforcement', text: {
    ja: '倉庫ロボットが運搬時間に応じた報酬で動き方を学ぶ',
    en: 'A warehouse robot learns how to move from a reward based on its delivery time',
    zh: '仓库机器人根据与搬运时间相应的奖励学习如何行动' } },
];

// A one-line hint for a card put in the wrong box: a question that leads to its box without naming it.
const HINTS: Record<Kind, Record<Lang, string>> = {
  supervised: { ja: 'どのデータにも答え（正解ラベル）が付いていますか？', en: 'Does every piece of data come with an answer (a correct label)?', zh: '每条数据都附有答案（正确标签）吗？' },
  unsupervised: { ja: '正解ラベルはありますか？報酬はありますか？', en: 'Are there correct labels? Is there a reward?', zh: '有正确标签吗？有奖励吗？' },
  semi: { ja: '正解ラベルが付いているのは全部ですか、一部だけですか？', en: 'Do all of the data have correct labels, or only some?', zh: '带正确标签的是全部数据，还是只有一部分？' },
  reinforcement: { ja: '正解の答えを教わっていますか？それとも報酬ですか？', en: 'Is it taught the correct answers? Or does it get a reward?', zh: '它是被教给正确答案，还是得到奖励？' },
};

// Where each card is: a box, or null while it is not sorted yet.
export type Placement = (Kind | null)[];

export const initialPlacement = (): Placement => CARDS.map(() => null);
export const isCorrect = (card: number, box: Kind) => CARDS[card]?.kind === box;
export const hintFor = (card: number, lang: Lang = 'ja') => HINTS[CARDS[card].kind][lang];
export const correctCount = (placement: Placement) => placement.filter((box, i) => box !== null && isCorrect(i, box)).length;
export const allCorrect = (placement: Placement) => placement.length === CARDS.length && correctCount(placement) === CARDS.length;

// Card `card` put in `box` (moved there when it was in another one).
export function place(placement: Placement, card: number, box: Kind): Placement {
  if (card < 0 || card >= placement.length) return placement;
  const next = placement.slice();
  next[card] = box;
  return next;
}

// A seeded uniform generator in [0, 1) (mulberry32): the same order on the server and in the browser.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The order the unsorted cards are shown in for round `round` (0 first, +1 for each "やり直す"): CARDS is listed box by box,
// which would give the answers away, so the cards are shuffled (Fisher-Yates, seeded) and a shuffle that puts two cards of
// the same kind side by side is skipped.
export function cardOrder(round: number): number[] {
  for (let seed = 1 + Math.max(0, Math.floor(round)) * 101; ; seed++) {
    const random = mulberry32(seed), order = CARDS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((c, k) => k === 0 || CARDS[c].kind !== CARDS[order[k - 1]].kind)) return order;
  }
}
