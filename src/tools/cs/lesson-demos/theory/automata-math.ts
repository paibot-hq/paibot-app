// The finite automata of the automata demos (./automata.tsx). `delta[state][letter]` lists where a letter leads: one state in a
// deterministic machine, any number of them (none included) in a nondeterministic one.

export interface Machine { states: readonly string[]; start: string; accept: readonly string[]; delta: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> }

// 1 が奇数個, 01 で終わる (steps 2 and 3) and the numbers divisible by three (step 4: a state is the remainder).
export const ODD: Machine = { states: ['偶', '奇'], start: '偶', accept: ['奇'], delta: { 偶: { 0: ['偶'], 1: ['奇'] }, 奇: { 0: ['奇'], 1: ['偶'] } } };
export const ENDS: Machine = { states: ['A', 'B', 'C'], start: 'A', accept: ['C'], delta: { A: { 0: ['B'], 1: ['A'] }, B: { 0: ['B'], 1: ['C'] }, C: { 0: ['B'], 1: ['A'] } } };
export const THREE: Machine = { states: ['0', '1', '2'], start: '0', accept: ['0'], delta: { 0: { 0: ['0'], 1: ['1'] }, 1: { 0: ['2'], 1: ['0'] }, 2: { 0: ['1'], 1: ['2'] } } };

// Whether the letter `back` places from the end is a 1: A guesses that this 1 is the one, and the states after B count the rest.
export function fromTheEnd(back: number): Machine {
  const states = Array.from({ length: back + 1 }, (_, i) => String.fromCharCode(65 + i));
  const delta: Record<string, Record<string, string[]>> = { A: { 0: ['A'], 1: ['A', 'B'] } };
  for (let i = 1; i <= back; i++) delta[states[i]] = i === back ? { 0: [], 1: [] } : { 0: [states[i + 1]], 1: [states[i + 1]] };
  return { states, start: 'A', accept: [states[back]], delta };
}

// Where the machine can be after one more letter, in the order of its states.
export const move = (m: Machine, from: readonly string[], letter: string) => {
  const to = new Set(from.flatMap(state => m.delta[state][letter] ?? []));
  return m.states.filter(state => to.has(state));
};
// The sets of states before the first letter and after each.
export function sets(m: Machine, input: string): string[][] {
  const out = [[m.start]];
  for (const letter of input) out.push(move(m, out[out.length - 1], letter));
  return out;
}
export const accepted = (m: Machine, at: readonly string[]) => at.some(state => m.accept.includes(state));

// The deterministic machine whose states are those sets (the subset construction), as many as can be reached.
export function subsets(m: Machine): Machine {
  const name = (set: readonly string[]) => set.join('');
  const first = [m.start], found = [first], delta: Record<string, Record<string, string[]>> = {};
  for (const set of found) {
    delta[name(set)] = {};
    for (const letter of ['0', '1']) {
      const to = move(m, set, letter);
      delta[name(set)][letter] = [name(to)];
      if (!found.some(f => name(f) === name(to))) found.push(to);
    }
  }
  return { states: found.map(name), start: name(first), accept: found.filter(set => accepted(m, set)).map(name), delta };
}
