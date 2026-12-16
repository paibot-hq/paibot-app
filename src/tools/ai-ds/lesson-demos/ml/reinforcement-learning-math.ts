// The numbers behind ml/reinforcement-learning's bandit demo (./reinforcement-learning.tsx), apart so that the tests can check
// them (../../reinforcement-learning-demo.test.mjs). Three Bernoulli arms (0.3, 0.5, 0.6) played by ε-greedy: with probability
// ε any arm at random, otherwise the arm with the largest sample mean (0 before it is pulled; a tie broken at random).
// The random numbers come from a seeded generator whose state is a plain number, so that a run can be replayed.

export const ARMS = [0.3, 0.5, 0.6] as const;
export const BEST_ARM = 2;

// One step of mulberry32: [a number in [0, 1), the next state].
export function rand(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}

export interface Bandit {
  counts: number[]; // pulls of each arm
  sums: number[]; // rewards of each arm
  cumulative: number[]; // the total reward after each pull
  bestPulls: number; // pulls of the best arm
  rng: number; // the generator's state
}

export const start = (seed: number, arms = ARMS.length): Bandit =>
  ({ counts: Array(arms).fill(0), sums: Array(arms).fill(0), cumulative: [], bestPulls: 0, rng: seed >>> 0 });

export const estimates = (b: Bandit) => b.counts.map((n, i) => n ? b.sums[i] / n : 0);
export const total = (b: Bandit) => b.cumulative.length ? b.cumulative[b.cumulative.length - 1] : 0;
export const pulls = (b: Bandit) => b.cumulative.length;

// The arms whose estimate is the largest.
export function greedyArms(b: Bandit) {
  const e = estimates(b), m = Math.max(...e);
  return e.flatMap((x, i) => x === m ? [i] : []);
}

// The probability that the greedy arm (when it is one arm) is chosen next: 1 − ε + ε/K.
export const greedyChance = (epsilon: number, arms = ARMS.length) => 1 - epsilon + epsilon / arms;

export const clampEpsilon = (x: number) => Math.min(1, Math.max(0, Math.round((Number.isFinite(x) ? x : 0) * 20) / 20));

export function pull(b: Bandit, epsilon: number, probs: readonly number[] = ARMS, best = BEST_ARM): Bandit {
  let state = b.rng, u: number;
  [u, state] = rand(state);
  let arm: number;
  if (u < epsilon) {
    [u, state] = rand(state);
    arm = Math.min(probs.length - 1, Math.floor(u * probs.length));
  } else {
    const ties = greedyArms(b);
    [u, state] = rand(state);
    arm = ties[Math.min(ties.length - 1, Math.floor(u * ties.length))];
  }
  [u, state] = rand(state);
  const reward = u < probs[arm] ? 1 : 0;
  const counts = b.counts.slice(), sums = b.sums.slice();
  counts[arm] += 1; sums[arm] += reward;
  return { counts, sums, cumulative: [...b.cumulative, total(b) + reward], bestPulls: b.bestPulls + (arm === best ? 1 : 0), rng: state };
}

export function pullMany(b: Bandit, epsilon: number, times: number) {
  let s = b;
  for (let i = 0; i < times; i++) s = pull(s, epsilon);
  return s;
}

// `runs` fresh runs of `times` pulls (seeds seed, seed + 1, …): the mean reward a pull and the mean share of best-arm pulls.
export const AVERAGE_SEED = 37000; // a fixed seed whose 100-run means sit close to those of 20,000 runs
export function averageRuns(epsilon: number, runs = 100, times = 200, seed = AVERAGE_SEED) {
  let reward = 0, best = 0;
  for (let r = 0; r < runs; r++) {
    const s = pullMany(start(seed + r), epsilon, times);
    reward += total(s) / times;
    best += s.bestPulls / times;
  }
  return { reward: reward / runs, best: best / runs };
}

// The first run's seed. With 4, 200 pulls at ε = 0 stick to arm 1 (total 62) while ε = 0.1 finds arm 3 (182 pulls, 113) and
// ε = 1 gets 94, as the text below says; seed 1 would show ε = 0 winning first. "別の乱数で" goes on to 5, where ε = 0 is
// lucky (122), so the luck of one run shows too.
export const FIRST_SEED = 4;
