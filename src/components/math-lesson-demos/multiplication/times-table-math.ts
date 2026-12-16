// multiplication/times-table's array demo: a × b as b rows of a dots, turned a quarter turn into a rows of b.

// "3 + 3 + 3 + 3 + 3": a added b times.
export const repeated = (a: number, b: number) => Array.from({ length: b }, () => String(a)).join(' + ');

// Where the dot in row i, column j (counted from 0) goes when the b × a array is turned 90° clockwise: row j, column b − 1 − i.
export const turned = (i: number, j: number, b: number) => ({ row: j, col: b - 1 - i });
