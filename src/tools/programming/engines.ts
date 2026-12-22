import { workerRunner, type Runner } from '../../lib/code-runner';
import type { JsSpec } from '../../lib/js-judge';
import { jsRunner } from '../../lib/js-runner';
import { compiler } from '../code-runner/typescript';
import { createPythonWorker } from '../code-runner/worker.client';
import { createSqlWorker } from '../sql/worker.client';
import judge from './judge.py?raw';
import type { CourseId } from './catalog';
import { typeItem } from './type-item';
import { OTHER_SHOP, SHOP } from './shop';
import type { Exercise } from './types';
import { createLessonWorker, createRustWorker } from './worker.client';

// How each course's code is run and judged: always in the learner's own browser, in a worker that loads when the first cell of a page
// is about to run (Python's interpreter is some 12 MB, Rust's 45) and is shared by the page's cells. Code that has not ended after LIMIT is
// stopped, an endless loop included. A language is added by an Engine here (and its editor's facts in
// ./cell.tsx): `runner` from lib/code-runner.ts (or lib/js-runner.ts for JavaScript and TypeScript, a new worker each run), and `check`,
// what its worker needs besides the code: the page the code works on (JavaScript) and, for an exercise, what to judge it by once the
// code has run (it answers with RunResult.check).
export const LIMIT = 15_000;

export interface Engine {
  runner: Runner;
  check: (cell: { exercise?: Exercise; page?: string }, setup?: string) => unknown;
}

// What the JavaScript worker (./lesson.worker.ts) is told, and the compiler besides (what the types must allow and refuse).
type JsTold = { page?: string; spec?: JsSpec; types?: { ok?: string[]; no?: string[] } };
const jsCheck: Engine['check'] = ({ exercise, page }): JsTold => {
  if (!exercise) return { page };
  const { answer, check: { out, tests, set, visits, types } } = exercise;
  return { page, spec: { solution: answer, out, tests, set, visits, page }, types };
};
const lessonCompiler = () => compiler('ja', {
  ask: check => { const { spec, types } = (check ?? {}) as JsTold; return spec ? { solution: spec.solution, snippets: [...types?.ok ?? [], ...types?.no ?? []] } : {}; },
  take: (check, { solution, snippets = [] }) => {
    const { spec, types, ...rest } = (check ?? {}) as JsTold;
    const allowed = types?.ok?.length ?? 0;
    return { check: { ...rest, spec: spec && { ...spec, solution } }, items: snippets.map((snippet, at) => typeItem(snippet, at < allowed)) };
  },
});

export const ENGINES: Record<CourseId, (setup?: string) => Engine> = {
  python: () => ({
    runner: workerRunner(createPythonWorker, (code, stdin, check) => ({ code, stdin, check }), { limit: LIMIT }),
    check: ({ exercise }) => exercise && { judge, imports: exercise.answer, spec: JSON.stringify({ solution: exercise.answer, ...exercise.check }) },
  }),
  sql: (setup = '') => ({
    runner: workerRunner(createSqlWorker, (code, _stdin, check) => ({ code, setup: `${SHOP}\n${setup}`, check }), { limit: LIMIT }),
    check: ({ exercise }) => exercise && { solution: exercise.answer, setups: [`${SHOP}\n${setup}`, `${OTHER_SHOP}\n${setup}`], order: exercise.check.order, probe: exercise.check.probe },
  }),
  javascript: () => ({ runner: jsRunner(undefined, { create: createLessonWorker, limit: LIMIT }), check: jsCheck }),
  typescript: () => ({ runner: jsRunner(lessonCompiler(), { create: createLessonWorker, limit: LIMIT }), check: jsCheck }),
  rust: () => ({
    runner: workerRunner(createRustWorker, (code, _stdin, check) => ({ code, check }), { limit: LIMIT }),
    check: ({ exercise }) => { const { out, tests, set } = exercise?.check ?? {}; return exercise && { solution: exercise.answer, out, tests, set }; },
  }),
};
