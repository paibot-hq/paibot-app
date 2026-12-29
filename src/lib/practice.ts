// Practice books (/ai-ds, /cs): four-choice problem sets organised unit → learning item → practice set, as math, over the
// scope of some exams and curricula. Each book is a tool folder (src/tools/<slug>/) with its catalog, its problem banks
// (data/<unit>.json, bundled with the page, no database) and its lessons (lessons.json); the pages and these helpers are shared
// (components/practice/). Names live under App.<book> in messages/*.json, what every book says the same under App.practice.

export interface PracticeSet { id: string }
export interface PracticeItem<E extends string = string> { id: string; exams: readonly E[]; check: string; sets: readonly PracticeSet[] }
export interface PracticeUnit<E extends string = string> { id: string; items: readonly PracticeItem<E>[] }

// What the shared pages need to know of a book.
export interface PracticeBook<E extends string = string> {
  // The book's path ('/ai-ds') and the key of its messages under App ('aiDs').
  base: string;
  messages: string;
  exams: readonly E[];
  catalog: readonly PracticeUnit<E>[];
  // Whether the book has tests (<base>/test), as math has: problems drawn at random from every item or from one exam's.
  tests?: boolean;
}

// What running text cannot hold: a program (or SQL, a command's output, ...) in a monospaced box, pseudocode with its line numbers,
// or a table of texts ($...$ TeX allowed in a cell; `head`: the first row is the heading). Drawn by components/practice/blocks.tsx.
export type PracticeBlock =
  | { code: string; lang: string; caption?: string }
  | { table: string[][]; head?: boolean; caption?: string };

// A problem as a bank keeps it: a question with four choices in Japanese, $...$ marking TeX. A calculation carries `check`,
// which the book's verifier recomputes (its form is the verifier's: scripts/verify_ds.py, verify_cs.py); only `published` problems (checked, then passed by a blind review) are served.
export interface PracticeProblem {
  id: string;
  item: string;
  setId: string;
  position: number;
  tier: 1 | 2 | 3;
  published: boolean;
  reviewedAt?: string;
  question: string;
  blocks?: PracticeBlock[];
  choices: [string, string, string, string];
  answerIndex: number;
  explanation: string;
  check?: Record<string, unknown>;
}
export interface PracticeQuestion { id: string; tier: number; question: string; blocks?: PracticeBlock[]; choices: string[]; answerIndex: number; explanation: string }
export interface PracticeTestProblem { unit: string; item: string; question: PracticeQuestion }

// The textbook text of an item page, in two layers (Japanese for the books; math has it in ja, en and zh). つかむ: a hook (a concrete question), then 3-7 steps of one idea
// each, each with a quick check and at most one demo. きっちり: the precise definitions, conditions and formulas, a section per
// topic (heavy derivations and what goes beyond the scope folded away), then 2-3 worked examples and a three-line summary. Text
// is plain with $...$ TeX; display formulas are TeX without $. A lesson without reviewedAt has not passed review and is not shown.
export interface PracticeLessonHook { title: string; lead: string[] }
// A quick check: choices to tap (the answer is one of them), or null for a short typed answer (a number).
export interface PracticeLessonQuick { q: string; choices: string[] | null; answer: string; why: string }
// A demo: "site:<unit>/<item>" names the book's existing demo of that item, "<unit>/<item>:<name>" one of the lesson's own
// (see the book's lesson demos). `spec` says what it shows, for whoever implements it; the page does not need it.
export interface PracticeLessonDemo { id: string; spec?: string }
// A static figure, for a book that has them (math: lib/math-lessons.ts LessonFigure, a shape or a graph, with its caption in
// the lesson's language). The shared page only places it, and the book's renderFigure draws it: in a step after the first
// paragraph (before the demo), in a formal section after the formulas, in an example under the question.
export type PracticeLessonFigure = { caption: string } & Record<string, unknown>;
export interface PracticeLessonStep {
  heading: string; paragraphs: string[]; blocks?: PracticeBlock[]; figures?: PracticeLessonFigure[]; demo: PracticeLessonDemo | null; quick: PracticeLessonQuick;
}
export type PracticeLessonFold = 'derivation' | 'advanced';
// `back` marks a section whose first paragraph ties it to the つかむ layer ("さっきの…は、正確には…"). A lesson in Japanese can
// leave it out (the page sees "さっき"); a translated one carries it, since the words differ.
export interface PracticeLessonFormal {
  heading: string; fold: PracticeLessonFold | null; paragraphs: string[]; formulas?: string[]; blocks?: PracticeBlock[]; after?: string[];
  figures?: PracticeLessonFigure[]; back?: boolean;
}
export interface PracticeLessonExample {
  prompt: string; blocks?: PracticeBlock[]; steps: string[]; answer: string; figure?: PracticeLessonFigure; check?: Record<string, unknown>;
}
// The marks a paragraph of the きっちり layer can start with, in each language a lesson is written in: a common mistake (set off
// as such), and, in `after`, a derivation or what goes further (folded away). The page shows its own labels for them.
export type PracticeLessonMarker = 'trap' | PracticeLessonFold;
const MARKERS: [RegExp, PracticeLessonMarker][] = [
  [/^(?:取り違えやすい点|Common mistake|易错点)\s*[：:]\s*/, 'trap'],
  [/^(?:導出を見る|Derivation|推导)\s*[：:]\s*/, 'derivation'],
  [/^(?:発展|Going further|拓展)\s*[：:]\s*/, 'advanced'],
];
export function lessonMarker(text: string): { kind: PracticeLessonMarker; rest: string } | null {
  for (const [pattern, kind] of MARKERS) {
    const match = pattern.exec(text);
    if (match) return { kind, rest: text.slice(match[0].length) };
  }
  return null;
}
export interface PracticeLesson {
  hook: PracticeLessonHook;
  steps: PracticeLessonStep[];
  formal: PracticeLessonFormal[];
  examples: PracticeLessonExample[];
  summary: string[];
  reviewedAt?: string;
}

export const findPracticeItem = <E extends string>(catalog: readonly PracticeUnit<E>[], unit?: string, item?: string) =>
  catalog.find(entry => entry.id === unit)?.items.find(entry => entry.id === item);

// A book not yet in the app catalog stays out of search results: its pages and their data requests.
export const unpublishedPath = (slug: string) => {
  const pattern = new RegExp(`^/(?:ja|en|zh)/${slug}(?:\\.data|/|$)`);
  return (pathname: string) => pattern.test(pathname);
};

// A problem as the page gets it, without what only the checks need.
const questionOf = ({ id, tier, question, blocks, choices, answerIndex, explanation }: PracticeProblem): PracticeQuestion =>
  ({ id, tier, question, ...(blocks && { blocks }), choices, answerIndex, explanation });

// The banks of a book, from import.meta.glob('./data/*.json') in its folder.
export function practiceBanks(banks: Record<string, { problems: PracticeProblem[] }>) {
  const bankOf = (unit: string) => banks[`./data/${unit}.json`]?.problems ?? [];
  return {
    // A set's published problems in order.
    set(unit: string, item: string, setId: string): PracticeQuestion[] {
      return bankOf(unit).filter(p => p.item === item && p.setId === setId && p.published).sort((a, b) => a.position - b.position)
        .map(questionOf);
    },
    // Every published problem, with the unit and item it belongs to, for the tests (testData).
    pool(): PracticeTestProblem[] {
      return Object.entries(banks).flatMap(([path, bank]) => {
        const unit = path.slice('./data/'.length, -'.json'.length);
        return bank.problems.filter(p => p.published).map(p => ({ unit, item: p.item, question: questionOf(p) }));
      });
    },
    // "unit/item/set" of every set with published problems; the rest are shown as being prepared.
    playable(): string[] {
      const out = new Set<string>();
      for (const [path, bank] of Object.entries(banks)) {
        const unit = path.slice('./data/'.length, -'.json'.length);
        for (const p of bank.problems) if (p.published) out.add(`${unit}/${p.item}/${p.setId}`);
      }
      return [...out];
    },
  };
}

// A reviewed lesson as the page shows it: without the demos' specs and the checks, which only the checks read.
export const practiceLesson = (lessons: Record<string, PracticeLesson>, unit: string, item: string) => shownLesson(lessons[`${unit}/${item}`]);
export function shownLesson(lesson: PracticeLesson | undefined): PracticeLesson | null {
  if (!lesson?.reviewedAt) return null;
  return {
    ...lesson,
    steps: lesson.steps.map(({ quick: { q, choices, answer, why }, ...step }) => ({ ...step, demo: step.demo && { id: step.demo.id }, quick: { q, choices, answer, why } })),
    examples: lesson.examples.map(({ check: _, ...example }) => example),
  };
}

// The loaders of the three pages, the same for every book.
export function homeData<E extends string>(book: PracticeBook<E>, request: Request, playable: string[]) {
  const exam = new URL(request.url).searchParams.get('exam');
  return { exam: book.exams.includes(exam as E) ? exam as E : null, playable };
}

export function itemData<E extends string>(book: PracticeBook<E>, params: { unit?: string; item?: string }, playable: string[],
  lesson: (unit: string, item: string) => PracticeLesson | null) {
  const item = findPracticeItem(book.catalog, params.unit, params.item);
  if (!item) throw new Response('Not Found', { status: 404 });
  const items = book.catalog.find(unit => unit.id === params.unit)!.items;
  const at = items.indexOf(item);
  return {
    unit: params.unit!, item: item.id, exams: item.exams as readonly string[], lesson: lesson(params.unit!, item.id),
    neighbors: { previous: items[at - 1]?.id ?? null, next: items[at + 1]?.id ?? null },
    sets: item.sets.map(set => ({ id: set.id, ready: playable.includes(`${params.unit}/${item.id}/${set.id}`) })),
  };
}

export function setData<E extends string>(book: PracticeBook<E>, params: { unit?: string; item?: string; set?: string },
  questions: (unit: string, item: string, setId: string) => PracticeQuestion[]) {
  const item = findPracticeItem(book.catalog, params.unit, params.item);
  const at = item?.sets.findIndex(entry => entry.id === params.set) ?? -1;
  if (!item || at < 0) throw new Response('Not Found', { status: 404 });
  const set = item.sets[at];
  return { unit: params.unit!, item: item.id, set: set.id, next: item.sets[at + 1]?.id ?? null, questions: questions(params.unit!, item.id, set.id) };
}

// A book's test (<base>/test/<exam>, 'all' for the whole book): TEST_SIZE problems drawn anew on every visit from the published ones
// of the exam's items, in the catalog's order, as math's tests; nothing is saved. The tests page lists 'all' and each exam.
export const TEST_SIZE = 20;
export function testData<E extends string>(book: PracticeBook<E>, params: { test?: string }, pool: PracticeTestProblem[]) {
  const exam = params.test === 'all' ? null : book.exams.find(key => key === params.test);
  if (!book.tests || (params.test !== 'all' && !exam)) throw new Response('Not Found', { status: 404 });
  const order = book.catalog.flatMap(unit => unit.items.filter(item => !exam || (item.exams as readonly string[]).includes(exam)).map(item => `${unit.id}/${item.id}`));
  const candidates = pool.filter(problem => order.includes(`${problem.unit}/${problem.item}`));
  // A partial Fisher-Yates shuffle, then the drawn problems put back in the order of the book.
  const drawn = [...candidates];
  const size = Math.min(TEST_SIZE, drawn.length);
  for (let at = 0; at < size; at++) {
    const pick = at + Math.floor(Math.random() * (drawn.length - at));
    [drawn[at], drawn[pick]] = [drawn[pick], drawn[at]];
  }
  const picked = drawn.slice(0, size).sort((a, b) => order.indexOf(`${a.unit}/${a.item}`) - order.indexOf(`${b.unit}/${b.item}`));
  return { test: params.test!, exam: exam ?? null, problems: picked };
}
