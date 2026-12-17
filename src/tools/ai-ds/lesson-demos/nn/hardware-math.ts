// The numbers behind nn/hardware's demos (./hardware.tsx), apart so that the tests can check them
// (../../hardware-demo.test.mjs). Made-up times for the explanation.

// parallel-workers: device A (CPU-like) takes 1 unit for one calculation, B (GPU-like) 4. 1000 independent multiplications
// take ⌈1000 / cores⌉ rounds; 1000 chained steps take 1000 rounds whatever the cores.
export const JOBS = 1000;
export const UNIT = { a: 1, b: 4 } as const;
export const A_CORES = [1, 2, 4, 8, 16, 32, 64] as const;
export const B_CORES = [64, 128, 256, 512, 1024, 2048, 4096] as const;
export type Work = 'independent' | 'chain';

export function time(work: Work, cores: number, unit: number) {
  const c = Math.max(1, Math.floor(cores));
  return (work === 'chain' ? JOBS : Math.ceil(JOBS / c)) * unit;
}

// A bar's length: the longest time fills `full`; a bar that would be under a pixel is drawn 2px wide.
export function barWidth(t: number, longest: number, full: number) {
  if (!(longest > 0) || !(t > 0)) return 0;
  const x = t / longest * full;
  return x < 1 ? 2 : x;
}

// cpu-gpu-sort: the eight cards, where each fits, and why.
export type Side = 'cpu' | 'gpu';
export const CARDS: readonly { text: string; answer: Side; why: string }[] = [
  { text: '大きな行列どうしの積', answer: 'gpu', why: '各成分は独立した「掛けて足す」の繰り返しで、同じ計算が大量にある' },
  { text: 'ミニバッチの順伝播・逆伝播', answer: 'gpu', why: '中身は行列演算で、サンプルごと・成分ごとの同じ計算を並べて同時にできる' },
  { text: '多数の画像への同じ畳み込み', answer: 'gpu', why: '画像ごと・位置ごとに独立した同じ計算が大量にある' },
  { text: 'ファイルからの学習データの読み込み', answer: 'cpu', why: 'ファイルやディスクとのやり取りで、OS を通す順番のある処理' },
  { text: '条件分岐の多いルール判定', answer: 'cpu', why: '分岐ごとに処理が変わり、同じ計算を並べにくい' },
  { text: 'OS とプログラム全体の制御', answer: 'cpu', why: '分岐と順番に依存する処理で、全体を取り仕切る役目' },
  { text: 'GPU への処理の指示', answer: 'cpu', why: 'どの計算をいつ GPU に送るかを決める制御の仕事' },
  { text: '前の結果を使って1歩ずつ進む計算', answer: 'cpu', why: '前の結果を待つ順番のある計算で、コアを増やしても同時にできない' },
];

// Where a card is: not sorted yet, or on one side (each card has its own two buttons, CPU and GPU・TPU).
export type Place = 'none' | Side;

// The order the cards are shown in: a shuffle that depends only on the round (0 at first, one more for each "やり直す"), so
// that the server and the browser draw the same order and the answers cannot be read off the list (CARDS has the GPU cards
// first). Fisher-Yates with a small seeded generator (mulberry32).
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function cardOrder(round: number) {
  const random = seeded(0x9e3779b9 + (round + 2) * 7919);
  const order = Array.from({ length: CARDS.length }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// The cores halved or doubled: the index one step down or up the list, within it.
export const coreStep = (index: number, by: -1 | 1, length: number) => Math.max(0, Math.min(length - 1, index + by));
