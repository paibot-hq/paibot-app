// The cards and the rules behind ml/learning-types's sort-cards demo (./learning-types.tsx), apart so that the tests can check
// them (../../learning-types-demo.test.mjs).

export type Kind = 'supervised' | 'unsupervised' | 'semi' | 'reinforcement';

export const BOXES: readonly { kind: Kind; label: string }[] = [
  { kind: 'supervised', label: '教師あり学習' },
  { kind: 'unsupervised', label: '教師なし学習' },
  { kind: 'semi', label: '半教師あり学習' },
  { kind: 'reinforcement', label: '強化学習' },
];

// The eight cards, in the order they are shown.
export const CARDS: readonly { text: string; kind: Kind }[] = [
  { text: '過去の物件の広さ・駅距離と実際の家賃の記録から、新しい物件の家賃を予測', kind: 'supervised' },
  { text: '犬・猫の名前が付いた写真から、新しい写真が犬か猫かを判定', kind: 'supervised' },
  { text: '購買履歴だけで顧客を似た者どうしに分ける', kind: 'unsupervised' },
  { text: '50 個の検査項目を2つの軸に要約して散布図にする', kind: 'unsupervised' },
  { text: 'ラベル付き 300 枚とラベルなし 5 万枚の画像で不良品判定を学ぶ', kind: 'semi' },
  { text: '医師が一部だけ診断名を付けた大量のレントゲン画像で学ぶ', kind: 'semi' },
  { text: '囲碁で勝敗の報酬だけから打ち方を学ぶ', kind: 'reinforcement' },
  { text: '倉庫ロボットが運搬時間に応じた報酬で動き方を学ぶ', kind: 'reinforcement' },
];

// A one-line hint for a card put in the wrong box: a question that leads to its box without naming it.
const HINTS: Record<Kind, string> = {
  supervised: 'どのデータにも答え（正解ラベル）が付いていますか？',
  unsupervised: '正解ラベルはありますか？報酬はありますか？',
  semi: '正解ラベルが付いているのは全部ですか、一部だけですか？',
  reinforcement: '正解の答えを教わっていますか？それとも報酬ですか？',
};

// Where each card is: a box, or null while it is not sorted yet.
export type Placement = (Kind | null)[];

export const initialPlacement = (): Placement => CARDS.map(() => null);
export const isCorrect = (card: number, box: Kind) => CARDS[card]?.kind === box;
export const hintFor = (card: number) => HINTS[CARDS[card].kind];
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
