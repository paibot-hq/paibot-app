// The sorting behind history/what-is-ai's level-sorter (./what-is-ai.tsx), apart so that the tests can check it
// (../../what-is-ai-demo.test.mjs). Three yes/no questions put a product in one of the four levels of "AI".

export interface Answers { learns: boolean; rules?: boolean; features?: boolean }
export interface LevelCard { id: string; title: string; text: string; truth: Required<Answers>; reason: string }

export const QUESTIONS = {
  learns: 'Q1 データから学習する？',
  rules: 'Q2 多数のルールや探索で推論して振る舞いを切り替える？',
  features: 'Q3 特徴量（判断の手がかり）も機械がデータから学ぶ？',
} as const;

// Answers that do not apply to a card (Q2 for one that learns, Q3 for one that does not) are written as false.
const card = (id: string, title: string, text: string, learns: boolean, rules: boolean, features: boolean, reason: string): LevelCard =>
  ({ id, title, text, truth: { learns, rules, features }, reason });

export const LEVEL_CARDS: readonly LevelCard[] = [
  card('aircon', 'エアコン', '室温が設定を超えたら冷房を入れる', false, false, false,
    'エアコンは、室温が設定を超えたら冷房を入れるという決まった規則で動くだけなのでレベル1です。'),
  card('washer', '洗濯機', '洗濯物の重さで、決まった水量を選ぶ', false, false, false,
    '洗濯機は、重さという決まった入力に決まった水量を返すだけなのでレベル1です。'),
  card('diagnosis', '故障診断', '技術者から聞いた IF-THEN ルール数百本で、故障原因を推論する', false, true, false,
    '故障診断は、技術者から聞いた数百本のルールで推論して答えを切り替えるエキスパートシステムなのでレベル2です。'),
  card('spam-rules', '迷惑メール判定（規則）', '件名の語についての規則を、人が多数書いた', false, true, false,
    'この迷惑メール判定は、人が書いた多数の規則で判断し、データからは学ばないのでレベル2です。'),
  card('spam-features', '迷惑メール判定（人が選んだ手がかり）', '人が選んだリンクの数と送信時刻から学ぶ', true, false, false,
    'この迷惑メール判定は、判断の規則はデータから学びますが、手がかり（リンクの数と送信時刻）は人が選んでいるのでレベル3です。'),
  card('rent', '家賃予測', '人が選んだ築年数・広さ・駅からの距離から学ぶ', true, false, false,
    '家賃予測は、人が選んだ特徴量（築年数・広さ・駅からの距離）から規則を学ぶのでレベル3です。'),
  card('spam-deep', '迷惑メール判定（本文から）', '本文の文字列から、特徴の取り出し方も学ぶ', true, false, true,
    'この迷惑メール判定は、本文の文字列から特徴の取り出し方まで学ぶのでレベル4です。'),
  card('food', '料理の種類当て', '写真の画素から学ぶ', true, false, true,
    '料理の種類当ては、写真の画素から特徴量そのものを学ぶのでレベル4です。'),
];

// The cards are dealt in seededOrder(LEVEL_CARDS, seed) (../ethics/privacy-law-math.ts), not in the list's order (levels
// 1, 1, 2, 2, 3, 3, 4, 4). The first deal: no level twice in a row, and the three spam cards not in level order either.
export const LEVEL_SEED = 9;

export const SPAM_ONLY = ['spam-rules', 'spam-features', 'spam-deep'] as const;

// The level the answers lead to: Q1 no → Q2 (yes 2, no 1); Q1 yes → Q3 (yes 4, no 3).
export function levelOf(a: Answers): 1 | 2 | 3 | 4 {
  return a.learns ? (a.features ? 4 : 3) : (a.rules ? 2 : 1);
}

export const rightLevel = (c: LevelCard) => levelOf(c.truth);

// The first question answered differently from the card's truth, said in one line (null: the answers lead the right way).
export function firstMismatch(c: LevelCard, a: Answers): string | null {
  const t = c.truth;
  if (a.learns !== t.learns) return t.learns ? 'Q1 が違います。このカードはデータから学びます。' : 'Q1 が違います。このカードはデータから学びません。';
  if (!t.learns && !!a.rules !== t.rules) {
    return t.rules ? 'Q2 が違います。このカードは多数のルールで推論して振る舞いを切り替えます。'
      : 'Q2 が違います。このカードは決まった入力に決まった動作を返すだけです。';
  }
  if (t.learns && !!a.features !== t.features) {
    return t.features ? 'Q3 が違います。このカードは特徴量もデータから学びます。' : 'Q3 が違います。このカードの特徴量は人が選んでいます。';
  }
  return null;
}
