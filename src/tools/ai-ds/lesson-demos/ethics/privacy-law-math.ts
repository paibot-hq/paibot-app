// The data behind ethics/privacy-law's demos (./privacy-law.tsx), apart so that the tests can check it
// (../../privacy-law-demo.test.mjs).

import type { Lang } from '../lang';

type Other = Exclude<Lang, 'ja'>;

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

const CONSENT_BOX_WORDS: Record<Other, Record<ConsentBox, string>> = {
  en: { needed: 'Consent needed as a rule (provision to a third party)', 'not-needed': 'Consent not needed (not a third party)' },
  zh: { needed: '原则上需要本人同意（向第三方提供）', 'not-needed': '不需要同意（不属于第三方）' },
};
const CONSENT_CARD_WORDS: Record<Other, Record<string, { text: string; why: string }>> = {
  en: {
    outsource: { text: 'Entrusting sales analysis to an outside analytics company',
      why: 'Entrustment: a contractor within the purposes of use is not a third party, but the entrusting company must supervise the contractor.' },
    insurer: { text: 'Handing data to a partner insurer for its advertising',
      why: 'Provision to a third party: the data is handed over for another company\'s advertising, so the person\'s consent is needed as a rule. Instead of consent, the opt-out procedure is also possible (not for special care-required personal information and the like).' },
    merger: { text: 'Taking over the whole business in a merger',
      why: 'Business succession: a company that takes over the whole business, as in a merger, is not a third party (it uses the data within the purposes of use before the takeover).' },
    joint: { text: 'Using the data jointly with group companies after notifying the person in advance that it will be jointly used, of the scope of the joint users, the purposes of use and so on',
      why: 'Joint use: if the required matters are notified to the person in advance (or put in a state where the person can easily know them), the joint users are not third parties.' },
    group: { text: 'Handing data to a group company\'s sales promotion without telling the person anything',
      why: 'Provision to a third party: a group company is a separate company. Handing data over without the joint-use procedure needs the person\'s consent as a rule.' },
    public: { text: 'Handing a business partner a database built by collecting and organizing public social media profiles',
      why: 'Provision to a third party: even public information becomes personal data once it is organized into a database. Handing it over needs the person\'s consent as a rule.' },
  },
  zh: {
    outsource: { text: '把销售分析委托给外部的分析公司',
      why: '委托：在利用目的范围内的受托方不属于第三方，但委托方需要监督受托方。' },
    insurer: { text: '为了合作保险公司的宣传而交给对方',
      why: '向第三方提供：为了别家公司的宣传而交出数据，原则上需要本人同意。也可以用选择退出（opt-out）程序代替同意（需特别注意的个人信息等不可以）。' },
    merger: { text: '通过合并连同业务一起承继',
      why: '业务承继：通过合并等连同业务一起承继的一方不属于第三方（在承继前的利用目的范围内使用）。' },
    joint: { text: '事先把共同利用的意旨、共同利用者的范围、利用目的等通知本人之后，与集团公司共同利用',
      why: '共同利用：如果事先把必要事项通知本人（或置于本人容易知晓的状态），共同利用者就不属于第三方。' },
    group: { text: '不告知本人任何事，就交给集团公司用于促销',
      why: '向第三方提供：集团公司也是另一家公司。没有共同利用的程序就交出去的话，原则上需要本人同意。' },
    public: { text: '把收集整理社交媒体公开资料做成的数据库交给客户',
      why: '向第三方提供：即使是公开的信息，整理成数据库后也属于个人数据。交出去原则上需要本人同意。' },
  },
};
// The boxes and the cards in a language (the same ids, answers and order in every language, so the shuffles stay the same).
export const consentBoxes = (lang: Lang = 'ja'): readonly { id: ConsentBox; label: string }[] =>
  lang === 'ja' ? CONSENT_BOXES : CONSENT_BOXES.map(b => ({ id: b.id, label: CONSENT_BOX_WORDS[lang][b.id] }));
export const consentCards = (lang: Lang = 'ja'): readonly SortCard<ConsentBox>[] =>
  lang === 'ja' ? CONSENT_CARDS : CONSENT_CARDS.map(c => ({ ...c, ...CONSENT_CARD_WORDS[lang][c.id] }));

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

// The members' name and address in English and Chinese, by street (each member's own; names and places as Japanese
// names read in each language).
type MemberWords = { name: string; pref: string; city: string; street: string };
const MEMBER_WORDS: Record<Other, readonly MemberWords[]> = {
  en: [
    { name: 'Ichiro Aoyama', pref: 'Tokyo', city: 'Shinjuku', street: '1-2-3 Mihon-cho' },
    { name: 'Haruka Ishikawa', pref: 'Tokyo', city: 'Setagaya', street: '2-4-6 Mihon-cho' },
    { name: 'Makoto Ueda', pref: 'Tokyo', city: 'Minato', street: '3-1-8 Mihon-cho' },
    { name: 'Misaki Eto', pref: 'Tokyo', city: 'Nerima', street: '4-7-2 Mihon-cho' },
    { name: 'Ken Ono', pref: 'Osaka', city: 'Kita-ku, Osaka City', street: '5-3-9 Mihon-cho' },
    { name: 'Yuki Kato', pref: 'Osaka', city: 'Sakai', street: '6-5-1 Mihon-cho' },
    { name: 'Akira Kimura', pref: 'Kanagawa', city: 'Yokohama', street: '7-8-4 Mihon-cho' },
    { name: 'Tome Kubo', pref: 'Kanagawa', city: 'Kamakura', street: '8-2-7 Mihon-cho' },
    { name: 'Ren Koike', pref: 'Osaka', city: 'Toyonaka', street: '9-6-5 Mihon-cho' },
    { name: 'Yui Saito', pref: 'Osaka', city: 'Suita', street: '10-1-3 Mihon-cho' },
    { name: 'Osamu Shimizu', pref: 'Tokyo', city: 'Suginami', street: '11-9-2 Mihon-cho' },
    { name: 'Keiko Tanaka', pref: 'Tokyo', city: 'Shinagawa', street: '12-3-6 Mihon-cho' },
  ],
  zh: [
    { name: '青山 一郎', pref: '东京都', city: '新宿区', street: '见本町1-2-3' },
    { name: '石川 春香', pref: '东京都', city: '世田谷区', street: '见本町2-4-6' },
    { name: '上田 诚', pref: '东京都', city: '港区', street: '见本町3-1-8' },
    { name: '江藤 美咲', pref: '东京都', city: '练马区', street: '见本町4-7-2' },
    { name: '大野 健', pref: '大阪府', city: '大阪市北区', street: '见本町5-3-9' },
    { name: '加藤 由纪', pref: '大阪府', city: '堺市', street: '见本町6-5-1' },
    { name: '木村 昭', pref: '神奈川县', city: '横滨市', street: '见本町7-8-4' },
    { name: '久保 登美', pref: '神奈川县', city: '镰仓市', street: '见本町8-2-7' },
    { name: '小池 莲', pref: '大阪府', city: '丰中市', street: '见本町9-6-5' },
    { name: '齐藤 结衣', pref: '大阪府', city: '吹田市', street: '见本町10-1-3' },
    { name: '清水 修', pref: '东京都', city: '杉并区', street: '见本町11-9-2' },
    { name: '田中 惠子', pref: '东京都', city: '品川区', street: '见本町12-3-6' },
  ],
};
// A member's name and address in a language (a member not in MEMBERS keeps its own).
function memberWords(m: Member, lang: Lang): MemberWords {
  const i = MEMBERS.findIndex(x => x.street === m.street);
  return lang === 'ja' || i < 0 ? m : MEMBER_WORDS[lang][i];
}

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

export const yen = (x: number, lang: Lang = 'ja') =>
  lang === 'en' ? `¥${x.toLocaleString('en-US')}` : `${x.toLocaleString('en-US')}${lang === 'zh' ? '日元' : '円'}`;
const BANDS: Record<Lang, readonly [string, string, string]> = {
  ja: ['5,000円未満', '5,000円以上2万円未満', '2万円以上'],
  en: ['under ¥5,000', '¥5,000 to under ¥20,000', '¥20,000 or more'],
  zh: ['不足5,000日元', '5,000日元以上、不足2万日元', '2万日元以上'],
};
export function band(amount: number, lang: Lang = 'ja') {
  const [low, mid, high] = BANDS[lang];
  return amount < 5000 ? low : amount < 20000 ? mid : high;
}

export interface Shown { name: string; birth: string; address: string; amount: string }

// A member's values after the processing. "90歳以上にまとめる" counts only with decades.
const AGE_WORDS: Record<Lang, { year: (y: string) => string; over90: string; decade: (n: number) => string; dropped: string }> = {
  ja: { year: y => `${y}年`, over90: '90歳以上', decade: n => `${n}代`, dropped: '（削除）' },
  en: { year: y => y, over90: '90 and over', decade: n => `${n}s`, dropped: '(deleted)' },
  zh: { year: y => `${y}年`, over90: '90岁以上', decade: n => `${n}多岁`, dropped: '（已删除）' },
};
export function shown(m: Member, p: Processing, lang: Lang = 'ja'): Shown {
  const [y, mo, d] = m.birth.split('-');
  const age = ageOf(m.birth);
  const a = AGE_WORDS[lang], w = memberWords(m, lang);
  const birth = p.birth === 'date' ? `${y}/${mo}/${d}` : p.birth === 'year' ? a.year(y)
    : p.cap90 && age >= 90 ? a.over90 : a.decade(Math.floor(age / 10) * 10);
  const address = lang === 'en'
    ? (p.address === 'street' ? `${w.street}, ${w.city}, ${w.pref}` : p.address === 'city' ? `${w.city}, ${w.pref}` : w.pref)
    : p.address === 'street' ? `${w.pref}${w.city}${w.street}` : p.address === 'city' ? `${w.pref}${w.city}` : w.pref;
  return { name: p.name === 'keep' ? w.name : a.dropped, birth, address, amount: p.amount === 'raw' ? yen(m.amount, lang) : band(m.amount, lang) };
}

// For each member, how many members share the combination of the columns other than the name.
export function groupSizes(p: Processing, members: readonly Member[] = MEMBERS): number[] {
  const keys = members.map(m => { const s = shown(m, p); return `${s.birth}|${s.address}|${s.amount}`; });
  return keys.map(k => keys.filter(x => x === k).length);
}

export const uniqueRows = (p: Processing) => groupSizes(p).filter(n => n === 1).length;

// The one line under the table about the oldest members (90 and over) when the birth date is shown in decades: alone in
// their decades, or put together by "90歳以上にまとめる". null when there is nothing to say.
const listEn = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const OLD_WORDS: Record<Lang, { together: (ages: number[]) => string; alone: (xs: { age: number; decade: number }[]) => string }> = {
  ja: {
    together: ages => `※ 90歳以上にまとめたので、${ages.map(a => `${a}歳`).join('と')}の${ages.length}人が同じ組になりました。`,
    alone: xs => `※ ${xs.map(x => `${x.age}歳は「${x.decade}代」`).join('、')}で、それぞれ1人だけです。「90歳以上にまとめる」で同じ組にできます。`,
  },
  en: {
    together: ages => `* Grouped as "90 and over", so the ${ages.length} people aged ${listEn(ages.map(String))} are now in the same group.`,
    alone: xs => `* ${listEn(xs.map(x => `Age ${x.age} is in "${x.decade}s"`))}, each the only one there. Grouping 90+ as "90 and over" puts them in the same group.`,
  },
  zh: {
    together: ages => `※ 合并为“90岁以上”后，${ages.map(a => `${a}岁`).join('和')}这${ages.length}人成了同一组。`,
    alone: xs => `※ ${xs.map(x => `${x.age}岁属于“${x.decade}多岁”`).join('，')}，各自只有1人。把90岁以上合并为“90岁以上”，就能成为同一组。`,
  },
};
export function oldNote(p: Processing, members: readonly Member[] = MEMBERS, lang: Lang = 'ja'): string | null {
  if (p.birth !== 'decade') return null;
  const sizes = groupSizes(p, members);
  const old = members.map((m, i) => ({ age: ageOf(m.birth), i })).filter(x => x.age >= 90);
  if (old.length === 0) return null;
  const words = OLD_WORDS[lang];
  if (p.cap90) return old.every(x => sizes[x.i] > 1) ? words.together(old.map(x => x.age)) : null;
  const alone = old.filter(x => sizes[x.i] === 1);
  if (alone.length === 0) return null;
  return words.alone(alone.map(x => ({ age: x.age, decade: Math.floor(x.age / 10) * 10 })));
}
