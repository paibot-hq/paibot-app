// integers/base-n's counter demo: a 5-digit number in base n (digits most significant first).

export const BASES = [2, 3, 4, 5, 8, 10, 16];
export const PLACES = 5;

export const valueOf = (digits: number[], n: number) => digits.reduce((v, d) => v * n + d, 0);
export const digitsOf = (v: number, n: number): number[] => Array.from({ length: PLACES }, (_, i) => Math.floor(v / n ** (PLACES - 1 - i)) % n);
export const weights = (n: number) => Array.from({ length: PLACES }, (_, i) => n ** (PLACES - 1 - i));
export const maxValue = (n: number) => n ** PLACES - 1;
export const digitChar = (d: number) => (d < 10 ? String(d) : String.fromCharCode(55 + d)); // 10 → A … 15 → F

// +1 or −1 with carrying or borrowing: the new digits and the places (indexes) that carried or borrowed.
export function step(digits: number[], n: number, by: 1 | -1): { digits: number[]; changed: number[] } | null {
  const v = valueOf(digits, n) + by;
  if (v < 0 || v > maxValue(n)) return null;
  const next = digitsOf(v, n);
  const changed = next.flatMap((d, i) => (d !== digits[i] && i !== PLACES - 1 ? [i] : []));
  return { digits: next, changed };
}

// Changing the base keeps the value when it fits in 5 places; otherwise the number becomes 0.
export function rebase(digits: number[], n: number, n2: number): { digits: number[]; fits: boolean } {
  const v = valueOf(digits, n);
  return v <= maxValue(n2) ? { digits: digitsOf(v, n2), fits: true } : { digits: digitsOf(0, n2), fits: false };
}
