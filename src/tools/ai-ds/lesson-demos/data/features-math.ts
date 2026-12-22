// The numbers behind data/features' demos (./features.tsx), apart so that the tests can check them
// (../../features-demo.test.mjs).
import type { Lang } from '../lang';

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
export const CLOCK_PRESETS: readonly { label: Record<Lang, string>; a: number; b: number }[] = [
  { label: { ja: '23時と0時', en: '23:00 and 0:00', zh: '23 点和 0 点' }, a: 23, b: 0 },
  { label: { ja: '0時と12時', en: '0:00 and 12:00', zh: '0 点和 12 点' }, a: 0, b: 12 },
  { label: { ja: '8時と9時', en: '8:00 and 9:00', zh: '8 点和 9 点' }, a: 8, b: 9 },
];

// leak-check: candidates for a model predicting which members cancel next month.
export interface Feature { id: string; label: Record<Lang, string>; leak: boolean; why: Record<Lang, string> }
export const FEATURES: readonly Feature[] = [
  {
    id: 'uses', leak: false,
    label: { ja: '過去3か月の利用回数', en: 'Number of uses in the past 3 months', zh: '过去 3 个月的使用次数' },
    why: { ja: 'これまでの利用の記録なので、予測する時点で手に入る', en: 'It\'s a record of past use, so it\'s available at prediction time', zh: '是到目前为止的使用记录，所以在预测时点能拿到' },
  },
  {
    id: 'asks', leak: false,
    label: { ja: '問い合わせ件数', en: 'Number of inquiries', zh: '咨询次数' },
    why: { ja: '予測する時点までの問い合わせの記録は手に入る', en: 'The record of inquiries up to prediction time is available', zh: '到预测时点为止的咨询记录能拿到' },
  },
  {
    id: 'months', leak: false,
    label: { ja: '会員になってからの月数', en: 'Months since joining', zh: '成为会员以来的月数' },
    why: { ja: '入会日から計算でき、予測する時点で分かる', en: 'It can be computed from the join date, so it\'s known at prediction time', zh: '可以从入会日期算出，在预测时点就知道' },
  },
  {
    id: 'paid', leak: false,
    label: { ja: '先月の支払額', en: 'Last month\'s payment', zh: '上个月的支付金额' },
    why: { ja: '先月の請求として、予測する時点で確定している', en: 'It was billed last month, so it\'s settled at prediction time', zh: '作为上个月的账单，在预测时点已经确定' },
  },
  {
    id: 'days', leak: true,
    label: { ja: '最終ログイン日から退会手続きの完了日までの日数', en: 'Days from the last login to the completion of the cancellation procedure', zh: '从最后登录日到退会手续完成日的天数' },
    why: { ja: '退会手続きの完了日は、解約が起きた後に初めて分かる', en: 'The completion date of the cancellation procedure is known only after the cancellation happens', zh: '退会手续的完成日期，要在流失发生之后才知道' },
  },
  {
    id: 'reason', leak: true,
    label: { ja: '解約理由のアンケート回答', en: 'Survey answers on the reason for canceling', zh: '流失原因问卷的回答' },
    why: { ja: '解約理由は、解約した後にしか集められない', en: 'Reasons for canceling can only be collected after people cancel', zh: '流失原因只能在流失之后收集' },
  },
  {
    id: 'next', leak: true,
    label: { ja: '翌月の利用回数', en: 'Number of uses next month', zh: '下个月的使用次数' },
    why: { ja: '翌月はこれから予測する期間なので、予測する時点ではまだない', en: 'Next month is the period you\'re predicting, so it doesn\'t exist yet at prediction time', zh: '下个月是接下来要预测的期间，所以在预测时点还不存在' },
  },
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
