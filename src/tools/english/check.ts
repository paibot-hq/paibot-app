import type { EnglishItemKind } from './catalog.ts';
import { BLANK, isRightOrder, plain } from './text.ts';
import type { EnglishItemContent, EnglishQuestion } from './types.ts';

// What a machine can check of an item (run by english.test.mjs and, while writing, scripts/english-review.mjs): the shape, the
// blanks, one answer among the choices, a note on every other choice, an order that uses every word. Whether the English is
// natural and the answer the only one is the reviewer's to say (docs/plans/english.md).
const ASCII = /^[\x20-\x7e£€é°]*$/;
const END = /[.!?]["']?$/;

export function contentProblems(content: EnglishItemContent, kind: EnglishItemKind): string[] {
  const out: string[] = [];
  const need = (ok: unknown, message: string) => { if (!ok) out.push(message); };
  const english = (text: string, at: string) => {
    need(ASCII.test(text), `${at}: not plain English text: ${text}`);
    need((text.match(/\[/g)?.length ?? 0) === (text.match(/\]/g)?.length ?? 0), `${at}: unbalanced brackets`);
  };
  const sentence = (text: string, at: string) => { english(text, at); need(END.test(plain(text)), `${at}: no end mark: ${text}`); };

  need(content.hook?.title && content.hook.lead?.length > 0 && content.hook.lead.length <= 3, 'hook: a title and 1-3 paragraphs');
  const steps = kind === 'grammar' ? [3, 4] : [1, 4];
  need(content.steps?.length >= steps[0] && content.steps.length <= steps[1], `steps: ${steps[0]}-${steps[1]}`);
  content.steps?.forEach((step, n) => {
    const at = `step ${n + 1}`;
    need(step.heading && step.paragraphs?.length > 0 && step.paragraphs.length <= 3, `${at}: a heading and 1-3 paragraphs`);
    if (step.compare) {
      need(step.compare.variants.length >= 2 && step.compare.variants.length <= 6, `${at}: 2-6 variants`);
      need(new Set(step.compare.variants.map(v => v.label)).size === step.compare.variants.length, `${at}: labels repeat`);
      for (const v of step.compare.variants) {
        need(v.label && v.en && v.ja, `${at}: a variant without label, en or ja`);
        sentence(v.en, `${at} ${v.label}`);
        need(!v.odd || v.note, `${at} ${v.label}: an odd form says how it sounds`);
      }
    }
    const { quick } = step;
    need(quick?.q && quick.why, `${at}: quick check`);
    need(quick?.choices?.length >= 2 && quick.choices.length <= 4 && new Set(quick.choices).size === quick.choices.length, `${at}: 2-4 different choices`);
    need(quick?.choices?.filter(choice => choice === quick.answer).length === 1, `${at}: the answer is one of the choices`);
  });
  if (kind === 'grammar') need(content.steps?.filter(step => step.compare).length >= 2, 'steps: at least two with a comparison');

  if (kind === 'words') need((content.words?.length ?? 0) >= 16 && content.words!.length <= 40, "words: 16-40");
  content.words?.forEach(word => {
    english(word.en, `word ${word.en}`);
    need(word.ja && word.exJa, `word ${word.en}: ja and exJa`);
    sentence(word.ex, `word ${word.en}`);
  });
  if (content.words) need(new Set(content.words.map(word => word.en)).size === content.words.length, 'words repeat');
  if (kind === 'read') need(content.passage && content.passage.lines.length >= 5, 'read: a passage of 5 lines or more');
  content.passage?.lines.forEach((line, n) => { english(line.en, `passage ${n + 1}`); need(line.ja, `passage ${n + 1}: ja`); });
  if (kind === 'write') need(content.writing && content.writing.model.length >= 3 && content.writing.checks.length >= 3, 'write: a task, a model and checks');
  for (const line of [...content.writing?.model ?? [], ...content.writing?.frame ?? [], ...content.writing?.prompt ?? []]) { english(line.en, 'writing'); need(line.ja, 'writing: ja'); }

  need(content.drill?.length >= 8 && content.drill.length <= 14, 'drill: 8-14');
  content.drill?.forEach((card, n) => {
    const at = `drill ${n + 1}`;
    need(card.ja, `${at}: ja`);
    sentence(card.en, at);
    card.alt?.forEach(alt => sentence(alt, at));
    need(new Set([card.en, ...card.alt ?? []]).size === 1 + (card.alt?.length ?? 0), `${at}: an answer twice`);
  });
  need(new Set(content.drill?.map(card => card.ja)).size === content.drill?.length, 'drill: ja repeats');

  need(content.quiz?.length >= 8 && content.quiz.length <= 12, 'quiz: 8-12');
  content.quiz?.forEach((question, n) => questionProblems(question, `quiz ${n + 1}`, need, english));
  const places = content.quiz?.flatMap(q => q.type === 'order' ? [] : [q.choices.findIndex(choice => choice.text === q.answer)]) ?? [];
  for (const place of [0, 1, 2, 3]) need(places.filter(at => at === place).length <= Math.ceil(places.length / 2), `quiz: too many answers in place ${place + 1}`);
  need(content.summary?.length === 3, 'summary: three lines');
  return out;
}

function questionProblems(question: EnglishQuestion, at: string, need: (ok: unknown, message: string) => void, english: (text: string, at: string) => void) {
  const blanks = (text: string) => text.split(BLANK).length - 1;
  need(question.why, `${at}: why`);
  if (question.type === 'order') {
    const words = (text: string) => text.toLowerCase().split(' ').sort().join(' ');
    need(question.ja && question.tokens.length >= 4 && question.tokens.length <= 8, `${at}: ja and 4-8 words`);
    need(question.answers.length > 0, `${at}: answers`);
    need(['.', '?', '!'].includes(question.end), `${at}: end`);
    for (const answer of question.answers) {
      english(answer, at);
      need(words(answer) === words(question.tokens.join(' ')), `${at}: the answer does not use the words given: ${answer}`);
      need(!/[.!?]$/.test(answer), `${at}: leave out the end mark`);
    }
    need(!isRightOrder(question.tokens, question.answers), `${at}: the words are given in the right order`);
    return;
  }
  const { choices, answer } = question;
  const count = question.type === 'listen' ? [3, 4] : [4, 4];
  need(choices.length >= count[0] && choices.length <= count[1] && new Set(choices.map(choice => choice.text)).size === choices.length, `${at}: ${count[0]}-${count[1]} different choices`);
  need(choices.filter(choice => choice.text === answer).length === 1, `${at}: the answer is one of the choices`);
  for (const choice of choices) {
    if (choice.text === answer) need(!choice.note, `${at}: the answer has no note (use why)`);
    else need(choice.note, `${at}: ${choice.text} has no note`);
  }
  if (question.type === 'fill') { english(question.en, at); need(blanks(question.en) === 1 && question.ja, `${at}: one blank and ja`); }
  if (question.type === 'reply') {
    need(question.lines.reduce((sum, line) => sum + blanks(line.en), 0) === 1, `${at}: one blank`);
    for (const line of question.lines) { english(line.en, at); need(line.who && line.ja, `${at}: who and ja`); }
  }
  if (question.type === 'listen') { question.say.forEach(line => english(line, at)); need(question.say.length > 0 && question.q && question.ja, `${at}: say, q and ja`); }
  if (question.type === 'read') { english(question.q, at); need(question.qJa, `${at}: qJa`); }
}
