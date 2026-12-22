import { binomial, seeded, type Random } from './random.ts';

// 課題4「100人の調査で全国がわかる？」's data and sums. The town, its 10,000 people and their breakfasts are made up; the
// numbers of the 1936 poll and of the TV ratings are real (sources in data/survey.json).

export const TRUTH = 0.6; // The share of the town that eats bread for breakfast, which a survey cannot see.
export const FOLLOWERS = 0.8; // The same among those a bakery's followers poll reaches (lesson 5).

// How far a sample's share typically falls from the truth.
export const standardError = (p: number, n: number) => Math.sqrt(p * (1 - p) / n);
// The 95% interval as the lessons compute it: the share ± two standard errors (from the sample itself).
export const interval = (yes: number, n: number, times = 2) => {
  const p = yes / n, e = times * standardError(p, n);
  return { p, from: p - e, to: p + e, margin: e };
};
export const covers = (yes: number, n: number, truth = TRUTH) => { const { from, to } = interval(yes, n); return from <= truth && truth <= to; };

export const surveys = (random: Random, times: number, n: number, truth = TRUTH) => Array.from({ length: times }, () => binomial(random, n, truth));

// A hundred surveys of a hundred people, as one press of the button draws them (lesson 4).
export const HUNDRED_SEED = 21;
export const hundredSurveys = () => surveys(seeded(HUNDRED_SEED), 100, 100);

// The Literary Digest's ballots, 1936, and the vote (lesson 5).
export const DIGEST = { landon: 1_293_669, roosevelt: 972_897, landonPoll: 54, rooseveltPoll: 41, rooseveltVote: 61 } as const;
// TV ratings: 2,700 households, a rating of 10% (lesson 5).
export const RATING = { households: 2700, rating: 0.1 } as const;
