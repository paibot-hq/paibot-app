// The rules behind ethics/intellectual-property's stage-check (./intellectual-property.tsx), apart so that the tests can
// check them (../../intellectual-property-demo.test.mjs).

import type { Lang } from '../lang';

export type Tone = 'ok' | 'warn' | 'check';
type Rule = 'enjoy' | 'mixed' | 'harm' | 'ok' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f';
export interface Verdict { rule: string; text: string; ground: string; tone: Tone }

// The words of each conclusion and its ground, by rule.
const WORDS: Record<Lang, Record<Rule, { text: string; ground: string }>> = {
  ja: {
    enjoy: { text: '享受目的の利用なので第30条の4の対象外。RAG で記事の表現を出す場合などは第47条の5の軽微な利用の範囲かを確認',
      ground: '第30条の4は、著作物に表現された思想・感情を享受することを目的としない利用だけが対象。第47条の5は、情報の検索・解析の結果を示すのに付随する軽微な利用を認める規定。' },
    mixed: { text: '第30条の4は使えない（享受の目的が併存）',
      ground: '文化庁の考え方：特定のクリエイターの作品だけで追加学習し、その創作的表現をそのまま出力させる狙いがある場合は、享受の目的が併存するとされる。' },
    harm: { text: '第30条の4の対象外（著作権者の利益を不当に害する）',
      ground: '第30条の4ただし書：情報解析用に販売されているデータベースの著作物を無断で複製することは、著作権者の利益を不当に害する例とされる。' },
    ok: { text: '原則として許諾不要（第30条の4）',
      ground: '第30条の4：情報解析のように思想・感情を享受しない利用は、必要と認められる限度で、著作権者の許諾なく行える。' },
    a: { text: '類似性が認められず、侵害にはならない',
      ground: '類似性：既存の作品の表現上の本質的な特徴を直接感じ取れなければ、複製・翻案に当たらない。' },
    b: { text: '作風・画風はアイデアで、共通するだけでは侵害にならない',
      ground: '著作権法が保護するのは具体的な表現で、作風・画風のようなアイデアは保護の対象外。' },
    c: { text: '侵害のおそれが高い（類似性・依拠性あり）',
      ground: '既存の作品を知っていて、それに表現の本質的な特徴が似たものを作れば、類似性と依拠性がそろう。' },
    d: { text: '侵害のおそれが高い（類似性あり、依拠性が推認される）',
      ground: '文化庁「AIと著作権に関する考え方について」：利用者が知らなくても、既存の作品が学習データに含まれていれば、通常、依拠性が推認される。' },
    e: { text: '依拠性がなく、偶然似ただけなら侵害にはならない（ただし似ていること自体は争いの種になる）',
      ground: '既存の作品をもとにしていない独自の創作は、偶然似ても侵害にならない。ただし似ている以上、争いになったときに依拠していないことを説明できるようにしておきたい。' },
    f: { text: '依拠性の有無を確認（学習データに含まれていたかを調べる）',
      ground: '学習データに含まれていたかどうかで、依拠性の判断が変わる（含まれていれば、通常、推認される）。' },
  },
  en: {
    enjoy: { text: 'A use for enjoyment, so Article 30-4 does not apply. When RAG outputs an article\'s expression, for example, check whether it is within the minor use of Article 47-5',
      ground: 'Article 30-4 covers only uses not aimed at enjoying the thoughts or sentiments expressed in a work. Article 47-5 allows minor uses incidental to showing the results of information retrieval or analysis.' },
    mixed: { text: 'Article 30-4 can\'t be used (a purpose of enjoyment coexists)',
      ground: 'The Agency for Cultural Affairs\' view: when the aim is to additionally train only on a particular creator\'s works and have the model output their creative expression as is, a purpose of enjoyment is said to coexist.' },
    harm: { text: 'Outside Article 30-4 (unreasonably harms the copyright holder\'s interests)',
      ground: 'Proviso of Article 30-4: copying without permission works in a database sold for data analysis is given as an example of unreasonably harming the copyright holder\'s interests.' },
    ok: { text: 'As a rule, no permission needed (Article 30-4)',
      ground: 'Article 30-4: uses that do not enjoy the thoughts or sentiments, such as data analysis, may be made without the copyright holder\'s permission, to the extent deemed necessary.' },
    a: { text: 'No similarity, so it is not infringement',
      ground: 'Similarity: if the essential features of an existing work\'s expression cannot be directly perceived, it is neither a reproduction nor an adaptation.' },
    b: { text: 'A style or manner of painting is an idea; merely sharing it is not infringement',
      ground: 'The Copyright Act protects concrete expression; ideas such as a style or manner of painting are not protected.' },
    c: { text: 'High risk of infringement (similarity and reliance)',
      ground: 'If you knew the existing work and made something similar in the essential features of its expression, both similarity and reliance are present.' },
    d: { text: 'High risk of infringement (similarity; reliance is presumed)',
      ground: 'Agency for Cultural Affairs, "General Understanding on AI and Copyright in Japan": even if the user did not know it, if the existing work was in the training data, reliance is normally presumed.' },
    e: { text: 'With no reliance, a chance resemblance is not infringement (but the resemblance itself can lead to disputes)',
      ground: 'An original creation not based on an existing work is not infringement even if it happens to resemble it. But since it does resemble it, you want to be able to explain that you didn\'t rely on it if a dispute arises.' },
    f: { text: 'Check whether there is reliance (find out whether it was in the training data)',
      ground: 'Whether it was in the training data changes the judgment on reliance (if it was, reliance is normally presumed).' },
  },
  zh: {
    enjoy: { text: '属于以享受为目的的利用，不适用第30条之4。像 RAG 输出文章的表达等情况，要确认是否属于第47条之5的轻微利用范围',
      ground: '第30条之4只适用于不以享受作品中所表达的思想或情感为目的的利用。第47条之5是允许在展示信息检索、解析结果时附带进行轻微利用的规定。' },
    mixed: { text: '不能适用第30条之4（同时存在享受目的）',
      ground: '文化厅的思考方式：只用某位创作者的作品做追加训练，目的是让模型原样输出其独创性表达时，被认为同时存在享受目的。' },
    harm: { text: '不适用第30条之4（不当损害著作权人的利益）',
      ground: '第30条之4但书：未经许可复制专门为信息解析而出售的数据库作品，被视为不当损害著作权人利益的例子。' },
    ok: { text: '原则上无需许可（第30条之4）',
      ground: '第30条之4：像信息解析这样不享受思想或情感的利用，在被认为必要的限度内，可以不经著作权人许可进行。' },
    a: { text: '不具有类似性，不构成侵权',
      ground: '类似性：如果不能直接感受到已有作品表达上的本质特征，就不属于复制或改编。' },
    b: { text: '作风、画风属于创意，仅仅相同并不构成侵权',
      ground: '著作权法保护的是具体的表达，作风、画风这样的创意不在保护范围内。' },
    c: { text: '侵权的可能性很高（具有类似性和依据性）',
      ground: '如果知道已有作品，又做出了表达的本质特征与之相似的东西，类似性和依据性就都具备了。' },
    d: { text: '侵权的可能性很高（具有类似性，推定存在依据性）',
      ground: '文化厅《关于 AI 与著作权的思考方式》：即使使用者不知道，只要已有作品包含在训练数据中，通常就会推定存在依据性。' },
    e: { text: '没有依据性，只是偶然相似的话，不构成侵权（但相似本身会成为争议的起因）',
      ground: '不以已有作品为基础的独立创作，即使偶然相似也不构成侵权。不过既然相似，最好能在发生争议时说明自己没有依据它。' },
    f: { text: '确认有无依据性（调查它是否包含在训练数据中）',
      ground: '是否包含在训练数据中，会改变对依据性的判断（如果包含，通常会推定存在依据性）。' },
  },
};

// --- learning -----------------------------------------------------------------------------------------------------------

export interface LearningChoice { analysis: boolean; mimic: boolean; database: boolean }
export const LEARNING_START: LearningChoice = { analysis: true, mimic: false, database: false };

// The conclusions for the learning stage, the one that decides first (more than one may apply).
export function learningVerdicts(c: LearningChoice, lang: Lang = 'ja'): Verdict[] {
  const w = WORDS[lang];
  if (!c.analysis) {
    return [{ rule: 'enjoy', tone: 'warn', ...w.enjoy }];
  }
  const out: Verdict[] = [];
  if (c.mimic) {
    out.push({ rule: 'mixed', tone: 'warn', ...w.mixed });
  }
  if (c.database) {
    out.push({ rule: 'harm', tone: 'warn', ...w.harm });
  }
  if (out.length === 0) {
    out.push({ rule: 'ok', tone: 'ok', ...w.ok });
  }
  return out;
}

// --- publishing or selling what was generated ---------------------------------------------------------------------------

export type Similarity = 'expression' | 'style' | 'none';
export type InData = 'yes' | 'no' | 'unknown';
export interface OutputChoice { similarity: Similarity; knew: boolean; inData: InData }
export const OUTPUT_START: OutputChoice = { similarity: 'expression', knew: false, inData: 'yes' };

// (a)–(f): every one of the 3 × 2 × 3 choices falls under exactly one.
export function outputVerdict(c: OutputChoice, lang: Lang = 'ja'): Verdict {
  const w = WORDS[lang];
  if (c.similarity === 'none') {
    return { rule: 'a', tone: 'ok', ...w.a };
  }
  if (c.similarity === 'style') {
    return { rule: 'b', tone: 'ok', ...w.b };
  }
  if (c.knew) {
    return { rule: 'c', tone: 'warn', ...w.c };
  }
  if (c.inData === 'yes') {
    return { rule: 'd', tone: 'warn', ...w.d };
  }
  if (c.inData === 'no') {
    return { rule: 'e', tone: 'check', ...w.e };
  }
  return { rule: 'f', tone: 'check', ...w.f };
}
