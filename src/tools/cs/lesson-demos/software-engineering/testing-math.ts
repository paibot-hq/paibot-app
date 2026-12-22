// The programs of the testing demos (./testing.tsx), as the pseudocode shown and as functions that say which lines they ran.
// The lesson's checks run the same pseudocode (scripts/pseudo.py); ../../software-engineering-demos.test.mjs compares the numbers.

// boundary: an entrance fee by age. −1 is the answer for an impossible age. Three of the four programs have a mistake in one line.
export type Version = 'A' | 'B' | 'C' | 'D';
export const AGES: readonly number[] = [-1, 0, 3, 5, 6, 10, 15, 16, 30];
export const TYPICAL: readonly number[] = [-1, 3, 10, 30];
export const EDGES: readonly number[] = [-1, 0, 5, 6, 15, 16];
export const rightFee = (age: number) => age < 0 ? -1 : age <= 5 ? 0 : age <= 15 ? 500 : 1000;
const LINES = ['○整数型: fee(整数型: age)', '  if (age ＜ 0)', '    return －1', '  elseif (age ≦ 5)', '    return 0', '  elseif (age ≦ 15)', '    return 500', '  else', '    return 1000', '  endif'];
const CHANGED: Record<Version, { line: number; text: string } | null> = {
  A: { line: 7, text: '    return 50' }, B: { line: 4, text: '  elseif (age ＜ 5)' }, C: { line: 6, text: '  elseif (age ≦ 16)' }, D: null,
};
export const feeProgram = (version: Version) => LINES.map((line, k) => CHANGED[version]?.line === k + 1 ? CHANGED[version].text : line).join('\n');
export const wrongLine = (version: Version) => CHANGED[version]?.line ?? null;
export function fee(version: Version, age: number): number {
  if (age < 0) return -1;
  if (version === 'B' ? age < 5 : age <= 5) return 0;
  if (version === 'C' ? age <= 16 : age <= 15) return version === 'A' ? 50 : 500;
  return 1000;
}
export const failures = (version: Version, ages: readonly number[]) => ages.filter(age => fee(version, age) !== rightFee(age));

// coverage: a delivery charge. Members pay nothing, and so should everyone from 5,000 yen: that line was forgotten.
export const CHARGE = ['○整数型: charge(整数型: total, 整数型: m)', '  整数型: fee', '  if (total ＜ 5000)', '    fee ← 500', '  endif', '  if (m ＝ 1)', '    fee ← 0', '  endif', '  return fee'].join('\n');
export const STATEMENTS = [3, 4, 6, 7, 9];
export interface Test { total: number; member: boolean }
export const TESTS: readonly Test[] = [{ total: 3000, member: true }, { total: 3000, member: false }, { total: 8000, member: true }, { total: 8000, member: false }];
export interface Run { lines: number[]; came: string[]; result: number | null; right: number }
export function runCharge({ total, member }: Test): Run {
  const small = total < 5000, lines = [3];
  let result: number | null = null;
  if (small) { lines.push(4); result = 500; }
  lines.push(6);
  if (member) { lines.push(7); result = 0; }
  lines.push(9);
  return { lines, came: [`3 ${small}`, `6 ${member}`], result, right: small && !member ? 500 : 0 };
}
export function coverage(chosen: readonly number[]): { lines: Set<number>; came: Set<string>; statement: number; decision: number; failed: number[] } {
  const runs = chosen.map(k => runCharge(TESTS[k]));
  const lines = new Set(runs.flatMap(run => run.lines)), came = new Set(runs.flatMap(run => run.came));
  return { lines, came, statement: 100 * lines.size / STATEMENTS.length, decision: 100 * came.size / 4, failed: chosen.filter(k => runCharge(TESTS[k]).result !== runCharge(TESTS[k]).right) };
}
