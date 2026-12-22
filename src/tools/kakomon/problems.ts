// Past questions of the 基本情報技術者試験 (IPA), each tied to the lesson it checks: a trial of using them as the lessons' check
// questions. The questions are IPA's, copied as printed (https://www.ipa.go.jp/shiken/faq.html: no permission or fee is needed for
// published ones, the source must be shown, and any change must be said, `changes`); the explanations are this site's own. The
// answers are those of IPA's answer sheets (`exams[].answers`). Data in problems.json; text is Japanese with $...$ TeX and
// __...__ for what the paper underlines.
import data from './problems.json';

export const KAKOMON_BASE = '/kakomon';
export const KAKOMON_NAME = '基本情報の過去問で確かめる';
export const KAKOMON_LABELS = ['ア', 'イ', 'ウ', 'エ'] as const;

export type KakomonFigureId = 'scatter' | 'paths' | 'normals';
export type KakomonBlock =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  // `right`: the columns of numbers, set to the right as in the paper.
  | { kind: 'table'; caption?: string; head: string[]; rows: string[][]; right?: number[] }
  | { kind: 'figure'; figure: KakomonFigureId };
export type KakomonGroup = 'what' | 'use' | 'data' | 'math';
export interface KakomonExplanation {
  point: string;
  // A calculation, a step at a time, and a common mistake after it; or why each choice is right or wrong, in the choices' order.
  steps?: string[];
  after?: string;
  why?: string[];
}
export interface KakomonProblem {
  id: string;
  exam: string;
  number: number;
  group: KakomonGroup;
  // The lesson it checks, as a path without the locale (/ai-ds/<unit>/<item> or /math/<unit>/<item>).
  lesson: string;
  answer: (typeof KAKOMON_LABELS)[number];
  body: KakomonBlock[];
  choices: string[];
  codeChoices?: boolean;
  changes?: string;
  explanation: KakomonExplanation;
}
export interface KakomonExam { name: string; questions: string; answers: string }

const EXAMS = data.exams as Record<string, KakomonExam>;
export const KAKOMON = data.problems as KakomonProblem[];
export const KAKOMON_GROUPS: readonly { id: KakomonGroup; title: string }[] = [
  { id: 'what', title: 'AIって何だろう' },
  { id: 'use', title: 'AIを動かす・使う' },
  { id: 'data', title: 'データを扱う' },
  { id: 'math', title: 'AIのための数学' },
];

// What a page needs of a problem: the problem, how IPA asks for its source to be written, and where the paper is.
export interface KakomonView { problem: KakomonProblem; source: string; questions: string }
const view = (problem: KakomonProblem): KakomonView =>
  ({ problem, source: `${EXAMS[problem.exam].name} 問${problem.number}`, questions: EXAMS[problem.exam].questions });

export const allKakomon = (): KakomonView[] => KAKOMON.map(view);

// The check questions of a lesson page. The questions are in Japanese, so the English and Chinese pages have none.
export const kakomonFor = (locale: string | undefined, lesson: string): KakomonView[] =>
  locale === 'ja' ? KAKOMON.filter(problem => problem.lesson === lesson).map(view) : [];
