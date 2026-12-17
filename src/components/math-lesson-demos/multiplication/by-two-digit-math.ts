// multiplication/by-two-digit's area demo: p × q as p × (tens of q) + p × (ones of q).

export function partials(p: number, q: number) {
  const tens = Math.floor(q / 10) * 10, ones = q % 10;
  return { tens, ones, top: p * tens, bottom: p * ones, total: p * q };
}

// The column method's two rows: p × (ones digit), and p × (tens digit) written one place to the left (its 0 left out).
export function columnRows(p: number, q: number) {
  const { tens, ones } = partials(p, q);
  return { first: p * ones, second: p * (tens / 10) };
}
