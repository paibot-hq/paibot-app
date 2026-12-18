// The numbers behind nn/hardware's demos (./hardware.tsx), apart so that the tests can check them
// (../../hardware-demo.test.mjs). Made-up times for the explanation.

import type { Lang } from '../lang';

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
export const CARDS: readonly { text: Record<Lang, string>; answer: Side; why: Record<Lang, string> }[] = [
  { answer: 'gpu',
    text: { ja: '大きな行列どうしの積', en: 'Multiplying two large matrices', zh: '两个大矩阵相乘' },
    why: { ja: '各成分は独立した「掛けて足す」の繰り返しで、同じ計算が大量にある', en: 'each entry is an independent round of "multiply and add", so there are huge numbers of the same calculation', zh: '每个元素都是独立地重复“相乘再相加”，相同的计算数量巨大' } },
  { answer: 'gpu',
    text: { ja: 'ミニバッチの順伝播・逆伝播', en: 'The forward and backward passes of a mini-batch', zh: '小批量的前向传播和反向传播' },
    why: { ja: '中身は行列演算で、サンプルごと・成分ごとの同じ計算を並べて同時にできる', en: 'inside they are matrix operations, so the same calculation for each sample and each entry can be lined up and done at the same time', zh: '内部是矩阵运算，每个样本、每个元素的相同计算可以并排同时进行' } },
  { answer: 'gpu',
    text: { ja: '多数の画像への同じ畳み込み', en: 'The same convolution on many images', zh: '对大量图像做相同的卷积' },
    why: { ja: '画像ごと・位置ごとに独立した同じ計算が大量にある', en: 'there are huge numbers of the same independent calculation, one for each image and each position', zh: '每张图像、每个位置都有大量独立的相同计算' } },
  { answer: 'cpu',
    text: { ja: 'ファイルからの学習データの読み込み', en: 'Loading training data from files', zh: '从文件读取训练数据' },
    why: { ja: 'ファイルやディスクとのやり取りで、OS を通す順番のある処理', en: 'it talks to files and disks through the OS, work that has to go in order', zh: '要与文件和磁盘打交道，是经由操作系统、按顺序进行的处理' } },
  { answer: 'cpu',
    text: { ja: '条件分岐の多いルール判定', en: 'Rule checks with many branches', zh: '条件分支很多的规则判断' },
    why: { ja: '分岐ごとに処理が変わり、同じ計算を並べにくい', en: 'what runs changes with each branch, so the same calculation is hard to line up', zh: '每个分支的处理都不同，很难把相同的计算并排起来' } },
  { answer: 'cpu',
    text: { ja: 'OS とプログラム全体の制御', en: 'Controlling the OS and the whole program', zh: '控制操作系统和整个程序' },
    why: { ja: '分岐と順番に依存する処理で、全体を取り仕切る役目', en: 'work that depends on branches and order; its job is to run the whole show', zh: '是依赖分支和顺序的处理，承担统管全局的职责' } },
  { answer: 'cpu',
    text: { ja: 'GPU への処理の指示', en: 'Telling the GPU what to compute', zh: '向 GPU 发出处理指令' },
    why: { ja: 'どの計算をいつ GPU に送るかを決める制御の仕事', en: 'a control job: deciding which calculation goes to the GPU and when', zh: '是决定把哪些计算在何时送给 GPU 的控制工作' } },
  { answer: 'cpu',
    text: { ja: '前の結果を使って1歩ずつ進む計算', en: 'A calculation that goes 1 step at a time, using the previous result', zh: '利用前一步结果、一步一步推进的计算' },
    why: { ja: '前の結果を待つ順番のある計算で、コアを増やしても同時にできない', en: 'each step waits for the previous result, so more cores cannot run it at the same time', zh: '是要等待前一步结果的有顺序的计算，增加核心也无法同时进行' } },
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
