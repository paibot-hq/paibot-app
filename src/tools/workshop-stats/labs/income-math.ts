import { mean, median, sum } from './random.ts';

// 課題1「年収の平均は実感より高い？」's data and sums, in 万円. The people and companies are made up; HOUSEHOLDS is real.

export const FRIENDS = [300, 320, 350, 380, 400, 420, 450, 480, 500] as const;
export const PRESIDENT = 4400;
// The order the nine stand in before they line up (lesson 3).
export const MIXED = [420, 300, 480, 350, 500, 380, 450, 320, 400] as const;

export const belowMean = (values: readonly number[]) => values.filter(v => v < mean(values)).length;
// How far the values below and above `at` are from it, added up: equal at the mean.
export const pull = (values: readonly number[], at: number) => ({
  left: sum(values.filter(v => v < at).map(v => at - v)), right: sum(values.filter(v => v > at).map(v => v - at)),
});

// Household income in 2024, share of households (%) by class of 100万円, the last class 2000万円 and over: Ministry of Health,
// Labour and Welfare, 2025（令和7）年 国民生活基礎調査の概況, 図9 (https://www.mhlw.go.jp/toukei/saikin/hw/k-tyosa/k-tyosa25/dl/03.pdf).
export const HOUSEHOLDS = [5.8, 12.2, 13.5, 13.0, 9.6, 9.1, 7.5, 6.2, 4.9, 4.3, 3.1, 2.3, 1.9, 1.4, 1.0, 0.7, 0.7, 0.3, 0.5, 0.3, 1.6] as const;
export const HOUSEHOLD_MEAN = 575.2, HOUSEHOLD_MEDIAN = 451, HOUSEHOLD_BELOW_MEAN = 61.5;

// Two companies whose job ads say 平均年収 600万円 (lesson 5).
export const COMPANIES = [
  { name: 'P社', pay: [520, 550, 560, 580, 590, 600, 620, 640, 660, 680] },
  { name: 'Q社', pay: [300, 320, 340, 350, 360, 380, 400, 450, 900, 2200] },
] as const;

export const summary = (values: readonly number[]) => ({ mean: mean(values), median: median(values), below: belowMean(values) });
