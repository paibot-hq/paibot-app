// The data behind ethics/privacy-law's demos (./privacy-law.tsx), apart so that the tests can check it
// (../../privacy-law-demo.test.mjs).

// --- third-party-sorter -------------------------------------------------------------------------------------------------

export type ConsentBox = 'needed' | 'not-needed';
export interface SortCard<B extends string = string> { id: string; text: string; sub?: string; answer: B; why: string }

export const CONSENT_BOXES: readonly { id: ConsentBox; label: string }[] = [
  { id: 'needed', label: '原則として本人の同意が要る（第三者提供）' },
  { id: 'not-needed', label: '同意なしで渡せる（第三者に当たらない）' },
];

export const CONSENT_CARDS: readonly SortCard<ConsentBox>[] = [
  { id: 'outsource', text: '売上分析を外部の分析会社に委託する', answer: 'not-needed',
    why: '委託：利用目的の範囲内の委託先は第三者に当たらないが、委託元に委託先の監督が必要。' },
  { id: 'insurer', text: '提携先の保険会社の宣伝用に渡す', answer: 'needed',
    why: '第三者提供：他社の宣伝のために渡すので、原則として本人の同意が要る。同意の代わりにオプトアウトの手続もありうる（要配慮個人情報などは不可）。' },
  { id: 'merger', text: '合併で事業ごと引き継ぐ', answer: 'not-needed',
    why: '事業承継：合併などで事業ごと引き継ぐ先は第三者に当たらない（引き継ぐ前の利用目的の範囲で使う）。' },
  { id: 'joint', text: '共同利用する旨・共同利用する者の範囲・利用目的などを事前に本人に通知したうえで、グループ会社と共同利用する', answer: 'not-needed',
    why: '共同利用：必要な事項を事前に本人に通知（または本人が容易に知り得る状態に）していれば、共同利用する者は第三者に当たらない。' },
  { id: 'group', text: '本人に何も知らせずに、グループ会社の販売促進に渡す', answer: 'needed',
    why: '第三者提供：グループ会社も別の会社。共同利用の手続もなく渡せば、原則として本人の同意が要る。' },
  { id: 'public', text: 'SNS の公開プロフィールを集めて整理したデータベースを取引先に渡す', answer: 'needed',
    why: '第三者提供：公開されている情報でも、整理してデータベースにすれば個人データ。渡すには原則として本人の同意が要る。' },
];

// A fixed shuffle for the sorters' cards (./privacy-law.tsx CardSorter), so that the order does not give the answers
// away and the server and the browser draw the same order: Fisher–Yates driven by mulberry32 from the seed (no
// Math.random). "やり直す" moves to the next seed, so each try gets another order.
export function seededOrder<T>(items: readonly T[], seed: number): T[] {
  let a = (seed * 0x9e3779b9 + 0x6d2b79f5) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The first shuffle of the third-party sorter: one whose answers never come twice in a row.
export const CONSENT_SEED = 5;

// --- anonymize ----------------------------------------------------------------------------------------------------------

export const AS_OF = { y: 2026, m: 12, d: 16 }; // the lesson's date: ages are counted on it

export interface Member { name: string; birth: string; pref: string; city: string; street: string; amount: number }

// Twelve made-up members (names and street numbers are fictitious).
export const MEMBERS: readonly Member[] = [
  { name: '青山 一郎', birth: '1994-04-12', pref: '東京都', city: '新宿区', street: '見本町1-2-3', amount: 3200 },
  { name: '石川 春香', birth: '1990-11-03', pref: '東京都', city: '世田谷区', street: '見本町2-4-6', amount: 4800 },
  { name: '上田 誠', birth: '1992-07-21', pref: '東京都', city: '港区', street: '見本町3-1-8', amount: 12000 },
  { name: '江藤 美咲', birth: '1988-02-14', pref: '東京都', city: '練馬区', street: '見本町4-7-2', amount: 8500 },
  { name: '大野 健', birth: '1983-09-30', pref: '大阪府', city: '大阪市北区', street: '見本町5-3-9', amount: 310000 },
  { name: '加藤 由紀', birth: '1979-05-08', pref: '大阪府', city: '堺市', street: '見本町6-5-1', amount: 24000 },
  { name: '木村 昭', birth: '1934-03-15', pref: '神奈川県', city: '横浜市', street: '見本町7-8-4', amount: 9000 },
  { name: '久保 トメ', birth: '1921-06-01', pref: '神奈川県', city: '鎌倉市', street: '見本町8-2-7', amount: 6500 },
  { name: '小池 蓮', birth: '2001-12-24', pref: '大阪府', city: '豊中市', street: '見本町9-6-5', amount: 2100 },
  { name: '斉藤 結衣', birth: '2004-08-09', pref: '大阪府', city: '吹田市', street: '見本町10-1-3', amount: 3900 },
  { name: '清水 修', birth: '1972-10-17', pref: '東京都', city: '杉並区', street: '見本町11-9-2', amount: 31000 },
  { name: '田中 恵子', birth: '1969-01-28', pref: '東京都', city: '品川区', street: '見本町12-3-6', amount: 22500 },
];

export type NameOpt = 'keep' | 'drop';
export type BirthOpt = 'date' | 'year' | 'decade';
export type AddressOpt = 'street' | 'city' | 'pref';
export type AmountOpt = 'raw' | 'band';
export interface Processing { name: NameOpt; birth: BirthOpt; address: AddressOpt; amount: AmountOpt; cap90: boolean }

export const NO_PROCESSING: Processing = { name: 'keep', birth: 'date', address: 'street', amount: 'raw', cap90: false };
export const NAME_ONLY: Processing = { ...NO_PROCESSING, name: 'drop' };
export const RECOMMENDED: Processing = { name: 'drop', birth: 'decade', address: 'pref', amount: 'band', cap90: true };

// Age on the lesson's date (the birthday this year counted only once it has come).
export function ageOf(birth: string, at = AS_OF): number {
  const [y, m, d] = birth.split('-').map(Number);
  return at.y - y - (at.m < m || (at.m === m && at.d < d) ? 1 : 0);
}

export const yen = (x: number) => `${x.toLocaleString('en-US')}円`;
export function band(amount: number) {
  return amount < 5000 ? '5,000円未満' : amount < 20000 ? '5,000円以上2万円未満' : '2万円以上';
}

export interface Shown { name: string; birth: string; address: string; amount: string }

// A member's values after the processing. "90歳以上にまとめる" counts only with decades.
export function shown(m: Member, p: Processing): Shown {
  const [y, mo, d] = m.birth.split('-');
  const age = ageOf(m.birth);
  const birth = p.birth === 'date' ? `${y}/${mo}/${d}` : p.birth === 'year' ? `${y}年`
    : p.cap90 && age >= 90 ? '90歳以上' : `${Math.floor(age / 10) * 10}代`;
  const address = p.address === 'street' ? `${m.pref}${m.city}${m.street}` : p.address === 'city' ? `${m.pref}${m.city}` : m.pref;
  return { name: p.name === 'keep' ? m.name : '（削除）', birth, address, amount: p.amount === 'raw' ? yen(m.amount) : band(m.amount) };
}

// For each member, how many members share the combination of the columns other than the name.
export function groupSizes(p: Processing, members: readonly Member[] = MEMBERS): number[] {
  const keys = members.map(m => { const s = shown(m, p); return `${s.birth}|${s.address}|${s.amount}`; });
  return keys.map(k => keys.filter(x => x === k).length);
}

export const uniqueRows = (p: Processing) => groupSizes(p).filter(n => n === 1).length;

// The one line under the table about the oldest members (90 and over) when the birth date is shown in decades: alone in
// their decades, or put together by "90歳以上にまとめる". null when there is nothing to say.
export function oldNote(p: Processing, members: readonly Member[] = MEMBERS): string | null {
  if (p.birth !== 'decade') return null;
  const sizes = groupSizes(p, members);
  const old = members.map((m, i) => ({ age: ageOf(m.birth), i })).filter(x => x.age >= 90);
  if (old.length === 0) return null;
  const ages = old.map(x => `${x.age}歳`).join('と');
  if (p.cap90) return old.every(x => sizes[x.i] > 1) ? `※ 90歳以上にまとめたので、${ages}の${old.length}人が同じ組になりました。` : null;
  const alone = old.filter(x => sizes[x.i] === 1);
  if (alone.length === 0) return null;
  return `※ ${alone.map(x => `${x.age}歳は「${Math.floor(x.age / 10) * 10}代」`).join('、')}で、それぞれ1人だけです。「90歳以上にまとめる」で同じ組にできます。`;
}
