// The graphs of the complexity-classes demos (./complexity-classes.tsx): people to put into groups, lines between those who must not
// meet, and people who know each other. An edge is two letters.

export interface People { names: readonly string[]; lines: readonly string[]; at: Readonly<Record<string, readonly [number, number]>> }
const circle = (names: readonly string[]): People['at'] => Object.fromEntries(names.map((name, i) => {
  const angle = 2 * Math.PI * i / names.length - Math.PI / 2;
  return [name, [0.5 + 0.46 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle)] as const];
}));

// Can be split in two; needs three.
export const TWO: People = {
  names: [...'ABCDEFGH'], lines: ['AB', 'BC', 'CD', 'DA', 'DE', 'EF', 'FG', 'GH', 'HE'],
  at: { A: [0.05, 0.1], B: [0.45, 0], C: [0.45, 0.5], D: [0.05, 0.6], E: [0.3, 1], F: [0.7, 1], G: [0.95, 0.55], H: [0.75, 0.2] },
};
export const THREE: People = {
  names: [...'ABCDEFGH'], lines: ['AB', 'AC', 'BC', 'BD', 'CE', 'DE', 'DF', 'EF', 'EG', 'FG', 'FH', 'GH', 'AH'],
  at: { A: [0.08, 0], B: [0.42, 0.12], C: [0, 0.55], D: [0.66, 0.36], E: [0.28, 0.72], F: [0.62, 0.84], G: [0.2, 1], H: [1, 1] },
};

export type Groups = Readonly<Record<string, number>>;
// The lines whose two ends are in one group (0 or missing: not placed yet).
export const clashes = (p: People, groups: Groups) => p.lines.filter(([a, b]) => groups[a] && groups[a] === groups[b]);

// Two groups: the first of each connected part goes to group 1 and the rest follow along the lines, each person decided once.
export function follow(p: People): { groups: Groups; order: string[]; possible: boolean } {
  const groups: Record<string, number> = {}, order: string[] = [];
  for (const first of p.names) {
    if (groups[first]) continue;
    groups[first] = 1;
    const queue = [first];
    for (const person of queue) {
      order.push(person);
      for (const line of p.lines) if (line.includes(person)) {
        const other = line.replace(person, '');
        if (!groups[other]) { groups[other] = 3 - groups[person]; queue.push(other); }
      }
    }
  }
  return { groups, order, possible: clashes(p, groups).length === 0 };
}
// Any number of groups, by trying every way in order (A in group 1 first, the last person changing fastest) until one has no clash.
export function tryAll(p: People, count: number): { groups: Groups | null; tried: number } {
  const total = count ** p.names.length;
  for (let k = 0; k < total; k++) {
    const groups = Object.fromEntries(p.names.map((name, i) => [name, Math.floor(k / count ** (p.names.length - 1 - i)) % count + 1]));
    if (clashes(p, groups).length === 0) return { groups, tried: k + 1 };
  }
  return { groups: null, tried: total };
}

// Who knows whom: four of these seven all know one another.
const SEVEN = [...'ABCDEFG'];
export const FRIENDS: People = { names: SEVEN, lines: ['AB', 'AC', 'BD', 'BE', 'BG', 'CD', 'CF', 'DE', 'DG', 'EF', 'EG', 'AF'], at: circle(SEVEN) };
export const pairsOf = (names: readonly string[]) => names.flatMap((a, i) => names.slice(i + 1).map(b => a + b));
const sorted = (line: string) => [...line].sort().join('');
// The other picture of the same people: a line where there was none.
export const strangers = (p: People): People => ({ ...p, lines: pairsOf(p.names).filter(pair => !p.lines.map(sorted).includes(pair)) });
// Of the pairs among the chosen, those with a line.
export const linesAmong = (p: People, chosen: readonly string[]) => pairsOf([...chosen].sort()).filter(pair => p.lines.map(sorted).includes(pair));
