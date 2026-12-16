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
