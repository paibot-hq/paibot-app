import { practiceLesson, type PracticeLesson } from './practice';

// The two-layer lessons of the math item pages (つかむ / きっちり, drawn by components/practice/lesson.tsx), one file per
// language and unit: src/data/lessons-v2/<locale>/<unit>.json, built by scripts/math-lessons-v2.mjs from the writers' files
// and checked by tests/unit/math-lessons-v2.test.mjs. Only the file a page needs is loaded (some 12 MB in all), and an item
// without a lesson in the page's language keeps its first lesson (lib/math-lessons.ts).
const files = import.meta.glob<Record<string, PracticeLesson>>('../data/lessons-v2/*/*.json', { import: 'default' });

export async function lessonV2(locale: string, unit: string, item: string): Promise<PracticeLesson | null> {
  const file = files[`../data/lessons-v2/${locale}/${unit}.json`];
  return file ? practiceLesson(await file(), unit, item) : null;
}
