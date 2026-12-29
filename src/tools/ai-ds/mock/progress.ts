import { MOCK_IDS, MOCK_SIZE } from './catalog.ts';

// A mock's state in this browser only: the run under way and the last finished one, so that a round can be done in several sittings.
export type MockMode = 'exam' | 'study';
export interface MockRun {
  mode: MockMode;
  // The problems of this run, by their place in the mock: all of them, or only the ones to do again.
  order: number[];
  // By place in the mock: the choice picked, null while there is none.
  answers: (number | null)[];
  flags: number[];
  // Where in `order` the learner is, and the seconds spent with the page in view.
  at: number;
  seconds: number;
}
export interface MockResult { mode: MockMode; answers: (number | null)[]; seconds: number }
export interface MockState { run: MockRun | null; result: MockResult | null }
export const EMPTY_STATE: MockState = { run: null, result: null };

export const newRun = (mode: MockMode, order: number[]): MockRun =>
  ({ mode, order, answers: Array<number | null>(MOCK_SIZE).fill(null), flags: [], at: 0, seconds: 0 });

const key = (id: string) => `ai-ds-mock:v1:${id}`;
const place = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < MOCK_SIZE;
const time = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const mode = (value: unknown) => value === 'exam' || value === 'study';
const answers = (value: unknown) => Array.isArray(value) && value.length === MOCK_SIZE
  && value.every(entry => entry === null || (Number.isInteger(entry) && entry >= 0 && entry < 4));

// What was stored, or nothing of it that is not of the shape above (another version, or edited by hand).
export function parseState(text: string | null): MockState {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<MockState> | null;
    const run = value?.run, result = value?.result;
    return {
      run: run && mode(run.mode) && Array.isArray(run.order) && run.order.length > 0 && run.order.every(place) && answers(run.answers)
        && Array.isArray(run.flags) && run.flags.every(place) && place(run.at) && run.at < run.order.length && time(run.seconds) ? run : null,
      result: result && mode(result.mode) && answers(result.answers) && time(result.seconds) ? result : null,
    };
  } catch { return EMPTY_STATE; }
}
export function readState(id: string): MockState {
  try { return parseState(window.localStorage.getItem(key(id))); } catch { return EMPTY_STATE; }
}
export function saveState(id: string, state: MockState) {
  try { window.localStorage.setItem(key(id), JSON.stringify(state)); } catch { /* storage blocked */ }
}
export const readAllStates = () => Object.fromEntries(MOCK_IDS.map(id => [id, readState(id)])) as Record<string, MockState>;
