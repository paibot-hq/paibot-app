// The numbers behind data/bias' demos (./bias.tsx), apart so that the tests can check them (../../bias-demo.test.mjs).

// A small seeded random number generator (mulberry32), so that a seed always draws the same survey.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A draw from Binomial(n, p): exactly (n Bernoulli trials) up to 2000, the normal approximation above (rounded, kept in 0..n).
export function binomial(n: number, p: number, random: () => number) {
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;
  if (n <= 2000) {
    let k = 0;
    for (let i = 0; i < n; i++) if (random() < p) k += 1;
    return k;
  }
  const u = Math.max(1e-12, random()), v = random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.min(n, Math.max(0, Math.round(n * p + z * Math.sqrt(n * p * (1 - p)))));
}

// survey-sim: the population is fixed (young 40%, satisfied 70%; old 60%, satisfied 40%), its satisfaction 52%.
export const POP_YOUNG = 0.4, RATE_YOUNG = 0.7, RATE_OLD = 0.4;
export const TRUE_RATE = POP_YOUNG * RATE_YOUNG + (1 - POP_YOUNG) * RATE_OLD; // 0.52
export const RUNS = 20;
export const SMALL_LAYER = 30;

export interface SurveyResult {
  nYoung: number; nOld: number;
  weightable: boolean; // both layers answered
  weighted: boolean; // weighting asked for and possible
  small: boolean; // a layer with fewer than 30 respondents
  expected: number; // the estimate's expectation, %
  bias: number; // expected − 52, points
  estimates: number[]; // the 20 surveys' estimates, %
}

// Twenty surveys of `total` respondents, `youngPct`% of them young (rounded), each layer's satisfied drawn binomially.
export function survey(youngPct: number, total: number, weight: boolean, seed: number): SurveyResult {
  const nYoung = Math.round(total * youngPct / 100), nOld = total - nYoung;
  const weightable = nYoung > 0 && nOld > 0;
  const weighted = weight && weightable;
  const share = total > 0 ? nYoung / total : 0;
  const expected = 100 * (weighted ? TRUE_RATE : share * RATE_YOUNG + (1 - share) * RATE_OLD);
  const random = rng(seed);
  const estimates: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const y = binomial(nYoung, RATE_YOUNG, random), o = binomial(nOld, RATE_OLD, random);
    if (weighted) estimates.push(100 * (POP_YOUNG * y / nYoung + (1 - POP_YOUNG) * o / nOld));
    else estimates.push(total > 0 ? 100 * (y + o) / total : 0);
  }
  return {
    nYoung, nOld, weightable, weighted, small: Math.min(nYoung, nOld) < SMALL_LAYER,
    expected, bias: expected - 100 * TRUE_RATE, estimates,
  };
}

// bias-sort: eight scenes, each one kind of bias.
export const BIAS_KINDS = ['カバレッジの偏り', '自己選択バイアス', '無回答バイアス', '生存者バイアス', '歴史的バイアス', '代表性の偏り', '測定バイアス', 'ラベルの偏り'] as const;
export type BiasKind = (typeof BIAS_KINDS)[number];
export interface BiasScene { text: string; answer: BiasKind; why: string }
export const BIAS_SCENES: readonly BiasScene[] = [
  { text: 'Web 調査だけで意見を集めたので、インターネットを使わない人が回答者に入らない。', answer: 'カバレッジの偏り', why: '調査の経路に、母集団の一部がそもそも入っていない。' },
  { text: '商品レビューの平均点で、その商品を買った人全体の評価を判断する。', answer: '自己選択バイアス', why: 'レビューを書くかどうかを本人が選ぶので、強く満足した人や強く不満な人に偏る。' },
  { text: '名簿から無作為に選んで調査票を郵送したが、忙しい人ほど返送しない。', answer: '無回答バイアス', why: '選ばれた人のうち、答えた人と答えなかった人で性質が違う。' },
  { text: 'いま営業を続けている企業だけを調べて、成功の要因を探す。', answer: '生存者バイアス', why: '倒産した企業が観測されず、残ったものだけを見ている。' },
  { text: '過去の採用の採否を正解として、採否を判定するモデルを作る。', answer: '歴史的バイアス', why: '過去の判断に含まれていた偏りを、そのまま正解として学ぶ。' },
  { text: '顔画像の学習データの 9 割が、一部の集団の人の顔だった。', answer: '代表性の偏り', why: 'ほかの集団のデータが少なく、その集団での性能が低くなりやすい。' },
  { text: '病院ごとに測定機器と測り方が違い、同じ患者でも記録される値が変わる。', answer: '測定バイアス', why: '測り方のせいで、記録された値が本当の値から系統的にずれる。' },
  { text: '画像に正解を付ける作業者によって、判定の基準が違う。', answer: 'ラベルの偏り', why: '正解を付ける人の主観や基準のずれが、ラベルに入る。' },
];

// The first round's order: fixed (the same on the server and in the browser) and never the buttons' order, so that pressing the
// next button does not answer. "もう一度" shuffles.
export const BIAS_FIRST_ORDER = [3, 6, 0, 5, 1, 7, 2, 4];

// The indices 0..n−1 shuffled (Fisher-Yates) with `random`.
export function shuffled(n: number, random: () => number) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
