// What the languages demos run (./languages.tsx): regular expressions as the places in them a reader can stand at, and brackets
// checked with a stack or with a mere count.

type Part = { kind: 'letter'; at: number } | { kind: 'seq' | 'or'; parts: Part[] } | { kind: 'star'; part: Part };

// The letters of an expression are its places, numbered 1, 2, 3, ...; `follow[p]` are the places that can come right after p, and
// `follow[0]` those that can come first (0 is the start). `last`: the places where the reading may stop.
export interface Places { letters: readonly string[]; follow: readonly (readonly number[])[]; last: readonly number[] }

export function placesOf(regex: string): Places {
  const letters = [''];
  let at = 0;
  const either = (): Part => {
    const parts = [sequence()];
    while (regex[at] === '|') { at++; parts.push(sequence()); }
    return parts.length === 1 ? parts[0] : { kind: 'or', parts };
  };
  const sequence = (): Part => {
    const parts: Part[] = [];
    while (at < regex.length && regex[at] !== '|' && regex[at] !== ')') {
      let part: Part;
      if (regex[at] === '(') { at++; part = either(); at++; } else { letters.push(regex[at++]); part = { kind: 'letter', at: letters.length - 1 }; }
      while (regex[at] === '*') { at++; part = { kind: 'star', part }; }
      parts.push(part);
    }
    return { kind: 'seq', parts };
  };
  const whole = either(), follow = letters.map(() => new Set<number>());
  // What can come first and last in a part, and whether it can be empty; the pairs that can stand side by side go into `follow`.
  const walk = (part: Part): { first: number[]; last: number[]; empty: boolean } => {
    if (part.kind === 'letter') return { first: [part.at], last: [part.at], empty: false };
    if (part.kind === 'star') {
      const inner = walk(part.part);
      for (const a of inner.last) for (const b of inner.first) follow[a].add(b);
      return { ...inner, empty: true };
    }
    const parts = part.parts.map(walk);
    if (part.kind === 'or') return { first: parts.flatMap(p => p.first), last: parts.flatMap(p => p.last), empty: parts.some(p => p.empty) };
    return parts.reduce((left, right) => {
      for (const a of left.last) for (const b of right.first) follow[a].add(b);
      return { first: left.empty ? [...left.first, ...right.first] : left.first, last: right.empty ? [...left.last, ...right.last] : right.last, empty: left.empty && right.empty };
    }, { first: [] as number[], last: [] as number[], empty: true });
  };
  const all = walk(whole);
  for (const b of all.first) follow[0].add(b);
  return { letters, follow: follow.map(set => [...set].sort((a, b) => a - b)), last: all.empty ? [0, ...all.last] : all.last };
}

// The places the reader can be at before the first letter and after each.
export function reading(places: Places, input: string): number[][] {
  const out = [[0]];
  for (const letter of input) {
    const next = new Set(out[out.length - 1].flatMap(p => places.follow[p]).filter(p => places.letters[p] === letter));
    out.push([...next].sort((a, b) => a - b));
  }
  return out;
}

export const PAIRS: Record<string, string> = { ')': '(', ']': '[' };
export type Memory = 'stack' | 'count';
export interface BracketState { read: number; stack: string[]; count: number; result: 'going' | 'match' | 'mismatch'; why?: 'other' | 'none' | 'left' }
// Reading brackets one by one. With `stack` the open ones are kept in order; with `count` only how many there are.
export function brackets(text: string, memory: Memory): BracketState[] {
  const states: BracketState[] = [{ read: 0, stack: [], count: 0, result: 'going' }];
  let stack: string[] = [], count = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], open = PAIRS[c];
    if (open === undefined) { stack = [...stack, c]; count++; } else {
      const why = count === 0 ? 'none' as const : memory === 'stack' && stack[stack.length - 1] !== open ? 'other' as const : null;
      if (why) { states.push({ read: i + 1, stack, count, result: 'mismatch', why }); return states; }
      stack = stack.slice(0, -1);
      count--;
    }
    states.push({ read: i + 1, stack, count, result: 'going' });
  }
  states.push({ read: text.length, stack, count, result: count === 0 ? 'match' : 'mismatch', ...(count > 0 && { why: 'left' as const }) });
  return states;
}
