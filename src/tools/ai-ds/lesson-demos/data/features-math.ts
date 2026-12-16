// The numbers behind data/features' demos (./features.tsx), apart so that the tests can check them
// (../../features-demo.test.mjs).

// clock-encoding: an hour h (0-23) as the point (sin 2πh/24, cos 2πh/24) on a circle.
export const clockPoint = (h: number): [number, number] => [Math.sin(2 * Math.PI * h / 24), Math.cos(2 * Math.PI * h / 24)];
export const rawDiff = (a: number, b: number) => Math.abs(a - b);
// The angle between two hours on the circle, the short way round (degrees, 0-180).
export function angleDiff(a: number, b: number) {
  const d = (((a - b) % 24) + 24) % 24;
  return Math.min(d, 24 - d) * 15;
}
// The distance between the two points (sin, cos): 2|sin(π(a − b)/24)|.
export const circleDistance = (a: number, b: number) => 2 * Math.abs(Math.sin(Math.PI * (a - b) / 24));
export const CLOCK_PRESETS: readonly { label: string; a: number; b: number }[] = [
  { label: '23時と0時', a: 23, b: 0 },
  { label: '0時と12時', a: 0, b: 12 },
  { label: '8時と9時', a: 8, b: 9 },
];

// leak-check: candidates for a model predicting which members cancel next month.
export interface Feature { id: string; label: string; leak: boolean; why: string }
export const FEATURES: readonly Feature[] = [
  { id: 'uses', label: '過去3か月の利用回数', leak: false, why: 'これまでの利用の記録なので、予測する時点で手に入る' },
  { id: 'asks', label: '問い合わせ件数', leak: false, why: '予測する時点までの問い合わせの記録は手に入る' },
  { id: 'months', label: '会員になってからの月数', leak: false, why: '入会日から計算でき、予測する時点で分かる' },
  { id: 'paid', label: '先月の支払額', leak: false, why: '先月の請求として、予測する時点で確定している' },
  { id: 'days', label: '最終ログイン日から退会手続きの完了日までの日数', leak: true, why: '退会手続きの完了日は、解約が起きた後に初めて分かる' },
  { id: 'reason', label: '解約理由のアンケート回答', leak: true, why: '解約理由は、解約した後にしか集められない' },
  { id: 'next', label: '翌月の利用回数', leak: true, why: '翌月はこれから予測する期間なので、予測する時点ではまだない' },
];

export interface LeakScore { count: number; leak: boolean; valid: number; prod: number }
// The (made-up) accuracies, in %, for the features in use; null when none is used. A leaking feature lifts validation to
// 99% while production stays at 65%; each available feature dropped costs both 3 points, down to 50%.
export function leakScore(used: Readonly<Record<string, boolean>>): LeakScore | null {
  const on = FEATURES.filter(x => used[x.id]);
  if (!on.length) return null;
  const leak = on.some(x => x.leak);
  const dropped = FEATURES.filter(x => !x.leak && !used[x.id]).length;
  const prod = Math.max(50, 65 - 3 * dropped);
  return { count: on.length, leak, valid: Math.max(50, (leak ? 99 : 65) - 3 * dropped), prod };
}
