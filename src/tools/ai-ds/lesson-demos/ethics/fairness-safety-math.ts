// The numbers behind ethics/fairness-safety's demos (./fairness-safety.tsx), apart so that the tests can check them
// (../../fairness-safety-demo.test.mjs).

import type { Lang } from '../lang';

// --- parity-ratio: pass rates, true positive rates and false positive rates of two groups -------------------------------

export interface Group { n: number; q: number; p: number; tp: number } // applicants, suited, passed, suited and passed
export type GroupKey = keyof Group;
export const GROUP_KEYS: readonly GroupKey[] = ['n', 'q', 'p', 'tp'];
const KEY_NAMES: Record<Lang, Record<GroupKey, string>> = {
  ja: { n: '応募者数', q: '職務に適した人数', p: '通過者数', tp: '適した人のうちの通過者数' },
  en: { n: 'applicants', q: 'people suited to the job', p: 'people who passed', tp: 'suited people who passed' },
  zh: { n: '应聘人数', q: '适合该职位的人数', p: '通过人数', tp: '适合者中的通过人数' },
};
export const KEY_NAME: Record<GroupKey, string> = KEY_NAMES.ja;
export const keyNames = (lang: Lang = 'ja'): Record<GroupKey, string> => KEY_NAMES[lang];
export const N_MIN = 10, N_MAX = 200;

// The range each count may take, given the others: tp between max(0, p − (n − q)) (the unsuited who passed cannot
// outnumber the unsuited) and min(q, p).
export function range(g: Group, key: GroupKey): [number, number] {
  if (key === 'n') return [N_MIN, N_MAX];
  if (key === 'q' || key === 'p') return [0, g.n];
  return [Math.max(0, g.p - (g.n - g.q)), Math.min(g.q, g.p)];
}

const clampTo = (x: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, Math.round(x)));

// The group after setting one count: the counts below it (n → q, p → tp) cut to their new ranges, with what was cut.
export function setCount(g: Group, key: GroupKey, value: number): { group: Group; cut: { key: GroupKey; from: number; to: number }[] } {
  const next = { ...g, [key]: clampTo(Number.isFinite(value) ? value : g[key], range(g, key)) };
  const cut: { key: GroupKey; from: number; to: number }[] = [];
  for (const k of GROUP_KEYS.slice(GROUP_KEYS.indexOf(key) + 1)) {
    const v = clampTo(next[k], range(next, k));
    if (v !== next[k]) { cut.push({ key: k, from: next[k], to: v }); next[k] = v; }
  }
  return { group: next, cut };
}

export const isValid = (g: Group) => GROUP_KEYS.every(k => { const [lo, hi] = range(g, k); return Number.isInteger(g[k]) && g[k] >= lo && g[k] <= hi; });

// null where the denominator is 0.
export interface Rates { pass: number | null; tpr: number | null; fpr: number | null }
export function rates(g: Group): Rates {
  return {
    pass: g.n > 0 ? g.p / g.n : null,
    tpr: g.q > 0 ? g.tp / g.q : null,
    fpr: g.n - g.q > 0 ? (g.p - g.tp) / (g.n - g.q) : null,
  };
}

// Each rate as the counts it is made of, [numerator, denominator], so that the screen can show "0.03（2/60）".
export type Fraction = [number, number];
export function rateFractions(g: Group): { pass: Fraction; tpr: Fraction; fpr: Fraction } {
  return { pass: [g.p, g.n], tpr: [g.tp, g.q], fpr: [g.p - g.tp, g.n - g.q] };
}

// B's rate over A's (null when either is undefined or A's is 0).
export const ratio = (a: number | null, b: number | null) => (a === null || b === null || a === 0 ? null : b / a);

// How close a ratio is to 1, from 0 (one of the rates is 0) to 1: min(r, 1/r).
export const closeness = (r: number) => (r <= 0 ? 0 : Math.min(r, 1 / r));

// The ratio as shown (two decimals, the same rounding as fmt), and the words for it: decided from the shown value, so
// that the same "0.80" always gets the same words (0.9 and 0.8 are the borders, both included).
export const shownRatio = (r: number) => Number(r.toFixed(2));
const RATIO_WORDS: Record<Lang, readonly [string, string, string]> = {
  ja: ['ほぼ1（そろっている）', '1からやや離れている', '1から大きく離れている'],
  en: ['about 1 (equal)', 'a little away from 1', 'far from 1'],
  zh: ['接近1（一致）', '与1稍有差距', '与1相差很远'],
};
export const ratioWords = (r: number, lang: Lang = 'ja') => {
  const c = closeness(shownRatio(r));
  const [near, some, far] = RATIO_WORDS[lang];
  return c >= 0.9 ? near : c >= 0.8 ? some : far;
};

export const START: { a: Group; b: Group } = { a: { n: 100, q: 40, p: 30, tp: 24 }, b: { n: 100, q: 40, p: 15, tp: 12 } };
export const PARITY_PRESETS: readonly { label: string; a: Group; b: Group }[] = [
  { label: '冒頭の例', ...START },
  { label: '通過率はそろっているが真陽性率が違う', a: { n: 100, q: 40, p: 30, tp: 28 }, b: { n: 100, q: 40, p: 30, tp: 14 } },
  { label: '基準率が違う', a: { n: 100, q: 50, p: 45, tp: 40 }, b: { n: 100, q: 20, p: 24, tp: 16 } },
];
// The presets' labels in each language, in PARITY_PRESETS's order.
const PRESET_LABELS: Record<Lang, readonly string[]> = {
  ja: PARITY_PRESETS.map(p => p.label),
  en: ['The opening example', 'Equal pass rates, different true positive rates', 'Different base rates'],
  zh: ['开头的例子', '通过率一致，但真阳性率不同', '基础率不同'],
};
export const presetLabel = (i: number, lang: Lang = 'ja') => PRESET_LABELS[lang][i];

// --- attack-match: attacks on AI and what they aim at -------------------------------------------------------------------

export interface Attack { id: string; name: string; stage: '学習時' | '推論時'; aims: string; defense: string }
export const ATTACKS: readonly Attack[] = [
  { id: 'adversarial', name: '敵対的サンプル（回避攻撃）', stage: '推論時', aims: '推論時の入力に小さな細工をして、誤分類させるもの', defense: '敵対的学習' },
  { id: 'poisoning', name: 'データポイズニング', stage: '学習時', aims: '学習データに細工したデータを混ぜて、学習後の振る舞いを変えるもの', defense: 'データの出所の検証' },
  { id: 'extraction', name: 'モデル抽出攻撃', stage: '推論時', aims: '大量の問い合わせの出力から、そっくりのモデルを作るもの', defense: '問い合わせ回数の制限' },
  { id: 'membership', name: 'メンバーシップ推論攻撃', stage: '推論時', aims: '特定のデータが学習に使われたかを推定するもの', defense: '差分プライバシー・出力する情報の削減・問い合わせ回数の制限' },
  { id: 'inversion', name: 'モデル反転攻撃', stage: '推論時', aims: '出力から学習データの特徴を推定するもの', defense: '差分プライバシー・出力する情報の削減・問い合わせ回数の制限' },
];
export const SCENES: readonly { id: string; text: string; answer: string }[] = [
  { id: 's1', text: '標識に小さなシールを貼ると、別の標識と誤認識する', answer: 'adversarial' },
  { id: 's2', text: '公開データに細工したデータを混ぜて、学習後の振る舞いを変える', answer: 'poisoning' },
  { id: 's3', text: 'API に大量の入力を送り、出力からそっくりのモデルを作る', answer: 'extraction' },
  { id: 's4', text: 'ある人のデータを入力して、確信度の高さから、その人が学習データに含まれていたかを推定する', answer: 'membership' },
  { id: 's5', text: '出力から学習データの特徴を推定する', answer: 'inversion' },
];
// The order the attack names are shown in, apart from ATTACKS (whose order the summary table keeps), so that the name
// beside each scene is not its answer.
export const ATTACK_ORDER: readonly string[] = ['extraction', 'inversion', 'membership', 'poisoning', 'adversarial'];
export const attackById = (id: string) => ATTACKS.find(a => a.id === id)!;

// The attacks' and scenes' words in English and Chinese (Japanese: ATTACKS and SCENES themselves), by id.
type AttackWords = { name: string; stage: string; aims: string; defense: string };
const ATTACK_WORDS: Record<Exclude<Lang, 'ja'>, Record<string, AttackWords>> = {
  en: {
    adversarial: { name: 'Adversarial example (evasion attack)', stage: 'inference', aims: 'one that makes a small change to the input at inference time to cause misclassification', defense: 'adversarial training' },
    poisoning: { name: 'Data poisoning', stage: 'training', aims: 'one that mixes doctored data into the training data to change the behavior after training', defense: 'verifying where the data comes from' },
    extraction: { name: 'Model extraction attack', stage: 'inference', aims: 'one that builds a look-alike model from the outputs of a huge number of queries', defense: 'limiting the number of queries' },
    membership: { name: 'Membership inference attack', stage: 'inference', aims: 'one that infers whether particular data was used in training', defense: 'differential privacy, reducing the information output, limiting the number of queries' },
    inversion: { name: 'Model inversion attack', stage: 'inference', aims: 'one that infers features of the training data from the outputs', defense: 'differential privacy, reducing the information output, limiting the number of queries' },
  },
  zh: {
    adversarial: { name: '对抗样本（规避攻击）', stage: '推理时', aims: '在推理时的输入上做微小的手脚，使模型误分类的攻击', defense: '对抗训练' },
    poisoning: { name: '数据投毒', stage: '训练时', aims: '在训练数据中混入做了手脚的数据，改变训练后行为的攻击', defense: '核实数据的来源' },
    extraction: { name: '模型提取攻击', stage: '推理时', aims: '根据大量查询的输出，做出一个几乎一样的模型的攻击', defense: '限制查询次数' },
    membership: { name: '成员推理攻击', stage: '推理时', aims: '推断某条数据是否被用于训练的攻击', defense: '差分隐私、减少输出的信息、限制查询次数' },
    inversion: { name: '模型反演攻击', stage: '推理时', aims: '从输出推断训练数据特征的攻击', defense: '差分隐私、减少输出的信息、限制查询次数' },
  },
};
export function attackText(id: string, lang: Lang = 'ja'): AttackWords {
  if (lang === 'ja') { const { name, stage, aims, defense } = attackById(id); return { name, stage, aims, defense }; }
  return ATTACK_WORDS[lang][id];
}
const SCENE_WORDS: Record<Exclude<Lang, 'ja'>, Record<string, string>> = {
  en: {
    s1: 'Putting a small sticker on a road sign makes it recognized as a different sign',
    s2: 'Mixing doctored data into public data to change the behavior after training',
    s3: 'Sending a huge number of inputs to an API and building a look-alike model from the outputs',
    s4: 'Entering a person\'s data and inferring from how high the confidence is whether that person was in the training data',
    s5: 'Inferring features of the training data from the outputs',
  },
  zh: {
    s1: '在交通标志上贴一张小贴纸，它就被误认成别的标志',
    s2: '在公开数据中混入做了手脚的数据，改变训练后的行为',
    s3: '向 API 发送大量输入，根据输出做出一个几乎一样的模型',
    s4: '输入某个人的数据，根据置信度的高低，推断这个人是否包含在训练数据中',
    s5: '从输出推断训练数据的特征',
  },
};
export const sceneText = (id: string, lang: Lang = 'ja') => (lang === 'ja' ? SCENES.find(s => s.id === id)!.text : SCENE_WORDS[lang][id]);
export const isMatch = (scene: string, attack: string) => SCENES.find(s => s.id === scene)?.answer === attack;
