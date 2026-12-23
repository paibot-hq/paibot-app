import { EXAM_SIZE, isPaper, type ExamId } from './exams.ts';

// A test's state in this browser only: the run under way and the last finished one, so that a test can be done in several sittings.
export type ExamMode = 'exam' | 'study';
interface Paper { paper: string; mode: ExamMode; answers: (number | null)[]; seconds: number }
export interface ExamRun extends Paper {
  // The problems of this run, by their place in the paper: all of them, or only the ones to do again.
  order: number[];
  flags: number[];
  // Where in `order` the learner is. `seconds` count while the page is in view.
  at: number;
}
export type ExamResult = Paper;
export interface ExamState { run: ExamRun | null; result: ExamResult | null }
export const EMPTY_STATE: ExamState = { run: null, result: null };

const whole = Array.from({ length: EXAM_SIZE }, (_, at) => at);
export const newRun = (paper: string, mode: ExamMode, order: number[] = whole): ExamRun =>
  ({ paper, mode, order, answers: Array<number | null>(EXAM_SIZE).fill(null), flags: [], at: 0, seconds: 0 });
// Only a whole test makes a result: doing the wrong ones again leaves its score as it was.
export const finishRun = ({ run, result }: ExamState): ExamState =>
  run && run.order.length === EXAM_SIZE ? { run: null, result: { paper: run.paper, mode: run.mode, answers: run.answers, seconds: run.seconds } } : { run: null, result };

const key = (id: ExamId) => `cloud-exam:v1:${id}`;
const place = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < EXAM_SIZE;
const isPaperState = (value: Partial<Paper>) => isPaper(value.paper) && (value.mode === 'exam' || value.mode === 'study')
  && typeof value.seconds === 'number' && Number.isFinite(value.seconds) && value.seconds >= 0
  && Array.isArray(value.answers) && value.answers.length === EXAM_SIZE && value.answers.every(entry => entry === null || (Number.isInteger(entry) && entry >= 0 && entry < 4));

// What was stored, or nothing of it that is not of the shape above (another version, or edited by hand).
export function parseState(text: string | null): ExamState {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<ExamState> | null;
    const run = value?.run, result = value?.result;
    return {
      run: run && isPaperState(run) && Array.isArray(run.order) && run.order.length > 0 && run.order.every(place) && new Set(run.order).size === run.order.length
        && Array.isArray(run.flags) && run.flags.every(place) && place(run.at) && run.at < run.order.length ? run : null,
      result: result && isPaperState(result) ? result : null,
    };
  } catch { return EMPTY_STATE; }
}
export function readState(id: ExamId): ExamState {
  try { return parseState(window.localStorage.getItem(key(id))); } catch { return EMPTY_STATE; }
}
export function saveState(id: ExamId, state: ExamState) {
  try { window.localStorage.setItem(key(id), JSON.stringify(state)); } catch { /* storage blocked */ }
}
