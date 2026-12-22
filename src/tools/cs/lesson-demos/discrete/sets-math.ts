// The sets and relations of the demos in ./sets.tsx, as the lesson has them.

// Where a title is: only in A, only in B, in both, or in neither.
export type Region = 'none' | 'a' | 'both' | 'b';
export const REGIONS: readonly Region[] = ['none', 'a', 'both', 'b'];
export const nextRegion = (region: Region): Region => REGIONS[(REGIONS.indexOf(region) + 1) % REGIONS.length];
export const inA = (region: Region) => region === 'a' || region === 'both';
export const inB = (region: Region) => region === 'b' || region === 'both';

// The lesson's titles 1 to 8: A = {1, 2, 4, 6}, B = {2, 3, 6, 7}.
export const START: readonly Region[] = ['a', 'both', 'b', 'a', 'none', 'both', 'b', 'none'];

export interface SetOperation { id: string; label: string; meaning: string; has: (a: boolean, b: boolean) => boolean }
export const OPERATIONS: readonly SetOperation[] = [
  { id: 'both', label: 'A ∩ B', meaning: '両方が見た', has: (a, b) => a && b },
  { id: 'either', label: 'A ∪ B', meaning: '少なくとも片方が見た', has: (a, b) => a || b },
  { id: 'a-b', label: 'A − B', meaning: 'あなただけが見た', has: (a, b) => a && !b },
  { id: 'b-a', label: 'B − A', meaning: '似た人だけが見た', has: (a, b) => b && !a },
  { id: 'neither', label: 'A ∪ B の補集合', meaning: 'どちらも見ていない', has: (a, b) => !(a || b) },
  { id: 'not-both', label: 'A ∩ B の補集合', meaning: '少なくとも片方が見ていない', has: (a, b) => !(a && b) },
];
export const regionsOf = (operation: SetOperation) => REGIONS.filter(region => operation.has(inA(region), inB(region)));
export const elementsOf = (operation: SetOperation, places: readonly Region[]) =>
  places.flatMap((region, at) => operation.has(inA(region), inB(region)) ? [at + 1] : []);

// A relation on a few people: related[i][j] says whether there is an arrow from i to j.
export type Relation = readonly (readonly boolean[])[];
export const PEOPLE = ['あや', 'けん', 'みお', 'りく'] as const;
const relation = (rule: (i: number, j: number) => boolean): Relation => PEOPLE.map((_, i) => PEOPLE.map((_, j) => rule(i, j)));
// What each has seen, as in the table of step 4: あや and けん share title 6, けん and みお title 7. りく shares nothing.
export const SEEN: readonly (readonly number[])[] = [[2, 6], [6, 7], [7], [5]];
const BIRTH_MONTH = [4, 4, 9, 9], HEIGHT = [152, 160, 165, 171], FOLLOWS = [[1], [0, 2], [3], [] as number[]];
export const PRESETS: readonly { id: string; label: string; relation: Relation }[] = [
  { id: 'seen', label: '同じ作品を見た', relation: relation((i, j) => SEEN[i].some(title => SEEN[j].includes(title))) },
  { id: 'follow', label: 'フォロー', relation: relation((i, j) => FOLLOWS[i].includes(j)) },
  { id: 'taller', label: 'より背が高い', relation: relation((i, j) => HEIGHT[i] > HEIGHT[j]) },
  { id: 'month', label: '誕生月が同じ', relation: relation((i, j) => BIRTH_MONTH[i] === BIRTH_MONTH[j]) },
];
export const toggled = (related: Relation, i: number, j: number): Relation => related.map((row, r) => row.map((x, c) => r === i && c === j ? !x : x));

// Each property's first counterexample: the people it is about, or null when the property holds.
export interface Verdict { reflexive: [number] | null; symmetric: [number, number] | null; transitive: [number, number, number] | null }
export function judge(related: Relation): Verdict {
  const all = related.map((_, at) => at);
  const verdict: Verdict = { reflexive: null, symmetric: null, transitive: null };
  for (const i of all) {
    if (!related[i][i]) verdict.reflexive ??= [i];
    for (const j of all) {
      if (related[i][j] && !related[j][i]) verdict.symmetric ??= [i, j];
      // Three different people make the clearer example, so those are looked for first.
      for (const k of all) if (i !== k && related[i][j] && related[j][k] && !related[i][k]) verdict.transitive ??= [i, j, k];
    }
  }
  for (const i of all) for (const j of all) if (related[i][j] && related[j][i] && !related[i][i]) verdict.transitive ??= [i, j, i];
  return verdict;
}

// The groups of an equivalence relation, or null when it is not one.
export function classes(related: Relation): number[][] | null {
  const { reflexive, symmetric, transitive } = judge(related);
  if (reflexive || symmetric || transitive) return null;
  const groups: number[][] = [];
  related.forEach((row, i) => { if (!groups.some(group => group.includes(i))) groups.push(row.flatMap((x, j) => x ? [j] : [])); });
  return groups;
}
