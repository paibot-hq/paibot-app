import type { EnglishItemContent, EnglishQuestion } from './types.ts';

// [marked] parts of a text: the pieces in turn, and the text without the brackets (read aloud, compared, listed).
export const markedParts = (text: string): { text: string; marked: boolean }[] =>
  text.split(/(\[[^\]]*\])/).filter(Boolean).map(part => part.startsWith('[') && part.endsWith(']') ? { text: part.slice(1, -1), marked: true } : { text: part, marked: false });
export const plain = (text: string) => text.replace(/[[\]]/g, '');

export const BLANK = '___';
export const fillBlank = (text: string, answer: string) => text.replace(BLANK, answer);

// The sentence a question ends on, in English, shown and read aloud once it is answered.
export function solvedLines(question: EnglishQuestion): { who?: string; en: string; ja: string }[] {
  switch (question.type) {
    case 'fill': return [{ en: fillBlank(question.en, question.answer), ja: question.ja }];
    case 'reply': return question.lines.map(line => ({ ...line, en: fillBlank(line.en, question.answer) }));
    case 'order': return [{ en: question.answers[0] + question.end, ja: question.ja }];
    case 'listen': return [{ en: question.say.join(' '), ja: question.ja }];
    case 'read': return [];
  }
}

export const isRightOrder = (picked: readonly string[], answers: readonly string[]) => {
  const said = picked.join(' ').toLowerCase();
  return answers.some(answer => answer.toLowerCase() === said);
};

// The order the words are first shown in: the same on the server and in the browser, and not an answer.
export function shuffledTokens(tokens: readonly string[], answers: readonly string[]): string[] {
  const order = [...tokens].sort((a, b) => hash(a) - hash(b) || a.localeCompare(b));
  for (let turn = 0; turn < order.length && isRightOrder(order, answers); turn++) order.push(order.shift()!);
  return order;
}
const hash = (text: string) => { let h = 7; for (const char of text) h = (h * 31 + char.codePointAt(0)!) % 9973; return h; };

export const itemMinutes = (content: EnglishItemContent) =>
  Math.max(5, Math.round((content.steps.length * 60 + (content.words?.length ?? 0) * 8 + (content.passage?.lines.length ?? 0) * 12 + content.drill.length * 15 + content.quiz.length * 25) / 60));
