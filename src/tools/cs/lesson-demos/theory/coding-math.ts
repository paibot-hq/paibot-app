// What the coding demos show (./coding.tsx): Huffman's method one joining at a time, and the seven bits of a Hamming code.

export interface Letter { name: string; weight: number }
export interface Pile { key: string; weight: number; left?: Pile; right?: Pile }
const MIXES = { some: [45, 25, 15, 10, 5], much: [80, 8, 6, 4, 2], none: [20, 20, 20, 20, 20] } as const;
export type Mix = keyof typeof MIXES;
export const lettersOf = (mix: Mix): Letter[] => MIXES[mix].map((weight, i) => ({ name: 'ABCDE'[i], weight }));

// Each state: the piles left, and the pile just made. The two lightest are joined (among equals the later in the row), the one
// with the earlier letter on the left; a joined pile goes to the end of the row.
export interface JoinState { piles: readonly Pile[]; made: Pile | null }
export function joining(letters: readonly Letter[]): JoinState[] {
  let piles: Pile[] = letters.map(({ name, weight }) => ({ key: name, weight }));
  const states: JoinState[] = [{ piles, made: null }];
  while (piles.length > 1) {
    const order = piles.map((pile, at) => ({ pile, at })).sort((a, b) => a.pile.weight - b.pile.weight || b.at - a.at);
    const [left, right] = [order[0].pile, order[1].pile].sort((a, b) => a.key < b.key ? -1 : 1);
    const made: Pile = { key: left.key + right.key, weight: left.weight + right.weight, left, right };
    piles = [...piles.filter(pile => pile !== left && pile !== right), made];
    states.push({ piles, made });
  }
  return states;
}
// Left is 0, right is 1.
export function codesOf(root: Pile): Record<string, string> {
  const codes: Record<string, string> = {};
  const walk = (pile: Pile, code: string) => {
    if (pile.left && pile.right) { walk(pile.left, code + '0'); walk(pile.right, code + '1'); } else codes[pile.key] = code;
  };
  walk(root, '');
  return codes;
}
export const averageLength = (letters: readonly Letter[], codes: Record<string, string>) =>
  letters.reduce((sum, { name, weight }) => sum + weight * codes[name].length, 0) / letters.reduce((sum, { weight }) => sum + weight, 0);

// Places 1-7; the check bits sit at 1, 2 and 4, the data at 3, 5, 6 and 7.
export const GROUPS: Readonly<Record<1 | 2 | 4, readonly number[]>> = { 1: [1, 3, 5, 7], 2: [2, 3, 6, 7], 4: [4, 5, 6, 7] };
export const CHECKS = [1, 2, 4] as const;
export function encode(data: readonly number[]): number[] {
  const word = [0, 0, data[0], 0, data[1], data[2], data[3]];
  for (const check of CHECKS) word[check - 1] = onesIn(word, check) % 2;
  return word;
}
export const onesIn = (word: readonly number[], check: 1 | 2 | 4) => GROUPS[check].filter(place => word[place - 1] === 1).length;
// The place the odd groups add up to, 0 when all are even.
export const pointed = (word: readonly number[]) => CHECKS.reduce((sum, check) => sum + (onesIn(word, check) % 2 ? check : 0), 0);
export const flip = (word: readonly number[], place: number) => word.map((bit, i) => i === place - 1 ? 1 - bit : bit);
