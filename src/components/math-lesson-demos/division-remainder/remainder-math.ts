// division-remainder/remainder's groups demo: n ÷ b = q R r, n dots in rows of b with the remainder on a last row.

export const divide = (n: number, b: number) => ({ q: Math.floor(n / b), r: n % b });

// n stays within b..10b − 1 (quotients 1 to 9) when b changes.
export const clampN = (n: number, b: number) => Math.min(10 * b - 1, Math.max(b, n));
