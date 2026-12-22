import { workerRunner, type Runner } from '../../lib/code-runner';
import { createPythonWorker } from '../code-runner/worker.client';
import { createSqlWorker } from '../sql/worker.client';
import judge from './judge.py?raw';
import type { CourseId } from './catalog';
import { OTHER_SHOP, SHOP } from './shop';
import type { Exercise } from './types';

// How each course's code is run and judged: always in the learner's own browser, in a worker that loads when the first cell of a page
// is about to run (Python's interpreter is some 12 MB) and is shared by the page's cells. Code that has not ended after LIMIT is
// stopped, an endless loop included. A language is added by an Engine here (and its editor's facts in
// ./cell.tsx): `runner` from lib/code-runner.ts (or lib/js-runner.ts for
// JavaScript and TypeScript, which has no limit yet), and `check`, what its worker needs to judge an exercise once the code has run
// (it answers with RunResult.check).
export const LIMIT = 15_000;

export interface Engine {
  runner: Runner;
  check: (exercise: Exercise, setup?: string) => unknown;
}

export const ENGINES: Record<CourseId, (setup?: string) => Engine> = {
  python: () => ({
    runner: workerRunner(createPythonWorker, (code, stdin, check) => ({ code, stdin, check }), { limit: LIMIT }),
    check: ({ answer, check }) => ({ judge, imports: answer, spec: JSON.stringify({ solution: answer, ...check }) }),
  }),
  sql: (setup = '') => ({
    runner: workerRunner(createSqlWorker, (code, _stdin, check) => ({ code, setup: `${SHOP}\n${setup}`, check }), { limit: LIMIT }),
    check: ({ answer, check }) => ({ solution: answer, setups: [`${SHOP}\n${setup}`, `${OTHER_SHOP}\n${setup}`], order: check.order, probe: check.probe }),
  }),
};
