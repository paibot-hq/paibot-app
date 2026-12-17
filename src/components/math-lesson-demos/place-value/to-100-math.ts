// place-value/to-100's bundle demo: the blocks on the figure, each with a key that stays the same while it moves (so a
// loose block slides into its rod). Ten loose blocks become a rod; a rod is broken into ten when one is taken away and
// there is no loose block.

export interface Blocks { rods: string[][]; loose: string[]; next: number }
export interface Step { shown: Blocks; final: Blocks }

const fresh = (b: Blocks, count: number) => {
  const keys = Array.from({ length: count }, (_, i) => `b${b.next + i}`);
  return { keys, next: b.next + count };
};

export const countOf = (b: Blocks) => b.rods.length * 10 + b.loose.length;

export function blocksOf(n: number): Blocks {
  const rods: string[][] = [];
  let next = 0;
  for (let r = 0; r < Math.floor(n / 10); r++) rods.push(Array.from({ length: 10 }, () => `b${next++}`));
  const loose = Array.from({ length: n % 10 }, () => `b${next++}`);
  return { rods, loose, next };
}

// What a figure still moving ends as, for the number n: extra loose blocks taken away, ten loose ones made a rod.
export function settle(b: Blocks, n: number): Blocks {
  let loose = b.loose;
  const extra = countOf(b) - n;
  if (extra > 0) loose = loose.slice(0, Math.max(0, loose.length - extra));
  if (loose.length === 10) return { rods: [...b.rods, loose], loose: [], next: b.next };
  return loose === b.loose ? b : { ...b, loose };
}

export function addOne(b: Blocks): Step {
  const { keys, next } = fresh(b, 1);
  const shown = { rods: b.rods, loose: [...b.loose, ...keys], next };
  return { shown, final: settle(shown, countOf(shown)) };
}

export function removeOne(b: Blocks): Step {
  if (b.loose.length) {
    const final = { ...b, loose: b.loose.slice(0, -1) };
    return { shown: final, final };
  }
  if (!b.rods.length) return { shown: b, final: b };
  const shown = { rods: b.rods.slice(0, -1), loose: b.rods[b.rods.length - 1], next: b.next };
  return { shown, final: { ...shown, loose: shown.loose.slice(0, -1) } };
}

export function addTen(b: Blocks): Step {
  const { keys, next } = fresh(b, 10);
  const final = { rods: [...b.rods, keys], loose: b.loose, next };
  return { shown: final, final };
}
