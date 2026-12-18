import { practiceLesson, type PracticeLesson, type PracticeQuestion, type PracticeTestProblem } from '../../lib/practice';
import { getAiDsLesson } from './lessons';

// The English and Chinese text of the book: ./i18n/<locale>/lessons/<unit>.json (an item's lesson) and
// ./i18n/<locale>/problems/<unit>.json (a published problem's question, choices and explanation, by id), built by
// scripts/ai-ds-translations.mjs from the translators' files and checked there against the Japanese (formulas, numbers,
// choices). Only the files a page needs are loaded, as math's lessons (lib/math-lessons-v2.server.ts). Japanese, and an
// item or problem without a translation, keep the Japanese text.
type Translated = { question: string; choices: [string, string, string, string]; explanation: string };
const lessonFiles = import.meta.glob<Record<string, PracticeLesson>>('./i18n/*/lessons/*.json', { import: 'default' });
const problemFiles = import.meta.glob<Record<string, Translated>>('./i18n/*/problems/*.json', { import: 'default' });

// The lesson in the page's language, and that language ('ja' when there is no translation).
export async function aiDsLesson(locale: string, unit: string, item: string): Promise<{ lesson: PracticeLesson | null; lessonLang: string }> {
  const file = locale === 'ja' ? undefined : lessonFiles[`./i18n/${locale}/lessons/${unit}.json`];
  const translated = file ? practiceLesson(await file(), unit, item) : null;
  return translated ? { lesson: translated, lessonLang: locale } : { lesson: getAiDsLesson(unit, item), lessonLang: 'ja' };
}

async function problemTexts(locale: string, unit: string) {
  const file = locale === 'ja' ? undefined : problemFiles[`./i18n/${locale}/problems/${unit}.json`];
  return file ? await file() : null;
}

const localize = (question: PracticeQuestion, text?: Translated): PracticeQuestion =>
  text ? { ...question, question: text.question, choices: [...text.choices], explanation: text.explanation } : question;

// A set's questions in the page's language; the answer stays at the same index.
export async function localizeAiDsSet(locale: string, unit: string, questions: PracticeQuestion[]): Promise<PracticeQuestion[]> {
  const texts = await problemTexts(locale, unit);
  return texts ? questions.map(question => localize(question, texts[question.id])) : questions;
}

export async function localizeAiDsTest(locale: string, problems: PracticeTestProblem[]): Promise<PracticeTestProblem[]> {
  if (locale === 'ja') return problems;
  const units = [...new Set(problems.map(problem => problem.unit))];
  const texts = Object.fromEntries(await Promise.all(units.map(async unit => [unit, await problemTexts(locale, unit)] as const)));
  return problems.map(problem => ({ ...problem, question: localize(problem.question, texts[problem.unit]?.[problem.question.id]) }));
}
