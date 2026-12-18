// The sorting behind history/what-is-ai's level-sorter (./what-is-ai.tsx), apart so that the tests can check it
// (../../what-is-ai-demo.test.mjs). Three yes/no questions put a product in one of the four levels of "AI".

import type { Lang } from '../lang';

export interface Answers { learns: boolean; rules?: boolean; features?: boolean }
type Text = Readonly<Record<Lang, string>>;
export interface LevelCard { id: string; title: Text; text: Text; truth: Required<Answers>; reason: Text }

export const QUESTIONS = {
  ja: {
    learns: 'Q1 データから学習する？',
    rules: 'Q2 多数のルールや探索で推論して振る舞いを切り替える？',
    features: 'Q3 特徴量（判断の手がかり）も機械がデータから学ぶ？',
  },
  en: {
    learns: 'Q1 Does it learn from data?',
    rules: 'Q2 Does it switch its behavior by reasoning with many rules or search?',
    features: 'Q3 Does the machine also learn the features (the clues for judging) from data?',
  },
  zh: {
    learns: 'Q1 它会从数据中学习吗？',
    rules: 'Q2 它会用大量规则或搜索进行推理来切换行为吗？',
    features: 'Q3 特征（判断的线索）也由机器从数据中学习吗？',
  },
} as const satisfies Record<Lang, { learns: string; rules: string; features: string }>;

// Answers that do not apply to a card (Q2 for one that learns, Q3 for one that does not) are written as false.
const card = (id: string, title: Text, text: Text, learns: boolean, rules: boolean, features: boolean, reason: Text): LevelCard =>
  ({ id, title, text, truth: { learns, rules, features }, reason });

export const LEVEL_CARDS: readonly LevelCard[] = [
  card('aircon',
    { ja: 'エアコン', en: 'Air conditioner', zh: '空调' },
    { ja: '室温が設定を超えたら冷房を入れる', en: 'Turns on cooling when the room gets warmer than the setting', zh: '室温超过设定值就打开冷气' },
    false, false, false,
    { ja: 'エアコンは、室温が設定を超えたら冷房を入れるという決まった規則で動くだけなのでレベル1です。',
      en: 'The air conditioner just runs on a fixed rule, turning on cooling when the room gets warmer than the setting, so it\'s Level 1.',
      zh: '空调只是按照“室温超过设定值就打开冷气”这条固定的规则运行，所以是等级 1。' }),
  card('washer',
    { ja: '洗濯機', en: 'Washing machine', zh: '洗衣机' },
    { ja: '洗濯物の重さで、決まった水量を選ぶ', en: 'Picks a set amount of water from the weight of the laundry', zh: '根据衣物的重量，选择固定的水量' },
    false, false, false,
    { ja: '洗濯機は、重さという決まった入力に決まった水量を返すだけなのでレベル1です。',
      en: 'The washing machine just returns a set amount of water for a fixed input, the weight, so it\'s Level 1.',
      zh: '洗衣机只是对重量这一固定的输入返回固定的水量，所以是等级 1。' }),
  card('diagnosis',
    { ja: '故障診断', en: 'Fault diagnosis', zh: '故障诊断' },
    { ja: '技術者から聞いた IF-THEN ルール数百本で、故障原因を推論する', en: 'Infers the cause of a fault with hundreds of IF-THEN rules gathered from engineers', zh: '用从技术人员那里收集的数百条 IF-THEN 规则，推理故障原因' },
    false, true, false,
    { ja: '故障診断は、技術者から聞いた数百本のルールで推論して答えを切り替えるエキスパートシステムなのでレベル2です。',
      en: 'Fault diagnosis is an expert system that reasons with hundreds of rules gathered from engineers and switches its answer, so it\'s Level 2.',
      zh: '故障诊断是用从技术人员那里收集的数百条规则进行推理、切换答案的专家系统，所以是等级 2。' }),
  card('spam-rules',
    { ja: '迷惑メール判定（規則）', en: 'Spam filter (rules)', zh: '垃圾邮件判断（规则）' },
    { ja: '件名の語についての規則を、人が多数書いた', en: 'People wrote many rules about words in the subject', zh: '由人编写了大量关于标题中词语的规则' },
    false, true, false,
    { ja: 'この迷惑メール判定は、人が書いた多数の規則で判断し、データからは学ばないのでレベル2です。',
      en: 'This spam filter judges by many rules people wrote and doesn\'t learn from data, so it\'s Level 2.',
      zh: '这个垃圾邮件判断依靠人编写的大量规则来判断，不从数据中学习，所以是等级 2。' }),
  card('spam-features',
    { ja: '迷惑メール判定（人が選んだ手がかり）', en: 'Spam filter (clues chosen by people)', zh: '垃圾邮件判断（人选定的线索）' },
    { ja: '人が選んだリンクの数と送信時刻から学ぶ', en: 'Learns from the number of links and the time sent, chosen by people', zh: '从人选定的链接数量和发送时间中学习' },
    true, false, false,
    { ja: 'この迷惑メール判定は、判断の規則はデータから学びますが、手がかり（リンクの数と送信時刻）は人が選んでいるのでレベル3です。',
      en: 'This spam filter learns its judging rules from data, but people chose the clues (the number of links and the time sent), so it\'s Level 3.',
      zh: '这个垃圾邮件判断的规则是从数据中学习的，但线索（链接数量和发送时间）是人选定的，所以是等级 3。' }),
  card('rent',
    { ja: '家賃予測', en: 'Rent prediction', zh: '房租预测' },
    { ja: '人が選んだ築年数・広さ・駅からの距離から学ぶ', en: 'Learns from building age, floor area and distance from the station, chosen by people', zh: '从人选定的房龄、面积、离车站的距离中学习' },
    true, false, false,
    { ja: '家賃予測は、人が選んだ特徴量（築年数・広さ・駅からの距離）から規則を学ぶのでレベル3です。',
      en: 'Rent prediction learns rules from features people chose (building age, floor area, distance from the station), so it\'s Level 3.',
      zh: '房租预测从人选定的特征（房龄、面积、离车站的距离）中学习规则，所以是等级 3。' }),
  card('spam-deep',
    { ja: '迷惑メール判定（本文から）', en: 'Spam filter (from the body text)', zh: '垃圾邮件判断（从正文）' },
    { ja: '本文の文字列から、特徴の取り出し方も学ぶ', en: 'Learns from the characters of the body text, including how to extract features', zh: '从正文的字符串中，连提取特征的方法也一起学习' },
    true, false, true,
    { ja: 'この迷惑メール判定は、本文の文字列から特徴の取り出し方まで学ぶのでレベル4です。',
      en: 'This spam filter learns from the characters of the body text, right down to how to extract features, so it\'s Level 4.',
      zh: '这个垃圾邮件判断从正文的字符串出发，连提取特征的方法也一起学习，所以是等级 4。' }),
  card('food',
    { ja: '料理の種類当て', en: 'Dish recognition', zh: '菜品识别' },
    { ja: '写真の画素から学ぶ', en: 'Learns from the pixels of photos', zh: '从照片的像素中学习' },
    true, false, true,
    { ja: '料理の種類当ては、写真の画素から特徴量そのものを学ぶのでレベル4です。',
      en: 'Dish recognition learns the features themselves from the pixels of photos, so it\'s Level 4.',
      zh: '菜品识别从照片的像素中学习特征本身，所以是等级 4。' }),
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

const MISMATCH = {
  ja: {
    q1Learns: 'Q1 が違います。このカードはデータから学びます。', q1NoLearn: 'Q1 が違います。このカードはデータから学びません。',
    q2Rules: 'Q2 が違います。このカードは多数のルールで推論して振る舞いを切り替えます。', q2Fixed: 'Q2 が違います。このカードは決まった入力に決まった動作を返すだけです。',
    q3Learns: 'Q3 が違います。このカードは特徴量もデータから学びます。', q3People: 'Q3 が違います。このカードの特徴量は人が選んでいます。',
  },
  en: {
    q1Learns: 'Q1 is wrong. This card learns from data.', q1NoLearn: 'Q1 is wrong. This card doesn\'t learn from data.',
    q2Rules: 'Q2 is wrong. This card switches its behavior by reasoning with many rules.', q2Fixed: 'Q2 is wrong. This card just returns a fixed action for a fixed input.',
    q3Learns: 'Q3 is wrong. This card learns the features from data too.', q3People: 'Q3 is wrong. This card\'s features are chosen by people.',
  },
  zh: {
    q1Learns: 'Q1 答错了。这张卡片会从数据中学习。', q1NoLearn: 'Q1 答错了。这张卡片不从数据中学习。',
    q2Rules: 'Q2 答错了。这张卡片用大量规则进行推理来切换行为。', q2Fixed: 'Q2 答错了。这张卡片只是对固定的输入返回固定的动作。',
    q3Learns: 'Q3 答错了。这张卡片连特征也从数据中学习。', q3People: 'Q3 答错了。这张卡片的特征是人选定的。',
  },
} satisfies Record<Lang, Record<'q1Learns' | 'q1NoLearn' | 'q2Rules' | 'q2Fixed' | 'q3Learns' | 'q3People', string>>;

// The first question answered differently from the card's truth, said in one line (null: the answers lead the right way).
export function firstMismatch(c: LevelCard, a: Answers, lang: Lang = 'ja'): string | null {
  const t = c.truth, m = MISMATCH[lang];
  if (a.learns !== t.learns) return t.learns ? m.q1Learns : m.q1NoLearn;
  if (!t.learns && !!a.rules !== t.rules) return t.rules ? m.q2Rules : m.q2Fixed;
  if (t.learns && !!a.features !== t.features) return t.features ? m.q3Learns : m.q3People;
  return null;
}
