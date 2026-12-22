// What the logic demos (./logic.tsx) work out: which photos a condition keeps, and the shortest sum of products of a Karnaugh map.

export interface Photo { name: string; dog: boolean; cat: boolean }
export const PHOTOS: readonly Photo[] = [
  { name: '犬だけ', dog: true, cat: false },
  { name: '猫だけ', dog: false, cat: true },
  { name: '犬と猫', dog: true, cat: true },
  { name: 'どちらもいない', dog: false, cat: false },
];
export interface Condition { label: string; keeps: (photo: Photo) => boolean }
export const WHOLE: readonly Condition[] = [
  { label: '「犬 または 猫」でない', keeps: p => !(p.dog || p.cat) },
  { label: '「犬 かつ 猫」でない', keeps: p => !(p.dog && p.cat) },
];
export const SPLIT: readonly Condition[] = [
  { label: '犬がいない または 猫がいない', keeps: p => !p.dog || !p.cat },
  { label: '犬がいない かつ 猫がいない', keeps: p => !p.dog && !p.cat },
];

// A product of some of A, B, C, D (1 as it is, 0 negated, null gone) and the cells (0-15, ABCD read as binary) it covers.
export const NAMES = ['A', 'B', 'C', 'D'] as const;
export type Literal = 0 | 1 | null;
export interface Group { literals: readonly Literal[]; cells: readonly number[] }
export const bitAt = (cell: number, variable: number) => Math.floor(cell / 2 ** (3 - variable)) % 2;
// The order of the headings, 00 01 11 10: neighbours differ in one letter.
export const GRAY = [0, 1, 3, 2] as const;

const CUBES: readonly Group[] = Array.from({ length: 81 }, (_, n) => {
  const literals = NAMES.map((_name, i): Literal => ([null, 0, 1] as const)[Math.floor(n / 3 ** i) % 3]);
  return { literals, cells: Array.from({ length: 16 }, (_c, cell) => cell).filter(cell => literals.every((literal, i) => literal === null || literal === bitAt(cell, i))) };
});
export const lettersOf = (groups: readonly Group[]) => groups.reduce((sum, group) => sum + group.literals.filter(literal => literal !== null).length, 0);

// The fewest groups, then the fewest letters, that cover the ones and nothing else (one such set when there are several).
export function simplest(ones: readonly boolean[]): Group[] {
  const inside = CUBES.filter(cube => cube.cells.every(cell => ones[cell]));
  const primes = inside.filter(cube => !inside.some(other => other.cells.length > cube.cells.length && cube.cells.every(cell => other.cells.includes(cell))));
  const target = ones.reduce((mask, one, cell) => one ? mask + 2 ** cell : mask, 0);
  const masks = primes.map(prime => prime.cells.reduce((mask, cell) => mask + 2 ** cell, 0));
  let best: Group[] | null = null;
  for (let pick = 0; pick < 2 ** primes.length; pick++) {
    const chosen = primes.filter((_, i) => Math.floor(pick / 2 ** i) % 2 === 1);
    if (best && (chosen.length > best.length || (chosen.length === best.length && lettersOf(chosen) >= lettersOf(best)))) continue;
    let covered = 0;
    masks.forEach((mask, i) => { if (Math.floor(pick / 2 ** i) % 2 === 1) covered |= mask; });
    if (covered === target) best = chosen;
  }
  return best ?? [];
}

const on = (...cells: number[]) => Array.from({ length: 16 }, (_, cell) => cells.includes(cell));
export const LAYOUTS = [
  { label: '重なる囲み', ones: on(4, 5, 7, 12, 13, 15) },
  { label: '四すみ', ones: on(0, 2, 8, 10) },
  { label: '市松もよう', ones: on(...Array.from({ length: 16 }, (_, cell) => cell).filter(cell => NAMES.filter((_n, i) => bitAt(cell, i)).length % 2 === 1)) },
  { label: '全部消す', ones: on() },
] as const;
