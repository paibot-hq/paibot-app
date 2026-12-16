// The rules behind ethics/intellectual-property's stage-check (./intellectual-property.tsx), apart so that the tests can
// check them (../../intellectual-property-demo.test.mjs).

export type Tone = 'ok' | 'warn' | 'check';
export interface Verdict { rule: string; text: string; ground: string; tone: Tone }

// --- learning -----------------------------------------------------------------------------------------------------------

export interface LearningChoice { analysis: boolean; mimic: boolean; database: boolean }
export const LEARNING_START: LearningChoice = { analysis: true, mimic: false, database: false };

// The conclusions for the learning stage, the one that decides first (more than one may apply).
export function learningVerdicts(c: LearningChoice): Verdict[] {
  if (!c.analysis) {
    return [{ rule: 'enjoy', tone: 'warn',
      text: '享受目的の利用なので第30条の4の対象外。RAG で記事の表現を出す場合などは第47条の5の軽微な利用の範囲かを確認',
      ground: '第30条の4は、著作物に表現された思想・感情を享受することを目的としない利用だけが対象。第47条の5は、情報の検索・解析の結果を示すのに付随する軽微な利用を認める規定。' }];
  }
  const out: Verdict[] = [];
  if (c.mimic) {
    out.push({ rule: 'mixed', tone: 'warn', text: '第30条の4は使えない（享受の目的が併存）',
      ground: '文化庁の考え方：特定のクリエイターの作品だけで追加学習し、その創作的表現をそのまま出力させる狙いがある場合は、享受の目的が併存するとされる。' });
  }
  if (c.database) {
    out.push({ rule: 'harm', tone: 'warn', text: '第30条の4の対象外（著作権者の利益を不当に害する）',
      ground: '第30条の4ただし書：情報解析用に販売されているデータベースの著作物を無断で複製することは、著作権者の利益を不当に害する例とされる。' });
  }
  if (out.length === 0) {
    out.push({ rule: 'ok', tone: 'ok', text: '原則として許諾不要（第30条の4）',
      ground: '第30条の4：情報解析のように思想・感情を享受しない利用は、必要と認められる限度で、著作権者の許諾なく行える。' });
  }
  return out;
}

// --- publishing or selling what was generated ---------------------------------------------------------------------------

export type Similarity = 'expression' | 'style' | 'none';
export type InData = 'yes' | 'no' | 'unknown';
export interface OutputChoice { similarity: Similarity; knew: boolean; inData: InData }
export const OUTPUT_START: OutputChoice = { similarity: 'expression', knew: false, inData: 'yes' };

// (a)–(f): every one of the 3 × 2 × 3 choices falls under exactly one.
export function outputVerdict(c: OutputChoice): Verdict {
  if (c.similarity === 'none') {
    return { rule: 'a', tone: 'ok', text: '類似性が認められず、侵害にはならない',
      ground: '類似性：既存の作品の表現上の本質的な特徴を直接感じ取れなければ、複製・翻案に当たらない。' };
  }
  if (c.similarity === 'style') {
    return { rule: 'b', tone: 'ok', text: '作風・画風はアイデアで、共通するだけでは侵害にならない',
      ground: '著作権法が保護するのは具体的な表現で、作風・画風のようなアイデアは保護の対象外。' };
  }
  if (c.knew) {
    return { rule: 'c', tone: 'warn', text: '侵害のおそれが高い（類似性・依拠性あり）',
      ground: '既存の作品を知っていて、それに表現の本質的な特徴が似たものを作れば、類似性と依拠性がそろう。' };
  }
  if (c.inData === 'yes') {
    return { rule: 'd', tone: 'warn', text: '侵害のおそれが高い（類似性あり、依拠性が推認される）',
      ground: '文化庁「AIと著作権に関する考え方について」：利用者が知らなくても、既存の作品が学習データに含まれていれば、通常、依拠性が推認される。' };
  }
  if (c.inData === 'no') {
    return { rule: 'e', tone: 'check', text: '依拠性がなく、偶然似ただけなら侵害にはならない（ただし似ていること自体は争いの種になる）',
      ground: '既存の作品をもとにしていない独自の創作は、偶然似ても侵害にならない。ただし似ている以上、争いになったときに依拠していないことを説明できるようにしておきたい。' };
  }
  return { rule: 'f', tone: 'check', text: '依拠性の有無を確認（学習データに含まれていたかを調べる）',
    ground: '学習データに含まれていたかどうかで、依拠性の判断が変わる（含まれていれば、通常、推認される）。' };
}
