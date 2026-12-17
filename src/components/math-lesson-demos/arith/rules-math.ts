// arith/rules's array-split demo: the distributive law on a rectangle of dots, (□ + ○) × △ = □ × △ + ○ × △, and
// (□ − ○) × △ = □ × △ − ○ × △.

export type Form = 'add' | 'sub';

// The two lines of the readout (the second starts at the second "=", where a narrow screen wraps).
export function distribute(left: number, right: number, rows: number, form: Form): [string, string] {
  const op = form === 'add' ? '+' : '−';
  const value = form === 'add' ? (left + right) * rows : (left - right) * rows;
  return [`(${left} ${op} ${right}) × ${rows} = ${left} × ${rows} ${op} ${right} × ${rows}`, `= ${left * rows} ${op} ${right * rows} = ${value}`];
}

// The split line may sit between any two columns: both parts keep at least one column.
export const clampSplit = (left: number, columns: number) => Math.min(columns - 1, Math.max(1, left));
