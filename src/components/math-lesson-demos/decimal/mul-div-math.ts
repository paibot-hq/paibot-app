// decimal/mul-div's area-grid demo: a m × b m with a and b in tenths, counted as 0.01 m² squares.

// A tenths (a whole number) as a decimal: 16 → "1.6", 5 → "0.5", 20 → "2".
export const tenths = (t: number) => (t % 10 ? `${Math.floor(t / 10)}.${t % 10}` : String(t / 10));

// The area of A tenths × B tenths: N squares of 0.01 m², written with two decimal places ("3.68", "0.06", "3.00") and
// then with the zeros at the right end dropped ("3", "0.1").
export function area(A: number, B: number) {
  const N = A * B;
  const raw = `${Math.floor(N / 100)}.${String(N % 100).padStart(2, '0')}`;
  const trimmed = raw.replace(/0+$/, '').replace(/\.$/, '');
  return { N, raw, trimmed, under100: N < 100, trailing: raw !== trimmed };
}
