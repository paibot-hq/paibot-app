import type { PracticeQuestion, PracticeTestProblem } from '../../../../lib/practice.ts';
import { CLOUD_CATALOG, type CloudArea } from '../catalog.ts';

// The full-length tests (/infra/cloud/exam/<clf|saa>): as many problems and minutes as the real exam, over its areas in the shares its guide
// gives, drawn anew from the book's own problems each time. Checked on 2026-12-23: 65 questions (50 scored, 15 not) in 90 and 130 minutes on
// the two certifications' pages; the shares, and 700 and 720 out of 1,000 to pass, in the exam guides. The real exams also have questions
// with several right answers, which these do not.
export type ExamId = 'clf' | 'saa';
export interface CloudExam {
  id: ExamId; code: string; certification: string; minutes: number; pass: number;
  // How many problems come from each area: 65 × its share (24, 30, 34, 12% and 30, 26, 24, 20%), rounded to add up to 65.
  areas: Partial<Record<CloudArea, number>>;
}
export const CLOUD_EXAMS: readonly CloudExam[] = [
  { id: 'clf', code: 'CLF-C02', certification: 'AWS Certified Cloud Practitioner', minutes: 90, pass: 700, areas: { c1: 16, c2: 19, c3: 22, c4: 8 } },
  { id: 'saa', code: 'SAA-C03', certification: 'AWS Certified Solutions Architect - Associate', minutes: 130, pass: 720, areas: { s1: 19, s2: 17, s3: 16, s4: 13 } },
];
export const EXAM_SIZE = 65;
export const examPath = (id: ExamId) => `/infra/cloud/exam/${id}`;
export const findExam = (id?: string) => CLOUD_EXAMS.find(exam => exam.id === id);
// The items of an exam: those with one of its areas.
export const examItems = (exam: CloudExam) => CLOUD_CATALOG.flatMap(unit => unit.items.filter(item => item.exams.some(area => exam.areas[area])).map(item => `${unit.id}/${item.id}`));

export interface ExamProblem { unit: string; item: string; area: CloudArea; question: PracticeQuestion }

// A paper is known by a short name in the address (?paper=x7k2q9): the same name draws the same problems, so that a test left half way can
// be gone on with. Nothing about it is kept on the server.
export const isPaper = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{6,12}$/.test(value);
export const newPaper = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => (byte % 36).toString(36)).join('');

// mulberry32, from a hash of the paper's name.
function random(paper: string) {
  let state = 2166136261;
  for (const letter of paper) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: readonly T[], next: () => number): T[] {
  const out = [...list];
  for (let at = out.length - 1; at > 0; at--) { const pick = Math.floor(next() * (at + 1)); [out[at], out[pick]] = [out[pick], out[at]]; }
  return out;
}

export function drawExam(exam: CloudExam, paper: string, pool: readonly PracticeTestProblem[]): ExamProblem[] {
  const next = random(paper);
  const areasOf = new Map(CLOUD_CATALOG.flatMap(unit => unit.items.map(item => [`${unit.id}/${item.id}`, item.exams] as const)));
  // In a fixed order first: the banks' order in the bundle says nothing.
  const all = [...pool].sort((a, b) => a.question.id < b.question.id ? -1 : 1);
  const used = new Set<string>();
  const drawn = Object.entries(exam.areas).flatMap(([key, count]) => {
    const area = key as CloudArea;
    const free = all.filter(({ unit, item, question }) => areasOf.get(`${unit}/${item}`)?.includes(area) && !used.has(question.id));
    // An item can belong to several areas; its problems are asked once.
    return shuffled(free, next).slice(0, count).map(problem => { used.add(problem.question.id); return { ...problem, area }; });
  });
  return shuffled(drawn, next);
}
