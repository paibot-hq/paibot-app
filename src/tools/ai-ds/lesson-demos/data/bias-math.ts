// The numbers behind data/bias' demos (./bias.tsx), apart so that the tests can check them (../../bias-demo.test.mjs).
import type { Lang } from '../lang';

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

// bias-sort: eight scenes, each one kind of bias. A kind is named by its Japanese label (the identifier); BIAS_KIND_LABEL gives
// the words in each language.
export const BIAS_KINDS = ['カバレッジの偏り', '自己選択バイアス', '無回答バイアス', '生存者バイアス', '歴史的バイアス', '代表性の偏り', '測定バイアス', 'ラベルの偏り'] as const;
export type BiasKind = (typeof BIAS_KINDS)[number];
export const BIAS_KIND_LABEL: Record<BiasKind, Record<Lang, string>> = {
  'カバレッジの偏り': { ja: 'カバレッジの偏り', en: 'Coverage bias', zh: '覆盖偏差' },
  '自己選択バイアス': { ja: '自己選択バイアス', en: 'Self-selection bias', zh: '自我选择偏差' },
  '無回答バイアス': { ja: '無回答バイアス', en: 'Nonresponse bias', zh: '无应答偏差' },
  '生存者バイアス': { ja: '生存者バイアス', en: 'Survivorship bias', zh: '幸存者偏差' },
  '歴史的バイアス': { ja: '歴史的バイアス', en: 'Historical bias', zh: '历史偏差' },
  '代表性の偏り': { ja: '代表性の偏り', en: 'Representation bias', zh: '代表性偏差' },
  '測定バイアス': { ja: '測定バイアス', en: 'Measurement bias', zh: '测量偏差' },
  'ラベルの偏り': { ja: 'ラベルの偏り', en: 'Label bias', zh: '标签偏差' },
};
export interface BiasScene { text: Record<Lang, string>; answer: BiasKind; why: Record<Lang, string> }
export const BIAS_SCENES: readonly BiasScene[] = [
  {
    text: {
      ja: 'Web 調査だけで意見を集めたので、インターネットを使わない人が回答者に入らない。',
      en: 'Opinions were collected only through a web survey, so people who don\'t use the internet aren\'t among the respondents.',
      zh: '只用 Web 调查收集意见，所以不上网的人不在回答者之中。',
    },
    answer: 'カバレッジの偏り',
    why: {
      ja: '調査の経路に、母集団の一部がそもそも入っていない。',
      en: 'Part of the population never gets into the survey\'s channel in the first place.',
      zh: '总体中的一部分人根本没有进入调查的渠道。',
    },
  },
  {
    text: {
      ja: '商品レビューの平均点で、その商品を買った人全体の評価を判断する。',
      en: 'The average review score is used to judge what everyone who bought the product thinks of it.',
      zh: '用商品评论的平均分来判断所有购买者对该商品的评价。',
    },
    answer: '自己選択バイアス',
    why: {
      ja: 'レビューを書くかどうかを本人が選ぶので、強く満足した人や強く不満な人に偏る。',
      en: 'People choose for themselves whether to write a review, so it skews toward the very satisfied and the very dissatisfied.',
      zh: '是否写评论由本人选择，所以会偏向非常满意或非常不满意的人。',
    },
  },
  {
    text: {
      ja: '名簿から無作為に選んで調査票を郵送したが、忙しい人ほど返送しない。',
      en: 'Questionnaires were mailed to people chosen at random from a list, but the busier people are, the less they send them back.',
      zh: '从名册中随机选人邮寄了调查问卷，但越忙的人越不寄回。',
    },
    answer: '無回答バイアス',
    why: {
      ja: '選ばれた人のうち、答えた人と答えなかった人で性質が違う。',
      en: 'Among those chosen, the people who answered differ in character from those who didn\'t.',
      zh: '在被选中的人里，回答的人和没回答的人性质不同。',
    },
  },
  {
    text: {
      ja: 'いま営業を続けている企業だけを調べて、成功の要因を探す。',
      en: 'The keys to success are sought by studying only companies still in business.',
      zh: '只调查现在仍在经营的企业，寻找成功的原因。',
    },
    answer: '生存者バイアス',
    why: {
      ja: '倒産した企業が観測されず、残ったものだけを見ている。',
      en: 'Companies that went bankrupt aren\'t observed; you only see the ones that remain.',
      zh: '倒闭的企业观测不到，只看到了留下来的。',
    },
  },
  {
    text: {
      ja: '過去の採用の採否を正解として、採否を判定するモデルを作る。',
      en: 'A model that decides whether to hire is built with past hiring decisions as the correct answers.',
      zh: '把过去招聘的录用结果当作正确答案，做一个判定是否录用的模型。',
    },
    answer: '歴史的バイアス',
    why: {
      ja: '過去の判断に含まれていた偏りを、そのまま正解として学ぶ。',
      en: 'It learns the biases in past decisions as if they were correct answers.',
      zh: '把过去判断中包含的偏差原样当作正确答案来学习。',
    },
  },
  {
    text: {
      ja: '顔画像の学習データの 9 割が、一部の集団の人の顔だった。',
      en: '90% of the face images in the training data were faces of people from a few groups.',
      zh: '人脸图像的训练数据中有 9 成是一部分群体的人的脸。',
    },
    answer: '代表性の偏り',
    why: {
      ja: 'ほかの集団のデータが少なく、その集団での性能が低くなりやすい。',
      en: 'There\'s little data for other groups, so performance on those groups tends to be low.',
      zh: '其他群体的数据很少，在这些群体上的性能容易偏低。',
    },
  },
  {
    text: {
      ja: '病院ごとに測定機器と測り方が違い、同じ患者でも記録される値が変わる。',
      en: 'Hospitals use different equipment and ways of measuring, so the recorded values change even for the same patient.',
      zh: '每家医院的测量仪器和测量方法不同，即使是同一个患者，记录下来的数值也会不同。',
    },
    answer: '測定バイアス',
    why: {
      ja: '測り方のせいで、記録された値が本当の値から系統的にずれる。',
      en: 'Because of how it\'s measured, the recorded values deviate systematically from the true values.',
      zh: '由于测量方式的原因，记录下来的值系统性地偏离真实值。',
    },
  },
  {
    text: {
      ja: '画像に正解を付ける作業者によって、判定の基準が違う。',
      en: 'The people attaching correct answers to images use different criteria to judge.',
      zh: '给图像加正确答案的标注员不同，判定标准也不同。',
    },
    answer: 'ラベルの偏り',
    why: {
      ja: '正解を付ける人の主観や基準のずれが、ラベルに入る。',
      en: 'The subjectivity and differing criteria of the people attaching answers get into the labels.',
      zh: '加正确答案的人的主观判断或标准差异会混进标签里。',
    },
  },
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
