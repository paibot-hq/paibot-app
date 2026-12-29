import { ENGLISH_STEPS } from './catalog';
import { itemMinutes } from './text';
import type { EnglishDrill, EnglishItemContent, EnglishQuestion } from './types';

// The items, bundled with the server: a page is sent only its own (./data/<step>/<item>.json). One that nobody but its writer has
// read yet (no reviewedAt) is not there.
const files = import.meta.glob<EnglishItemContent>('./data/*/*.json', { eager: true, import: 'default' });

export function getEnglishItem(step: string, item: string): EnglishItemContent | null {
  const content = files[`./data/${step}/${item}.json`];
  return content?.reviewedAt ? content : null;
}

// The items of a step that can be opened, with how long each takes.
export const readyItems = (step: string): { id: string; minutes: number }[] =>
  (ENGLISH_STEPS.find(entry => entry.id === step)?.items ?? []).flatMap(({ id }) => {
    const content = getEnglishItem(step, id);
    return content ? [{ id, minutes: itemMinutes(content) }] : [];
  });

// まぜこぜ: cards or questions from every item of a step, drawn anew on each visit. Questions on a passage stay with it.
export const MIX_SIZE = 10;
export type Sourced<T> = T & { source: string };
export function mixedDrill(step: string): Sourced<EnglishDrill>[] {
  return draw(readyItems(step).flatMap(({ id }) => getEnglishItem(step, id)!.drill.map(card => ({ ...card, source: id }))));
}
export function mixedQuiz(step: string): Sourced<EnglishQuestion>[] {
  return draw(readyItems(step).flatMap(({ id }) => {
    const content = getEnglishItem(step, id)!;
    return content.quiz.filter(question => question.type !== 'read' && !(content.passage && question.type === 'reply')).map(question => ({ ...question, source: id }));
  }));
}
function draw<T>(from: T[]): T[] {
  for (let at = 0; at < Math.min(MIX_SIZE, from.length); at++) {
    const pick = at + Math.floor(Math.random() * (from.length - at));
    [from[at], from[pick]] = [from[pick], from[at]];
  }
  return from.slice(0, MIX_SIZE);
}
