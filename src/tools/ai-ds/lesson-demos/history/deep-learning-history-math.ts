// The numbers behind history/deep-learning-history's demos (./deep-learning-history.tsx), apart so that the tests can
// check them (../../deep-learning-history-demo.test.mjs).

import type { Lang } from '../lang';

// --- s-c-cells: a neocognitron's S layer (finds a line) and C layer (max over 3×3 blocks), on a 6×12 grid ---------------

export const ROWS = 6, COLS = 12, BLOCK = 3;
export type Pattern = 'vertical' | 'horizontal';

// The columns the line's centre may take: a vertical bar anywhere, a horizontal one (3 cells long) from 1 to 10.
export const colRange = (p: Pattern): [number, number] => (p === 'vertical' ? [0, COLS - 1] : [1, COLS - 2]);
export const clampCol = (p: Pattern, c: number) => { const [lo, hi] = colRange(p); return Math.min(hi, Math.max(lo, Math.round(c))); };

// The input's lit cells [row, col]: a vertical bar in rows 0–2 (centre row 1), a horizontal one in row 1.
export function barCells(p: Pattern, col: number): [number, number][] {
  const c = clampCol(p, col);
  return p === 'vertical' ? [[0, c], [1, c], [2, c]] : [[1, c - 1], [1, c], [1, c + 1]];
}

// The cell an S map lights: the centre of a 3-long line of its own direction that fits the input exactly (the input here is
// always one such bar, so it is that bar's centre, and only in the map of its direction).
export function sCell(map: Pattern, p: Pattern, col: number): [number, number] | null {
  if (map !== p) return null;
  const cells = barCells(p, col);
  const on = (r: number, c: number) => cells.some(([a, b]) => a === r && b === c);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const line = map === 'vertical' ? [[r - 1, c], [r, c], [r + 1, c]] : [[r, c - 1], [r, c], [r, c + 1]];
    if (line.every(([a, b]) => on(a, b))) return [r, c];
  }
  return null;
}

// The C cell (block) an S cell falls in: blocks of 3×3 that do not overlap, 2 rows × 4 columns of them.
export const cCell = (s: [number, number] | null): [number, number] | null => (s ? [Math.floor(s[0] / BLOCK), Math.floor(s[1] / BLOCK)] : null);

export interface Response { s: Record<Pattern, [number, number] | null>; c: Record<Pattern, [number, number] | null> }
export function respond(p: Pattern, col: number): Response {
  const s = { vertical: sCell('vertical', p, col), horizontal: sCell('horizontal', p, col) };
  return { s, c: { vertical: cCell(s.vertical), horizontal: cCell(s.horizontal) } };
}

const same = (a: [number, number] | null, b: [number, number] | null) => (a === null ? b === null : b !== null && a[0] === b[0] && a[1] === b[1]);
// Whether the S layer and the C layer respond differently after a move.
export function changes(a: Response, b: Response) {
  return {
    s: !same(a.s.vertical, b.s.vertical) || !same(a.s.horizontal, b.s.horizontal),
    c: !same(a.c.vertical, b.c.vertical) || !same(a.c.horizontal, b.c.horizontal),
  };
}

// --- timeline-sort: ten events of deep learning's history, put in order ---------------------------------------------------

export interface Event { id: string; label: Readonly<Record<Lang, string>>; year: number; novelty: Readonly<Record<Lang, string>> }

export const EVENTS: readonly Event[] = [
  { id: 'neocognitron', year: 1980,
    label: { ja: 'ネオコグニトロンの発表', en: 'The neocognitron is published', zh: '神经认知机发表' },
    novelty: { ja: 'S 細胞と C 細胞の層を重ね、位置がずれても同じパターンを認識できる階層型ネットワークを示した。',
      en: 'Stacked layers of S cells and C cells, showing a hierarchical network that recognizes the same pattern even when its position shifts.',
      zh: '叠加 S 细胞层和 C 细胞层，展示了即使位置偏移也能识别相同模式的层次型网络。' } },
  { id: 'lenet', year: 1998,
    label: { ja: 'LeNet の論文', en: 'The LeNet paper', zh: 'LeNet 的论文' },
    novelty: { ja: '畳み込み層とプーリング層を誤差逆伝播法で学習させ、手書き数字の認識を実用の水準にした。',
      en: 'Trained convolutional and pooling layers with backpropagation, bringing handwritten digit recognition to a practical level.',
      zh: '用误差反向传播训练卷积层和池化层，使手写数字识别达到了实用水平。' } },
  { id: 'pretraining', year: 2006,
    label: { ja: '層ごとの事前学習で深いネットワークを学習', en: 'Deep networks trained with layer-by-layer pre-training', zh: '通过逐层预训练来训练深层网络' },
    novelty: { ja: '1層ずつ教師なしで学習してから全体を調整し、それまで難しかった深いネットワークの学習を可能にした。',
      en: 'Trained one layer at a time without labels, then tuned the whole network, making deep networks trainable, which had been hard until then.',
      zh: '先一层一层地进行无监督学习，再调整整体，使此前难以实现的深层网络训练成为可能。' } },
  { id: 'alexnet', year: 2012,
    label: { ja: 'AlexNet が ILSVRC で優勝', en: 'AlexNet wins ILSVRC', zh: 'AlexNet 在 ILSVRC 夺冠' },
    novelty: { ja: '特徴量を学習する深い CNN が、人の設計した特徴量の手法に大差をつけた。',
      en: 'A deep CNN that learns its own features beat the methods using human-designed features by a wide margin.',
      zh: '学习特征的深层 CNN，大幅领先于使用人工设计特征的方法。' } },
  { id: 'resnet', year: 2015,
    label: { ja: 'ResNet が ILSVRC で優勝', en: 'ResNet wins ILSVRC', zh: 'ResNet 在 ILSVRC 夺冠' },
    novelty: { ja: '入力を足し戻すスキップ接続で、100 層を超える深いネットワークでも学習できるようにした。',
      en: 'Skip connections that add the input back made it possible to train networks deeper than 100 layers.',
      zh: '通过把输入加回来的跳跃连接，使超过 100 层的深层网络也能训练。' } },
  { id: 'alphago', year: 2016,
    label: { ja: 'AlphaGo がイ・セドルに勝つ', en: 'AlphaGo beats Lee Sedol', zh: 'AlphaGo 战胜李世石' },
    novelty: { ja: '深いネットワークとモンテカルロ木探索・強化学習を組み合わせ、囲碁でトップ棋士に勝った。',
      en: 'Combined deep networks with Monte Carlo tree search and reinforcement learning, and beat a top player at Go.',
      zh: '把深层网络与蒙特卡洛树搜索、强化学习结合起来，在围棋上战胜了顶尖棋手。' } },
  { id: 'transformer', year: 2017,
    label: { ja: 'Transformer の提案', en: 'The Transformer is proposed', zh: 'Transformer 被提出' },
    novelty: { ja: '再帰を使わず Attention だけで系列を扱い、並列に学習できるようにした。',
      en: 'Handled sequences with attention alone, without recurrence, so that training can run in parallel.',
      zh: '不使用循环，只用注意力（Attention）处理序列，使训练可以并行进行。' } },
  { id: 'bert', year: 2018,
    label: { ja: 'BERT の登場', en: 'BERT appears', zh: 'BERT 问世' },
    novelty: { ja: '大量の文章で事前学習した Transformer を、少しの追加学習で多くの言語タスクに使えるようにした。',
      en: 'Made a Transformer pre-trained on large amounts of text usable for many language tasks with a little additional training.',
      zh: '让用大量文本预训练过的 Transformer，只需少量追加训练就能用于许多语言任务。' } },
  { id: 'gpt3', year: 2020,
    label: { ja: 'GPT-3 の発表', en: 'GPT-3 is announced', zh: 'GPT-3 发布' },
    novelty: { ja: '1750 億個のパラメータを持ち、追加の学習なしに数個の例を示すだけで多くのタスクをこなした（few-shot）。',
      en: 'With 175 billion parameters, it handled many tasks without additional training, just by being shown a few examples (few-shot).',
      zh: '拥有 1750 亿个参数，无需额外训练，只要给出几个示例就能完成许多任务（few-shot）。' } },
  { id: 'chatgpt', year: 2022,
    label: { ja: 'ChatGPT の公開', en: 'ChatGPT is released', zh: 'ChatGPT 公开发布' },
    novelty: { ja: '人間のフィードバックによる強化学習（RLHF）で対話向けに調整され、広く一般に使われた。',
      en: 'Tuned for conversation with reinforcement learning from human feedback (RLHF), it came into wide public use.',
      zh: '通过基于人类反馈的强化学习（RLHF）针对对话进行了调整，被大众广泛使用。' } },
];

export type TimelineSet = 'image' | 'language' | 'all';
export const SET_IDS: Readonly<Record<TimelineSet, readonly string[]>> = {
  image: ['neocognitron', 'lenet', 'alexnet', 'resnet'],
  language: ['transformer', 'bert', 'gpt3', 'chatgpt'],
  all: EVENTS.map(e => e.id),
};
// The order each set starts in: mixed so that no card is in its place.
export const START_ORDER: Readonly<Record<TimelineSet, readonly string[]>> = {
  image: ['alexnet', 'neocognitron', 'resnet', 'lenet'],
  language: ['bert', 'chatgpt', 'transformer', 'gpt3'],
  all: ['bert', 'alexnet', 'chatgpt', 'neocognitron', 'alphago', 'lenet', 'gpt3', 'resnet', 'pretraining', 'transformer'],
};

export const eventById = (id: string) => EVENTS.find(e => e.id === id)!;

// The right order of a set: oldest first.
export const rightOrder = (ids: readonly string[]) => [...ids].sort((a, b) => eventById(a).year - eventById(b).year);

// Which positions hold the right card.
export function grade(order: readonly string[]): boolean[] {
  const right = rightOrder(order);
  return order.map((id, i) => id === right[i]);
}

// The order with the card at `from` moved to `to`.
export function move<T>(order: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return [...order];
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
