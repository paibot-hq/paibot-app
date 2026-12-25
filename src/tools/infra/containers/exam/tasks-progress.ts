import { isPaper } from '../../exam/exams.ts';
import { score, type Marks, type Task } from './tasks.ts';

// The hands-on test's state in this browser only: the run under way and the last finished one. What was done in the terminals is not kept, only the marks.
interface Paper { paper: string; ids: string[]; marks: Marks[]; seconds: number }
export interface TaskRun extends Paper {
  // 'again': some tasks of a finished paper once more, with the answers and without the clock.
  mode: 'exam' | 'again';
  // Which of `ids` the learner is at. `seconds` count while the page is in view.
  at: number; flags: number[];
}
export type TaskResult = Paper;
export interface TaskState { run: TaskRun | null; result: TaskResult | null }
export const NO_TASKS: TaskState = { run: null, result: null };

export const newTaskRun = (paper: string, mode: TaskRun['mode'], ids: string[]): TaskRun => ({ paper, mode, ids, marks: ids.map(() => null), seconds: 0, at: 0, flags: [] });
// A task's terminal starts anew each time it is opened, so doing a task again never costs what it had.
export const better = (task: Task, old: Marks, now: Marks): Marks => old && now && score(task, now) < score(task, old) ? old : now ?? old;
export const markTask = (run: TaskRun, task: Task, marks: Marks): TaskRun => ({ ...run, marks: run.marks.map((old, at) => run.ids[at] === task.id ? better(task, old, marks) : old) });
// Only a whole paper makes a result.
export const finishTasks = ({ run, result }: TaskState): TaskState =>
  run?.mode === 'exam' ? { run: null, result: { paper: run.paper, ids: run.ids, marks: run.marks, seconds: run.seconds } } : { run: null, result };

const isPaperState = (value: Partial<Paper>) => isPaper(value.paper) && typeof value.seconds === 'number' && Number.isFinite(value.seconds) && value.seconds >= 0
  && Array.isArray(value.ids) && value.ids.length > 0 && value.ids.every(id => typeof id === 'string') && new Set(value.ids).size === value.ids.length
  && Array.isArray(value.marks) && value.marks.length === value.ids.length && value.marks.every(marks => marks === null || (Array.isArray(marks) && marks.every(mark => typeof mark === 'boolean')));
// What was stored, or nothing of it that is not of the shape above.
export function parseTasks(text: string | null): TaskState {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<TaskState> | null, run = value?.run, result = value?.result;
    const place = (at: unknown) => Number.isInteger(at) && (at as number) >= 0 && (at as number) < run!.ids.length;
    return {
      run: run && isPaperState(run) && (run.mode === 'exam' || run.mode === 'again') && place(run.at) && Array.isArray(run.flags) && run.flags.every(place) ? run : null,
      result: result && isPaperState(result) ? result : null,
    };
  } catch { return NO_TASKS; }
}
const KEY = 'containers-exam:v1:cka';
export function readTasks(): TaskState { try { return parseTasks(window.localStorage.getItem(KEY)); } catch { return NO_TASKS; } }
export function saveTasks(state: TaskState) { try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked */ } }
