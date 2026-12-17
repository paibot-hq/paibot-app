// The numbers behind apps/efficiency's distill-temperature demo (./efficiency.tsx), apart so that the tests can check them
// (../../efficiency-demo.test.mjs): the teacher's softened probabilities in knowledge distillation.

// q_i = exp(z_i/T) / Σ_j exp(z_j/T), the largest z_i/T taken off first.
export function softTargets(z: readonly number[], T: number) {
  if (!z.length) return [];
  const t = Math.max(T, 1e-9), s = z.map(x => x / t), top = Math.max(...s);
  const e = s.map(x => Math.exp(x - top)), sum = e.reduce((a, b) => a + b, 0);
  return e.map(x => x / sum);
}

// −Σ q ln q (natural log), a term with q = 0 counted as 0. At most ln n.
export const entropy = (q: readonly number[]) => -q.reduce((sum, x) => sum + (x > 0 ? x * Math.log(x) : 0), 0);
