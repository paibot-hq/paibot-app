// The numbers behind nn/optimizers's valley-race demo (./optimizers.tsx), apart so that the tests can check them
// (../../optimizers-demo.test.mjs). The long valley L(w₁, w₂) = ½(w₁² + 20 w₂²), every method from (−4, 1).

export type Method = 'sgd' | 'momentum' | 'rmsprop' | 'adam';
export type W = [number, number];
export const START: W = [-4, 1];
export const BLOW_UP = 100; // |w₁| or |w₂| beyond this: diverged
export const RHO = 0.9, BETA1 = 0.9, BETA2 = 0.999, EPS = 1e-8;

export const loss = ([a, b]: readonly number[]) => 0.5 * (a * a + 20 * b * b);
export const grad = ([a, b]: readonly number[]): W => [a, 20 * b];

// The path after 0..steps steps (it stops at the step that diverged), and that step.
export function run(method: Method, eta: number, alpha: number, steps: number) {
  const path: W[] = [[...START]];
  let w: W = [...START], v: W = [0, 0], h: W = [0, 0], m1: W = [0, 0], m2: W = [0, 0];
  let diverged: number | null = null;
  for (let t = 1; t <= steps; t++) {
    const g = grad(w);
    if (method === 'sgd') w = [w[0] - eta * g[0], w[1] - eta * g[1]];
    else if (method === 'momentum') {
      v = [alpha * v[0] - eta * g[0], alpha * v[1] - eta * g[1]];
      w = [w[0] + v[0], w[1] + v[1]];
    } else if (method === 'rmsprop') {
      h = [RHO * h[0] + (1 - RHO) * g[0] ** 2, RHO * h[1] + (1 - RHO) * g[1] ** 2];
      w = [w[0] - eta * g[0] / (Math.sqrt(h[0]) + EPS), w[1] - eta * g[1] / (Math.sqrt(h[1]) + EPS)];
    } else {
      m1 = [BETA1 * m1[0] + (1 - BETA1) * g[0], BETA1 * m1[1] + (1 - BETA1) * g[1]];
      m2 = [BETA2 * m2[0] + (1 - BETA2) * g[0] ** 2, BETA2 * m2[1] + (1 - BETA2) * g[1] ** 2];
      const c1 = 1 - BETA1 ** t, c2 = 1 - BETA2 ** t;
      w = [w[0] - eta * (m1[0] / c1) / (Math.sqrt(m2[0] / c2) + EPS), w[1] - eta * (m1[1] / c1) / (Math.sqrt(m2[1] / c2) + EPS)];
    }
    if (!(Math.abs(w[0]) <= BLOW_UP && Math.abs(w[1]) <= BLOW_UP)) { diverged = t; break; }
    path.push([...w]);
  }
  const last = path[path.length - 1];
  return { path, diverged, loss: loss(last), last };
}
