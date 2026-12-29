// What the computability demos run (./computability.tsx): small Turing machines step by step, and the program that does the opposite of
// what a halting judge says about it.

export const BLANK = '';
// In `state`, reading `read`: write, move (1 right, -1 left, 0 stay) and go on in `next` (STOP: the machine halts).
export interface Rule { state: string; read: string; write: string; move: -1 | 0 | 1; next: string }
export const STOP = '停止';

// 1 added to a binary number: to its right end, then carrying from there (step 2, and the table of the formal layer).
export const ADD_ONE: readonly Rule[] = [
  { state: '右へ', read: '0', write: '0', move: 1, next: '右へ' },
  { state: '右へ', read: '1', write: '1', move: 1, next: '右へ' },
  { state: '右へ', read: BLANK, write: BLANK, move: -1, next: '足す' },
  { state: '足す', read: '1', write: '0', move: -1, next: '足す' },
  { state: '足す', read: '0', write: '1', move: 0, next: STOP },
  { state: '足す', read: BLANK, write: '1', move: 0, next: STOP },
];
// Right on a 0, left on a 1: whether it ever stops depends on the tape.
export const WANDER: readonly Rule[] = [
  { state: '歩く', read: '0', write: '0', move: 1, next: '歩く' },
  { state: '歩く', read: '1', write: '1', move: -1, next: '歩く' },
  { state: '歩く', read: BLANK, write: BLANK, move: 0, next: STOP },
];

// The machine before a step: its state, the head's place (0 is the first letter of the input) and the tape from `from` on. `rule` is the
// one about to be used, null once it has halted.
export interface Moment { state: string; head: number; tape: Readonly<Record<number, string>>; rule: number | null }
export function runTape(rules: readonly Rule[], input: string, most = 24): { moments: Moment[]; from: number; to: number; halted: boolean } {
  let tape: Record<number, string> = Object.fromEntries([...input].map((c, i) => [i, c])), head = 0, state = rules[0].state;
  const moments: Moment[] = [];
  for (let count = 0; ; count++) {
    const at = state === STOP ? -1 : rules.findIndex(rule => rule.state === state && rule.read === (tape[head] ?? BLANK));
    moments.push({ state, head, tape, rule: at < 0 ? null : at });
    if (at < 0 || count === most) break;
    const rule = rules[at];
    tape = { ...tape, [head]: rule.write };
    head += rule.move;
    state = rule.next;
  }
  const places = moments.map(m => m.head);
  return { moments, from: Math.min(-1, ...places), to: Math.max(input.length, ...places), halted: moments[moments.length - 1].rule === null };
}
export const written = (m: Moment) => Object.keys(m.tape).map(Number).sort((a, b) => a - b).map(i => m.tape[i]).join('');

export const CONTRARY = `○contrary(文字列型: p)
  if (halts(p, p))
    while (true)
    endwhile
  endif
  "終わり" を出力する`;
export type Verdict = 'stops' | 'runs' | 'silent';
// The lines contrary goes through when it is given its own text and the judge says `verdict` about just that.
export function contrary(verdict: Verdict): { line: number; end?: 'stopped' | 'forever' | 'waiting' }[] {
  if (verdict === 'silent') return [{ line: 1 }, { line: 2, end: 'waiting' }];
  if (verdict === 'runs') return [{ line: 1 }, { line: 2 }, { line: 6, end: 'stopped' }];
  return [{ line: 1 }, { line: 2 }, { line: 3 }, { line: 4 }, { line: 3 }, { line: 4 }, { line: 3, end: 'forever' }];
}
