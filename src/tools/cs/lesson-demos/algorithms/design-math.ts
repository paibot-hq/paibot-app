// The runs of the algorithm design demos (./design.tsx).

// -- coins: the fewest coins for an amount, by a table from 0 up, and by always taking the largest coin ------------------------------

export const COINS = [
  { id: 'odd', label: '1・7・10円', coins: [1, 7, 10] },
  { id: 'japan', label: '1・5・10円', coins: [1, 5, 10] },
  { id: 'other', label: '1・4・6円', coins: [1, 4, 6] },
] as const;

// Every set has a 1, so any amount can be paid.
export function greedyCoins(coins: readonly number[], amount: number): number[] {
  const out: number[] = [];
  let left = amount;
  for (const coin of [...coins].sort((a, b) => b - a)) while (left >= coin) { out.push(coin); left -= coin; }
  return out;
}

export interface Entry { amount: number; fewest: number; last: number | null; tried: { coin: number; from: number; total: number }[] }
// The table: for each amount, each coin tried as the last one paid; of equals, the larger coin.
export function coinTable(coins: readonly number[], amount: number): Entry[] {
  const table: Entry[] = [{ amount: 0, fewest: 0, last: null, tried: [] }];
  for (let a = 1; a <= amount; a++) {
    const tried = coins.filter(coin => coin <= a).map(coin => ({ coin, from: a - coin, total: table[a - coin].fewest + 1 }));
    const best = tried.reduce((x, y) => y.total <= x.total ? y : x);
    table.push({ amount: a, fewest: best.total, last: best.coin, tried });
  }
  return table;
}
// The coins themselves, read back from the table.
export function coinsOf(table: readonly Entry[], amount: number): number[] {
  const out: number[] = [];
  for (let a = amount; a > 0;) { const last = table[a].last ?? 1; out.push(last); a -= last; }
  return out.sort((a, b) => b - a);
}

// -- queens: one in each row, no two on a line, tried from the left and taken back at a dead end -----------------------------------

export interface QueenState {
  // The column (1-based) of the queen in each row placed so far; the cell being tried.
  placed: readonly number[]; row: number; column: number | null;
  event: 'start' | 'place' | 'clash' | 'back' | 'done';
  // The row of the queen in the way (clash), the queen taken back (back).
  with: number | null;
  tried: number;
}

export const attacks = (r1: number, c1: number, r2: number, c2: number) => r1 === r2 || c1 === c2 || Math.abs(r1 - r2) === Math.abs(c1 - c2);

export function queenRun(n: number): QueenState[] {
  const states: QueenState[] = [{ placed: [], row: 1, column: null, event: 'start', with: null, tried: 0 }];
  let tried = 0;
  const placed: number[] = [];
  const place = (row: number): boolean => {
    if (row > n) return true;
    for (let column = 1; column <= n; column++) {
      tried++;
      const k = placed.findIndex((c, i) => attacks(i + 1, c, row, column));
      if (k >= 0) { states.push({ placed: [...placed], row, column, event: 'clash', with: k + 1, tried }); continue; }
      placed.push(column);
      states.push({ placed: [...placed], row, column, event: row === n ? 'done' : 'place', with: null, tried });
      if (place(row + 1)) return true;
      placed.pop();
      states.push({ placed: [...placed], row, column, event: 'back', with: row, tried });
    }
    return false;
  };
  place(1);
  return states;
}

// How many boards the search looks at while finding every solution: each one a queen put where none is in the way.
export function queenBoards(n: number): { boards: number; solutions: number } {
  let boards = 0, solutions = 0;
  const place = (placed: readonly number[]) => {
    if (placed.length === n) { solutions++; return; }
    for (let c = 1; c <= n; c++) if (!placed.some((x, i) => attacks(i + 1, x, placed.length + 1, c))) { boards++; place([...placed, c]); }
  };
  place([]);
  return { boards, solutions };
}
