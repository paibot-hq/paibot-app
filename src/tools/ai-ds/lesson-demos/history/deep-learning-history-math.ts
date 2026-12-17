// The numbers behind history/deep-learning-history's demos (./deep-learning-history.tsx), apart so that the tests can
// check them (../../deep-learning-history-demo.test.mjs).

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

export interface Event { id: string; label: string; year: number; novelty: string }

export const EVENTS: readonly Event[] = [
  { id: 'neocognitron', label: 'ネオコグニトロンの発表', year: 1980, novelty: 'S 細胞と C 細胞の層を重ね、位置がずれても同じパターンを認識できる階層型ネットワークを示した。' },
  { id: 'lenet', label: 'LeNet の論文', year: 1998, novelty: '畳み込み層とプーリング層を誤差逆伝播法で学習させ、手書き数字の認識を実用の水準にした。' },
  { id: 'pretraining', label: '層ごとの事前学習で深いネットワークを学習', year: 2006, novelty: '1層ずつ教師なしで学習してから全体を調整し、それまで難しかった深いネットワークの学習を可能にした。' },
  { id: 'alexnet', label: 'AlexNet が ILSVRC で優勝', year: 2012, novelty: '特徴量を学習する深い CNN が、人の設計した特徴量の手法に大差をつけた。' },
  { id: 'resnet', label: 'ResNet が ILSVRC で優勝', year: 2015, novelty: '入力を足し戻すスキップ接続で、100 層を超える深いネットワークでも学習できるようにした。' },
  { id: 'alphago', label: 'AlphaGo がイ・セドルに勝つ', year: 2016, novelty: '深いネットワークとモンテカルロ木探索・強化学習を組み合わせ、囲碁でトップ棋士に勝った。' },
  { id: 'transformer', label: 'Transformer の提案', year: 2017, novelty: '再帰を使わず Attention だけで系列を扱い、並列に学習できるようにした。' },
  { id: 'bert', label: 'BERT の登場', year: 2018, novelty: '大量の文章で事前学習した Transformer を、少しの追加学習で多くの言語タスクに使えるようにした。' },
  { id: 'gpt3', label: 'GPT-3 の発表', year: 2020, novelty: '1750 億個のパラメータを持ち、追加の学習なしに数個の例を示すだけで多くのタスクをこなした（few-shot）。' },
  { id: 'chatgpt', label: 'ChatGPT の公開', year: 2022, novelty: '人間のフィードバックによる強化学習（RLHF）で対話向けに調整され、広く一般に使われた。' },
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
