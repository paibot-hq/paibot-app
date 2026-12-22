// The runs of the sorting demos (./sorting.tsx). cardRun: the three simple sorts over seven cards, two of them equal, one
// comparison or move a state. race: how many comparisons each of the six sorts makes, counted by sorting.

export interface Card { value: number; tag?: 'a' | 'b' }
export const cardName = (card: Card) => `${card.value}${card.tag ?? ''}`;
export type Simple = 'selection' | 'insertion' | 'bubble';
// The cards on the table (null: the gap the held card leaves), which are being compared (`now`), have just moved (`moved`) or are in
// their final place (`done`), all 0-based; the card in the hand.
export interface CardState {
  cards: (Card | null)[]; held: Card | null; now: number[]; moved: number[]; done: number[];
  compared: number; moves: number; say: string; end: boolean;
}

const A: Card = { value: 5, tag: 'a' }, B: Card = { value: 5, tag: 'b' };
const c = (value: number): Card => ({ value });
export const HANDS = {
  mixed: [A, c(2), c(8), B, c(1), c(7), c(3)],
  nearly: [c(1), c(2), A, c(3), B, c(7), c(8)],
  reversed: [c(8), c(7), A, B, c(3), c(2), c(1)],
} as const satisfies Record<string, readonly Card[]>;
export type Hand = keyof typeof HANDS;

export function cardRun(method: Simple, start: readonly Card[]): CardState[] {
  const a: (Card | null)[] = [...start], n = a.length, states: CardState[] = [];
  let compared = 0, moves = 0, held: Card | null = null, done: number[] = [];
  const push = (say: string, now: number[] = [], moved: number[] = []) =>
    states.push({ cards: [...a], held, now, moved, done: [...done], compared, moves, say, end: false });
  const at = (k: number) => a[k] as Card;
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  push('「1手進む」で、1回の見比べ、1回の移動ずつ進みます。');
  if (method === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let least = i;
      for (let j = i + 1; j < n; j++) {
        compared++;
        const smaller = at(j).value < at(least).value, old = cardName(at(least));
        const pair = [least, j];
        if (smaller) least = j;
        push(smaller ? `${cardName(at(j))} は ${old} より小さい。いちばん小さい札の候補を ${cardName(at(j))} に替えます。` : `${cardName(at(j))} は ${old} より小さくない。候補は ${old} のままです。`, pair);
      }
      if (least !== i) {
        [a[i], a[least]] = [a[least], a[i]];
        moves++;
        done = range(0, i + 1);
        push(`いちばん小さい ${cardName(at(i))} を、残りの先頭にあった ${cardName(at(least))} と入れ替えました。`, [], [i, least]);
      } else {
        done = range(0, i + 1);
        push(`残りでいちばん小さいのは、もう先頭にある ${cardName(at(i))}。動かしません。`, [], []);
      }
    }
  } else if (method === 'insertion') {
    for (let i = 1; i < n; i++) {
      const card = at(i);
      held = card; a[i] = null;
      push(`${cardName(card)} を手に取ります。左の札は、もう順番に並んでいます。`);
      let j = i - 1;
      while (j >= 0) {
        compared++;
        const left = at(j);
        if (left.value <= card.value) { push(`${cardName(left)} は ${cardName(card)} より大きくない。ここで止まります。`, [j]); break; }
        a[j + 1] = left; a[j] = null; moves++;
        push(`${cardName(left)} は ${cardName(card)} より大きいので、右へ1つずらします。`, [], [j + 1]);
        j--;
      }
      a[j + 1] = card; held = null;
      push(`${cardName(card)} を、空いた${j + 2}番目に入れました。`, [], [j + 1]);
    }
  } else {
    for (let last = n - 1; last >= 1; last--) {
      for (let j = 0; j < last; j++) {
        compared++;
        const [left, right] = [at(j), at(j + 1)];
        if (left.value > right.value) {
          a[j] = right; a[j + 1] = left; moves++;
          push(`${cardName(left)} は右の ${cardName(right)} より大きいので、入れ替えます。`, [], [j, j + 1]);
        } else push(`${cardName(left)} は右の ${cardName(right)} より大きくない。そのままです。`, [j, j + 1]);
      }
      done = range(last, n);
      states[states.length - 1].done = [...done];
    }
  }
  done = range(0, n);
  push('');
  const final = states[states.length - 1];
  final.end = true;
  final.say = isStable(a as Card[]) ? '並び終えました。5a と 5b の順番は、もとのままです。' : '並び終えました。でも、5b が 5a より先になりました。もとの順番がくずれています。';
  return states;
}
export const isStable = (cards: readonly Card[]) => cards.findIndex(x => x.tag === 'a') < cards.findIndex(x => x.tag === 'b');

export type Method = 'selection' | 'insertion' | 'bubble' | 'merge' | 'heap' | 'quick';
export type Order = 'mixed' | 'sorted' | 'reversed';
export type Pivot = 'first' | 'middle';

export function numbers(n: number, order: Order): number[] {
  const xs = Array.from({ length: n }, (_, k) => order === 'reversed' ? n - k : k + 1);
  if (order === 'mixed') {
    let seed = 2026;
    for (let i = n - 1; i > 0; i--) {
      seed = seed * 48271 % 2147483647;
      const j = seed % (i + 1);
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
  }
  return xs;
}

// Each sort as the lesson's program does it: the sorted numbers and how many times two of them were compared.
export function sortCounting(method: Method, input: readonly number[], pivot: Pivot = 'first'): { sorted: number[]; compared: number } {
  let a = [...input], compared = 0;
  const n = a.length;
  const less = (x: number, y: number) => { compared++; return x < y; };
  const swap = (i: number, j: number) => { [a[i], a[j]] = [a[j], a[i]]; };
  if (method === 'selection') for (let i = 0; i < n - 1; i++) {
    let least = i;
    for (let j = i + 1; j < n; j++) if (less(a[j], a[least])) least = j;
    swap(i, least);
  }
  if (method === 'insertion') for (let i = 1; i < n; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0 && less(x, a[j])) { a[j + 1] = a[j]; j--; }
    a[j + 1] = x;
  }
  if (method === 'bubble') for (let last = n - 1; last >= 1; last--) for (let j = 0; j < last; j++) if (less(a[j + 1], a[j])) swap(j, j + 1);
  if (method === 'merge') {
    const sort = (xs: number[]): number[] => {
      if (xs.length <= 1) return xs;
      const half = xs.length >> 1, left = sort(xs.slice(0, half)), right = sort(xs.slice(half)), out: number[] = [];
      let i = 0, j = 0;
      while (i < left.length && j < right.length) out.push(less(right[j], left[i]) ? right[j++] : left[i++]);
      return [...out, ...left.slice(i), ...right.slice(j)];
    };
    a = sort(a);
  }
  if (method === 'heap') {
    const sift = (top: number, last: number) => {
      let p = top;
      while (2 * p <= last) {
        let child = 2 * p;
        if (child + 1 <= last && less(a[child - 1], a[child])) child++;
        if (!less(a[p - 1], a[child - 1])) return;
        swap(p - 1, child - 1);
        p = child;
      }
    };
    for (let i = n >> 1; i >= 1; i--) sift(i, n);
    for (let i = n; i >= 2; i--) { swap(0, i - 1); sift(1, i - 1); }
  }
  if (method === 'quick') {
    const sort = (left: number, right: number) => {
      if (left >= right) return;
      if (pivot === 'middle') swap(left, (left + right) >> 1);
      let m = left;
      for (let i = left + 1; i <= right; i++) if (less(a[i], a[left])) swap(++m, i);
      swap(left, m);
      sort(left, m - 1);
      sort(m + 1, right);
    };
    sort(0, n - 1);
  }
  return { sorted: a, compared };
}

export const METHODS: readonly { id: Method; name: string }[] = [
  { id: 'selection', name: '選択' }, { id: 'insertion', name: '挿入' }, { id: 'bubble', name: 'バブル' },
  { id: 'merge', name: 'マージ' }, { id: 'heap', name: 'ヒープ' }, { id: 'quick', name: 'クイック' },
];
export function race(n: number, order: Order, pivot: Pivot): { id: Method; name: string; compared: number }[] {
  const input = numbers(n, order);
  return METHODS.map(method => ({ ...method, compared: sortCounting(method.id, input, pivot).compared }));
}
