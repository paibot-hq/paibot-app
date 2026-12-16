// The numbers behind apps/deep-rl's td-target demo (./deep-rl.tsx), apart so that the tests can check them
// (../../deep-rl-demo.test.mjs). A transition (s, a, r, s'): the TD target y from the Q values of s' (three actions).

export type Method = 'dqn' | 'double';

// The first index of the largest value (a tie goes to the smaller action number), and whether there was a tie for it.
export function argmaxFirst(values: readonly number[]) {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best] + 1e-12) best = i;
  const tied = values.some((v, i) => i !== best && Math.abs(v - values[best]) <= 1e-12);
  return { index: best, tied };
}

export interface TdTarget {
  y: number;
  // The action whose value enters y (null at a terminal s'), the column it was chosen in, whether that choice broke a tie.
  chosen: number | null;
  chosenIn: 'target' | 'online' | null;
  tied: boolean;
  bootstrap: number; // the Q value used: Q_target(s', chosen); 0 when terminal
  error: number; // y − Q(s, a; θ)
  squared: number; // (y − Q)²
}

// Standard DQN: y = r + γ max_a' Q_target(s', a'). Double DQN: the online network picks a* = argmax Q_online(s', ·), the target
// network values it, y = r + γ Q_target(s', a*). A terminal s' has no future: y = r.
export function tdTarget({ r, gamma, online, target, method, terminal, q }: {
  r: number; gamma: number; online: readonly number[]; target: readonly number[]; method: Method; terminal: boolean; q: number;
}): TdTarget {
  let y = r, chosen: number | null = null, chosenIn: TdTarget['chosenIn'] = null, tied = false, bootstrap = 0;
  if (!terminal) {
    const pick = argmaxFirst(method === 'double' ? online : target);
    chosen = pick.index;
    chosenIn = method === 'double' ? 'online' : 'target';
    tied = pick.tied;
    bootstrap = target[chosen];
    y = r + gamma * bootstrap;
  }
  // Rounded to the slider steps' grain (0.5 × 0.01), so that 1 + 0.9 × 4 reads 4.6, not 4.6000000000000005.
  y = Math.round(y * 1e6) / 1e6;
  const error = Math.round((y - q) * 1e6) / 1e6;
  return { y, chosen, chosenIn, tied, bootstrap, error, squared: Math.round(error * error * 1e6) / 1e6 };
}

// A number with up to `digits` decimals and no trailing zeros, "−" for minus and never "−0": 4.6, 2.8, −0.495.
export function num(x: number, digits = 3) {
  const s = (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits);
  return (s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace('-', '−');
}
