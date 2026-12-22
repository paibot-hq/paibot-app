import type { Lesson } from './types';

// The lessons, one file each, loaded when a page asks for one; only the data goes to the browser.
const files = import.meta.glob<{ default: Lesson }>('./lessons/*/*.ts');

// The answers' other ways of writing are for the checks only.
export async function loadLesson(course: string, id: string): Promise<Lesson | null> {
  const file = files[`./lessons/${course}/${id}.ts`];
  if (!file) return null;
  const { default: lesson } = await file();
  const plain = <T extends object>(exercise: T) => { const { right: _right, wrong: _wrong, ...rest } = exercise as T & { right?: unknown; wrong?: unknown }; return rest as T; };
  return { ...lesson, steps: lesson.steps.map(step => ({ ...step, exercise: plain(step.exercise) })), practice: lesson.practice.map(plain) };
}
