// strategy/ethics's demos (./ethics.tsx): what an app needs to collect for what it does, and a feed that follows what is pressed.

export const ITEMS = [
  { id: 'name', label: '氏名', leak: '誰の買い物かが分かる' },
  { id: 'address', label: '住所', leak: '家の場所が分かる' },
  { id: 'phone', label: '電話番号', leak: '知らない相手から電話が来る' },
  { id: 'mail', label: 'メール', leak: 'だましのメールが届く' },
  { id: 'birth', label: '生年月日', leak: 'ほかのサービスの本人確認に悪用される' },
  { id: 'adult', label: '20歳以上か', leak: '20歳以上かどうかだけが分かる' },
  { id: 'place', label: '現在地の記録', leak: '職場、通う病院、留守の時間が分かる' },
  { id: 'contacts', label: '連絡先の一覧', leak: '同意していない友人の情報まで漏れる' },
] as const;
export type ItemId = typeof ITEMS[number]['id'];

// Each thing the app does, and the sets of items any one of which is enough for it.
export const GOALS: readonly { id: string; label: string; ways: readonly (readonly ItemId[])[] }[] = [
  { id: 'deliver', label: '家に届ける', ways: [['name', 'address']] },
  { id: 'notify', label: '届いたと知らせる', ways: [['mail'], ['phone']] },
  { id: 'alcohol', label: 'お酒を売れる客か確かめる', ways: [['adult'], ['birth']] },
  { id: 'near', label: '家の近くの店を出す', ways: [['address'], ['place']] },
];
export const met = (goal: typeof GOALS[number], chosen: readonly ItemId[]) => goal.ways.some(way => way.every(id => chosen.includes(id)));
const allMet = (chosen: readonly ItemId[]) => GOALS.every(goal => met(goal, chosen));
// The items that could go with every goal the app now meets still met.
export const spare = (chosen: readonly ItemId[]) => chosen.filter(id => {
  const without = chosen.filter(x => x !== id);
  return GOALS.every(goal => !met(goal, chosen) || met(goal, without));
});
// Everything works, nothing can go, and the age is not asked for more finely than needed.
export const lean = (chosen: readonly ItemId[]) => allMet(chosen) && spare(chosen).length === 0 && !chosen.includes('birth');
export const done = allMet;

export const TOPICS = ['猫', '料理', '旅行', '科学', '音楽', 'スポーツ'] as const;
export const SLOTS = 6, BOOST = 3, MIXED = 2;
// How many of the six places each topic gets: in proportion to its weight (largest remainders; the earlier topic first on a tie).
function share(weights: readonly number[], slots: number): number[] {
  const total = weights.reduce((a, b) => a + b, 0), exact = weights.map(w => w / total * slots), out = exact.map(Math.floor);
  const rest = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; k < slots - exact.reduce((a, x) => a + Math.floor(x), 0); k++) out[rest[k].i]++;
  return out;
}
// The feed after some presses: the topics of its six places. Each press makes a topic three times as heavy. `mix` keeps two places
// for the topics pressed the least.
export function feed(presses: readonly number[], mix: boolean): number[] {
  const weights = TOPICS.map((_, t) => BOOST ** presses.filter(p => p === t).length);
  if (!mix || presses.length === 0) return share(weights, SLOTS).flatMap((n, t) => Array<number>(n).fill(t));
  const main = share(weights, SLOTS - MIXED).flatMap((n, t) => Array<number>(n).fill(t));
  const others = TOPICS.map((_, t) => t).filter(t => !main.includes(t)).sort((a, b) => weights[a] - weights[b] || (a + presses.length) % TOPICS.length - (b + presses.length) % TOPICS.length);
  const rest = share(weights, SLOTS).flatMap((n, t) => Array<number>(n).fill(t));
  return [...main, ...others, ...rest].slice(0, SLOTS);
}
export const kinds = (shown: readonly number[]) => new Set(shown).size;
