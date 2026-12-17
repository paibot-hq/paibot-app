import { useEffect, useState } from 'react';

// A practice book's progress in this browser, as math keeps its own (math-local-done.ts, math-resume.ts): the sets finished, as
// "unit/item/set", so that the book's list and item pages can mark them, and the set to go back to ("Continue"). Kept per book
// (its messages key, 'aiDs'), in this browser only; ids no longer in the catalog are ignored by the pages that read them.
const doneKey = (book: string) => `practice-done:v1:${book}`;
const resumeKey = (book: string) => `practice-resume:v1:${book}`;

export interface PracticeResume { unit: string; item: string; set: string }

function readDone(book: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(doneKey(book)) ?? '[]');
    return Array.isArray(value) ? value.filter(entry => typeof entry === 'string') : [];
  } catch { return []; }
}

export function markPracticeDone(book: string, set: string) {
  const done = readDone(book);
  if (done.includes(set)) return;
  try { window.localStorage.setItem(doneKey(book), JSON.stringify([...done, set])); } catch { /* storage blocked */ }
}

// The sets finished in this browser, read after hydration (the server renders none).
export function usePracticeDone(book: string): readonly string[] {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => { setDone(readDone(book)); }, [book]);
  return done;
}

export function savePracticeResume(book: string, value: PracticeResume) {
  try { window.localStorage.setItem(resumeKey(book), JSON.stringify(value)); } catch { /* storage blocked */ }
}

export function readPracticeResume(book: string): PracticeResume | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(resumeKey(book)) ?? 'null') as PracticeResume | null;
    return value && typeof value.unit === 'string' && typeof value.item === 'string' && typeof value.set === 'string' ? value : null;
  } catch { return null; }
}
