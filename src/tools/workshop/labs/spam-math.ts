// 課題3「スパムを見分ける」's data and sums. Twelve made-up mails, each with the number of suspicious words in it, chosen so that
// the counts of the spam mirror those of the ordinary ones around 3; the logistic regression that fits them best is
// close to z = x − 3 (1.04 and −3.12), which the lessons use as the finished filter.

export const WORDS = ['無料', '当選', '今すぐ', '限定', '賞金', 'クリック'] as const;
export interface Mail { x: number; spam: 0 | 1 }
export const MAILS: readonly Mail[] = [
  ...[0, 0, 1, 2, 3, 4].map(x => ({ x, spam: 0 as const })),
  ...[2, 3, 4, 5, 6, 6].map(x => ({ x, spam: 1 as const })),
];

export interface Model { w: number; b: number }
export const FILTER: Model = { w: 1, b: -3 };
export const score = ({ w, b }: Model, x: number) => w * x + b;
export const odds = (z: number) => Math.exp(z);
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export const probability = (model: Model, x: number) => sigmoid(score(model, x));

// The straight line of 課題1 (least squares) put through the labels 0 and 1.
export function straightLine() {
  const mx = MAILS.reduce((s, m) => s + m.x, 0) / MAILS.length, my = MAILS.reduce((s, m) => s + m.spam, 0) / MAILS.length;
  const a = MAILS.reduce((s, m) => s + (m.x - mx) * (m.spam - my), 0) / MAILS.reduce((s, m) => s + (m.x - mx) ** 2, 0);
  return { a, b: my - a * mx };
}

// −log of the probability given to what the mail really was.
export const surprise = (p: number, spam: 0 | 1) => -Math.log(spam ? p : 1 - p);
export const crossEntropy = (model: Model) => MAILS.reduce((s, m) => s + surprise(probability(model, m.x), m.spam), 0) / MAILS.length;
export function gradient(model: Model): Model {
  let w = 0, b = 0;
  for (const m of MAILS) { const over = probability(model, m.x) - m.spam; w += over * m.x; b += over; }
  return { w: w / MAILS.length, b: b / MAILS.length };
}
export const RATE = 0.5;
export function train(model: Model, steps: number, rate = RATE): Model {
  let at = model;
  for (let i = 0; i < steps; i++) { const g = gradient(at); at = { w: at.w - rate * g.w, b: at.b - rate * g.b }; }
  return at;
}

// Mails put in the spam folder when their probability is at least `threshold`, and the two kinds of mistake.
export function sort(threshold: number, model: Model = FILTER) {
  const caught = MAILS.filter(m => probability(model, m.x) >= threshold);
  return { caught, wrongly: caught.filter(m => !m.spam).length, missed: MAILS.filter(m => m.spam && !caught.includes(m)).length };
}

// How many times the suspicious words appear in a text.
export const countWords = (text: string) => WORDS.reduce((sum, word) => sum + text.split(word).length - 1, 0);
