// The logic of the management demos (./management.tsx), both about the lesson's made-up dental clinic. treat: a treatment for each of
// four risks, within a budget. incident: what three choices in the night lead to.

export type Way = 'reduce' | 'avoid' | 'share' | 'accept';
export const WAYS: readonly Way[] = ['reduce', 'avoid', 'share', 'accept'];
// What a treatment costs (in 万円) and leaves: likelihood and impact, or null when the activity itself is given up.
export interface Treatment { does: string; cost: number; left: readonly [number, number] | null }
export interface Risk { id: string; name: string; before: readonly [number, number]; ways: Record<Way, Treatment> }

const accept = (before: readonly [number, number]): Treatment => ({ does: '知ったうえで、何もしない', cost: 0, left: before });
export const RISKS: readonly Risk[] = [
  { id: 'records', name: '記録', before: [2, 3], ways: {
    reduce: { does: 'バックアップを取り、使い終わったら外す', cost: 30, left: [2, 1] }, avoid: { does: '電子の記録をやめ、紙に戻す', cost: 200, left: null },
    share: { does: '復旧の費用が出る保険に入る', cost: 10, left: [2, 2] }, accept: accept([2, 3]) } },
  { id: 'mail', name: 'メール', before: [3, 2], ways: {
    reduce: { does: '訓練をし、怪しいときの相談先を決める', cost: 20, left: [1, 2] }, avoid: { does: 'メールをやめ、電話だけにする', cost: 80, left: null },
    share: { does: '情報漏えいの保険に入る', cost: 10, left: [3, 1] }, accept: accept([3, 2]) } },
  { id: 'site', name: 'ホームページ', before: [2, 1], ways: {
    reduce: { does: '書換えを見張るサービスを頼む', cost: 25, left: [1, 1] }, avoid: { does: 'ホームページを閉じる', cost: 5, left: null },
    share: { does: '直す費用が出る保険に入る', cost: 10, left: [2, 1] }, accept: accept([2, 1]) } },
  { id: 'booking', name: '予約装置', before: [3, 3], ways: {
    reduce: { does: '新しい装置に入れ替える', cost: 90, left: [1, 3] }, avoid: { does: '装置をやめ、電話と紙の予約表にする', cost: 10, left: null },
    share: { does: '止まった日の売上を補う保険に入る', cost: 10, left: [3, 2] }, accept: accept([3, 3]) } },
];
export const BUDGET = 60, ACCEPTED = 3;
export const level = (pair: readonly [number, number] | null) => pair ? pair[0] * pair[1] : 0;
export function plan(ways: readonly Way[]) {
  const levels = RISKS.map((risk, i) => level(risk.ways[ways[i]].left)), cost = RISKS.reduce((sum, risk, i) => sum + risk.ways[ways[i]].cost, 0);
  const over = levels.filter(x => x > ACCEPTED).length;
  return { levels, cost, over, done: over === 0 && cost <= BUDGET };
}

export interface Choice { id: string; label: string }
export const SCENES: readonly { choices: readonly Choice[] }[] = [
  { choices: [{ id: 'isolate', label: 'ケーブルを抜き、無線も切る' }, { id: 'off', label: '電源を切る' }, { id: 'ask', label: '先に、全員へメールで相談する' }] },
  { choices: [{ id: 'call', label: '責任者に電話し、時刻と画面を記録する' }, { id: 'delete', label: '怪しいファイルを消して片づける' }, { id: 'wait', label: '朝になってから話す' }] },
  { choices: [{ id: 'fix', label: '入口をふさぎ、機器を入れ直してから戻す' }, { id: 'rush', label: 'すぐにバックアップから戻す' }] },
];
export interface Aftermath { infected: number; trace: boolean; late: boolean; again: boolean; days: number }
// The state after the choices so far; `days` until the clinic opens again (a made-up count, to compare the paths).
export function respond(chosen: readonly string[]): Aftermath {
  const has = (id: string) => chosen.includes(id);
  const infected = has('ask') ? 4 : 1, trace = !has('off') && !has('delete'), late = has('wait'), again = has('rush');
  return { infected, trace, late, again, days: 1 + (infected > 1 ? 2 : 0) + (trace ? 0 : 2) + (late ? 1 : 0) + (again ? 3 : 0) };
}
