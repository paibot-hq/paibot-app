import { findPracticeItem, type PracticeBook, type PracticeQuestion, type PracticeTestProblem, type PracticeUnit } from '../../../lib/practice.ts';

// Full-length tests of a book (<base>/exam/<id>): as many minutes as a real exam, over its areas in the shares its guide gives, drawn anew
// from the book's own problems each time. What each exam is, a book says in its own folder (../cloud/exam/, ../containers/exam/).
export interface Exam<A extends string = string> {
  id: string; code: string; certification: string; minutes: number;
  // How many problems come from each area.
  areas: Partial<Record<A, number>>;
  // The share of right answers to aim at, where the real exam is passed by a percentage: the result is then given as one.
  passPercent?: number;
}
export interface ExamBook<X extends Exam = Exam> {
  book: PracticeBook;
  exams: readonly X[];
  // Where the runs are kept in the browser: <storage>:<exam>. Changing it, or an exam's id, loses the tests under way.
  storage: string;
}
const counts = (exam: Exam) => Object.entries(exam.areas) as [string, number][];
export const examSize = (exam: Exam) => counts(exam).reduce((sum, [, count]) => sum + count, 0);
export const examPath = ({ book }: ExamBook, id: string) => `${book.base}/exam/${id}`;
// The items of an exam: those with one of its areas.
export const examItems = ({ book }: ExamBook, exam: Exam) =>
  book.catalog.flatMap(unit => unit.items.filter(item => item.exams.some(area => exam.areas[area])).map(item => `${unit.id}/${item.id}`));

export interface ExamProblem { unit: string; item: string; area: string; question: PracticeQuestion }

// A paper is known by a short name in the address (?paper=x7k2q9): the same name draws the same problems, so that a test left half way can
// be gone on with. Nothing about it is kept on the server.
export const isPaper = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{6,12}$/.test(value);
export const newPaper = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => (byte % 36).toString(36)).join('');

// mulberry32, from a hash of the paper's name.
export function random(paper: string) {
  let state = 2166136261;
  for (const letter of paper) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled<T>(list: readonly T[], next: () => number): T[] {
  const out = [...list];
  for (let at = out.length - 1; at > 0; at--) { const pick = Math.floor(next() * (at + 1)); [out[at], out[pick]] = [out[pick], out[at]]; }
  return out;
}

const areasOf = (catalog: readonly PracticeUnit[], { unit, item }: PracticeTestProblem) => findPracticeItem(catalog, unit, item)?.exams ?? [];

export function drawExam(exam: Exam, paper: string, catalog: readonly PracticeUnit[], pool: readonly PracticeTestProblem[]): ExamProblem[] {
  const next = random(paper);
  // In a fixed order first: the banks' order in the bundle says nothing.
  const all = [...pool].sort((a, b) => a.question.id < b.question.id ? -1 : 1);
  const used = new Set<string>();
  const drawn = counts(exam).flatMap(([area, count]) => {
    const free = all.filter(problem => areasOf(catalog, problem).includes(area) && !used.has(problem.question.id));
    // An item can belong to several areas; its problems are asked once.
    return shuffled(free, next).slice(0, count).map(problem => { used.add(problem.question.id); return { ...problem, area }; });
  });
  return shuffled(drawn, next);
}

// Whether the published problems are enough for every paper, for a book still being written: each area must have its number left even when
// the areas drawn before it took what they share with it.
export function canDraw(exam: Exam, catalog: readonly PracticeUnit[], pool: readonly PracticeTestProblem[]) {
  const areas = pool.map(problem => areasOf(catalog, problem));
  return counts(exam).every(([area, count], at, all) => {
    const before = all.slice(0, at);
    const mine = areas.filter(list => list.includes(area));
    const shared = mine.filter(list => before.some(([earlier]) => list.includes(earlier))).length;
    return mine.length - Math.min(shared, before.reduce((sum, [, taken]) => sum + taken, 0)) >= count;
  });
}

// What the page of a test needs; its problems once a paper is asked for.
export function examData<X extends Exam>({ book, exams }: ExamBook<X>, id: string | undefined, request: Request, pool: readonly PracticeTestProblem[]) {
  const exam = exams.find(entry => entry.id === id);
  if (!exam) throw new Response('Not Found', { status: 404 });
  const paper = new URL(request.url).searchParams.get('paper');
  return isPaper(paper) ? { exam, paper, problems: drawExam(exam, paper, book.catalog, pool) } : { exam, paper: null, problems: [] };
}
