// 課題6「陽性なら本当に病気？」's data and sums. The illness and its test are made up: 1 in 100 has it, the test finds 90% of
// them, and is wrong about 10% of the healthy. Nothing here describes a real illness or test.

export interface Test { prior: number; found: number; wrong: number }
export const EXAMPLE: Test = { prior: 0.01, found: 0.9, wrong: 0.1 };

// The people of a town of `size` in the four groups of the test.
export function groups({ prior, found, wrong }: Test, size = 1000) {
  const ill = size * prior, well = size - ill;
  return { ill, well, hit: ill * found, miss: ill * (1 - found), alarm: well * wrong, clear: well * (1 - wrong) };
}
// The share of the positives who are ill, and of the negatives who are well.
export function answers(test: Test) {
  const g = groups(test, 1);
  return { ifPositive: g.hit + g.alarm > 0 ? g.hit / (g.hit + g.alarm) : 0, ifNegative: g.miss + g.clear > 0 ? g.clear / (g.miss + g.clear) : 0 };
}

// Bayes with odds: each result multiplies the odds by its likelihood ratio.
export const toOdds = (p: number) => p / (1 - p);
export const toShare = (odds: number) => odds / (1 + odds);
export const ratio = ({ found, wrong }: Test, positive: boolean) => (positive ? found / wrong : (1 - found) / (1 - wrong));
export const after = (test: Test, results: readonly boolean[]) => results.reduce((odds, positive) => odds * ratio(test, positive), toOdds(test.prior));

// Two bags of ten balls (lesson 5): the red one has 8 red, the blue one 4 red. One of them is picked by a coin.
export const BAGS = { red: 0.8, blue: 0.4 } as const;
export const bagOdds = (draws: readonly boolean[]) => draws.reduce((odds, isRed) => odds * (isRed ? BAGS.red / BAGS.blue : (1 - BAGS.red) / (1 - BAGS.blue)), 1);

// The same sum away from illness: of 1,000 mails 200 are spam; a word is in 60% of the spam and 5% of the rest (lesson 5).
export const MAIL: Test = { prior: 0.2, found: 0.6, wrong: 0.05 };
