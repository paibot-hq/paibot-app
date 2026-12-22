// The month of a restaurant's ordering app (./services.tsx): a slow leak stops it every six days, and what is done about each stop
// decides how many minutes it is down.

export type Policy = 'restart' | 'hunt' | 'both';
export const DAYS = 30, STOPS = [3, 9, 15, 21, 27] as const, RESTART = 10, HUNT = 80, FIX = 12;
export interface Stop { day: number; minutes: number }
// restart: start it again each time. hunt: stay down until the cause is found and mended. both: start it again, look for the cause
// meanwhile, and put the mended version in on the night of day `fix` without stopping.
export function stops(policy: Policy, fix = FIX): Stop[] {
  if (policy === 'hunt') return [{ day: STOPS[0], minutes: HUNT }];
  return STOPS.filter(day => policy === 'restart' || day <= fix).map(day => ({ day, minutes: RESTART }));
}
export const down = (list: readonly Stop[]) => list.reduce((sum, stop) => sum + stop.minutes, 0);
// The minutes a month of round-the-clock service may be down at this level (in %).
export const allowed = (level: number) => Math.round(DAYS * 24 * 60 * (100 - level)) / 100;

// What reaches the desk, and whose work it is.
export type Route = 'incident' | 'request' | 'problem' | 'change';
export const LETTERS: readonly { from: string; text: string; route: Route; why: string }[] = [
  { from: 'お客さん', text: '注文ボタンを押すと、画面が真っ白になります', route: 'incident', why: '使えるはずのものが使えません。まず、注文できる状態に戻します。' },
  { from: '店長', text: 'パスワードを忘れました。再設定してください', route: 'request', why: '壊れているものはありません。手順の決まった、よくある依頼です。' },
  { from: '運用の担当', text: '今月、同じ止まり方が3回目です。なぜ起きるのか調べたい', route: 'problem', why: 'いまは動いています。くり返しの元になっている原因を探す仕事です。' },
  { from: 'お客さん', text: '地図が出るまで、いつもの10倍くらい待たされます', route: 'incident', why: '止まっていなくても、いつもの品質を下回っていれば、直すべき不調です。' },
  { from: '開発の担当', text: '原因を直した新しい版に、水曜の深夜に入れ替えたい', route: 'change', why: '動いているものに手を加えるので、危険と戻し方を確かめてから行います。' },
  { from: '店長', text: '新しく入った人が使えるように、利用者を登録してください', route: 'request', why: '不調ではなく、あらかじめ用意してある依頼です。' },
];
