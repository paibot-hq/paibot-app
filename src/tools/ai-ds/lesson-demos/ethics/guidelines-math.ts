// The data behind ethics/guidelines's demos (./guidelines.tsx), apart so that the tests can check it
// (../../guidelines-demo.test.mjs).

import type { Lang } from '../lang';

type Other = Exclude<Lang, 'ja'>;

// --- eu-risk-sort: the EU AI Act's four tiers ---------------------------------------------------------------------------

export type Tier = 'banned' | 'high' | 'transparency' | 'minimal';

export const TIERS: readonly { id: Tier; label: string; duty: string }[] = [
  { id: 'banned', label: '禁止', duty: '使ってはならない（禁止）' },
  { id: 'high', label: '高リスク', duty: 'リスク管理・データ品質・人による監視など' },
  { id: 'transparency', label: '透明性の義務', duty: 'AI であることを知らせる' },
  { id: 'minimal', label: '最小リスク（特別な義務なし）', duty: '特別な義務なし' },
];

export const RISK_CARDS: readonly { id: string; text: string; answer: Tier; why: string }[] = [
  { id: 'social', text: '人の社会的な振る舞いから点数を付けて、不当に不利に扱うソーシャルスコアリング', answer: 'banned',
    why: '許容できないリスクの利用として禁止されている。' },
  { id: 'hiring', text: '採用で応募書類を選別する AI', answer: 'high', why: '雇用の分野は附属書 III に挙がる高リスク。' },
  { id: 'admission', text: '入学者の選抜に使う AI（教育）', answer: 'high', why: '教育（入学者の選抜など）の分野は附属書 III に挙がる高リスク。' },
  { id: 'credit', text: '融資のための信用評価の AI', answer: 'high', why: '個人の信用評価は附属書 III に挙がる高リスク。' },
  { id: 'chatbot', text: 'Web サイトで顧客の質問に答えるチャットボット', answer: 'transparency',
    why: '人と対話する AI は、相手が AI と話していると分かるようにする透明性の義務がある。' },
  { id: 'deepfake', text: '実在の人物そっくりの合成動画（ディープフェイク）を作って公開する', answer: 'transparency',
    why: 'ディープフェイクには、AI で作ったことを開示する透明性の義務がある。' },
  { id: 'spam', text: '迷惑メールの振り分け', answer: 'minimal', why: '人の権利への影響が小さい最小リスクの典型で、特別な義務はない。' },
  { id: 'stock', text: '在庫数の予測', answer: 'minimal', why: '人の権利や安全への影響が小さい最小リスクで、特別な義務はない。' },
];

const TIER_WORDS: Record<Other, Record<Tier, { label: string; duty: string }>> = {
  en: {
    banned: { label: 'Prohibited', duty: 'must not be used (prohibited)' },
    high: { label: 'High-risk', duty: 'risk management, data quality, human oversight, etc.' },
    transparency: { label: 'Transparency obligations', duty: 'disclose that it is AI' },
    minimal: { label: 'Minimal risk (no special obligations)', duty: 'no special obligations' },
  },
  zh: {
    banned: { label: '禁止', duty: '不得使用（禁止）' },
    high: { label: '高风险', duty: '风险管理、数据质量、人工监督等' },
    transparency: { label: '透明度义务', duty: '告知这是 AI' },
    minimal: { label: '最低风险（没有特别的义务）', duty: '没有特别的义务' },
  },
};
const RISK_CARD_WORDS: Record<Other, Record<string, { text: string; why: string }>> = {
  en: {
    social: { text: 'Social scoring that rates people by their social behavior and treats them unfairly', why: 'Prohibited as a use posing unacceptable risk.' },
    hiring: { text: 'An AI that screens application documents in hiring', why: 'Employment is an area listed in Annex III: high-risk.' },
    admission: { text: 'An AI used to select students for admission (education)', why: 'Education (such as selecting students for admission) is an area listed in Annex III: high-risk.' },
    credit: { text: 'An AI that assesses creditworthiness for loans', why: 'Credit scoring of individuals is listed in Annex III: high-risk.' },
    chatbot: { text: 'A chatbot that answers customers\' questions on a website', why: 'An AI that talks with people has a transparency obligation to let them know they are talking with an AI.' },
    deepfake: { text: 'Making and publishing a synthetic video that looks just like a real person (deepfake)', why: 'Deepfakes carry a transparency obligation to disclose that they were made with AI.' },
    spam: { text: 'Spam filtering', why: 'A typical minimal-risk use with little effect on people\'s rights; no special obligations.' },
    stock: { text: 'Forecasting stock levels', why: 'Minimal risk with little effect on people\'s rights or safety; no special obligations.' },
  },
  zh: {
    social: { text: '根据人的社会行为打分，并据此不当地给予不利对待的社会评分', why: '作为具有不可接受风险的用途而被禁止。' },
    hiring: { text: '在招聘中筛选简历的 AI', why: '就业领域列在附件 III 中，属于高风险。' },
    admission: { text: '用于选拔入学者的 AI（教育）', why: '教育（入学者选拔等）领域列在附件 III 中，属于高风险。' },
    credit: { text: '用于贷款的信用评估 AI', why: '个人信用评估列在附件 III 中，属于高风险。' },
    chatbot: { text: '在网站上回答顾客提问的聊天机器人', why: '与人对话的 AI 负有透明度义务，要让对方知道自己在和 AI 对话。' },
    deepfake: { text: '制作并公开与真实人物一模一样的合成视频（深度伪造）', why: '深度伪造负有透明度义务，要披露它是用 AI 制作的。' },
    spam: { text: '垃圾邮件的分拣', why: '对人的权利影响很小的最低风险的典型例子，没有特别的义务。' },
    stock: { text: '库存数量的预测', why: '对人的权利和安全影响很小的最低风险，没有特别的义务。' },
  },
};
// The tiers and the cards in a language (the same ids, answers and order in every language).
export const tiers = (lang: Lang = 'ja'): readonly { id: Tier; label: string; duty: string }[] =>
  lang === 'ja' ? TIERS : TIERS.map(t => ({ id: t.id, ...TIER_WORDS[lang][t.id] }));
export const riskCards = (lang: Lang = 'ja'): readonly { id: string; text: string; answer: Tier; why: string }[] =>
  lang === 'ja' ? RISK_CARDS : RISK_CARDS.map(c => ({ ...c, ...RISK_CARD_WORDS[lang][c.id] }));

// The first shuffle of the cards (CardSorter deals them in seededOrder(RISK_CARDS, seed)): the four tiers mixed, no
// tier twice in a row, so that neither the list's order (banned → high → transparency → minimal) nor runs give them away.
export const RISK_SEED = 0;

// --- eu-timeline: when each part applies --------------------------------------------------------------------------------

export interface Day { y: number; m: number; d: number }
const MS_DAY = 86_400_000;
export const dayNumber = (t: Day) => Math.round(Date.UTC(t.y, t.m - 1, t.d) / MS_DAY);
export const daysBetween = (from: Day, to: Day) => dayNumber(to) - dayNumber(from);
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateText = (t: Day, lang: Lang = 'ja') => (lang === 'en' ? `${MONTHS_EN[t.m - 1]} ${t.d}, ${t.y}` : `${t.y}年${t.m}月${t.d}日`);

export const FIRST_MONTH: Day = { y: 2024, m: 8, d: 1 };
export const LAST_MONTH: Day = { y: 2028, m: 12, d: 1 };
export const LESSON_DAY: Day = { y: 2026, m: 12, d: 16 };

// The slider's months: index 0 is 2024-08-01, the last 2028-12-01.
export const monthIndex = (t: Day) => (t.y - FIRST_MONTH.y) * 12 + (t.m - FIRST_MONTH.m);
export const MONTH_COUNT = monthIndex(LAST_MONTH) + 1;
export function monthDay(i: number): Day {
  const k = Math.min(MONTH_COUNT - 1, Math.max(0, Math.round(i))) + FIRST_MONTH.m - 1;
  return { y: FIRST_MONTH.y + Math.floor(k / 12), m: (k % 12) + 1, d: 1 };
}

export interface Milestone { id: string; label: string; short: string; date: Day; provision: boolean }

export const ENTRY_INTO_FORCE: Milestone = { id: 'force', label: '発効', short: '発効', date: { y: 2024, m: 8, d: 1 }, provision: false };
export const MILESTONES: readonly Milestone[] = [
  ENTRY_INTO_FORCE,
  { id: 'banned', label: '禁止規定', short: '禁止', date: { y: 2025, m: 2, d: 2 }, provision: true },
  { id: 'gpai', label: '汎用目的 AI モデルの提供者の義務', short: '汎用 AI', date: { y: 2025, m: 8, d: 2 }, provision: true },
  { id: 'transparency', label: '透明性の義務（第50条）', short: '透明性', date: { y: 2026, m: 8, d: 2 }, provision: true },
  { id: 'annex3', label: '附属書 III の高リスク AI の義務', short: '附属書 III', date: { y: 2027, m: 12, d: 2 }, provision: true },
];
const MILESTONE_WORDS: Record<Other, Record<string, { label: string; short: string }>> = {
  en: {
    force: { label: 'Entry into force', short: 'In force' },
    banned: { label: 'Prohibitions', short: 'Prohibited' },
    gpai: { label: 'Obligations for providers of general-purpose AI models', short: 'GPAI' },
    transparency: { label: 'Transparency obligations (Article 50)', short: 'Transparency' },
    annex3: { label: 'Obligations for high-risk AI under Annex III', short: 'Annex III' },
  },
  zh: {
    force: { label: '生效', short: '生效' },
    banned: { label: '禁止性规定', short: '禁止' },
    gpai: { label: '通用目的 AI 模型提供者的义务', short: '通用 AI' },
    transparency: { label: '透明度义务（第50条）', short: '透明度' },
    annex3: { label: '附件 III 高风险 AI 的义务', short: '附件 III' },
  },
};
// The milestones in a language (the same ids, dates and order in every language).
export const milestones = (lang: Lang = 'ja'): readonly Milestone[] =>
  lang === 'ja' ? MILESTONES : MILESTONES.map(m => ({ ...m, ...MILESTONE_WORDS[lang][m.id] }));

// Annex III's first date, moved by the amending regulation.
export const ANNEX3_ORIGINAL: Day = { y: 2026, m: 8, d: 2 };
export const ANNEX3_NOTE = '改正規則 (EU) 2026/1744（2026年7月発効）で延期';
const ANNEX3_NOTES: Record<Lang, string> = {
  ja: ANNEX3_NOTE,
  en: 'Postponed by amending Regulation (EU) 2026/1744 (in force since July 2026)',
  zh: '因修订条例 (EU) 2026/1744（2026年7月生效）而推迟',
};
export const annex3Note = (lang: Lang = 'ja') => ANNEX3_NOTES[lang];

export type Applied = { state: 'applied' } | { state: 'today' } | { state: 'before'; days: number };
export function applied(at: Day, date: Day): Applied {
  const days = daysBetween(at, date);
  return days < 0 ? { state: 'applied' } : days === 0 ? { state: 'today' } : { state: 'before', days };
}
export function appliedText(a: Applied, lang: Lang = 'ja') {
  if (lang === 'en') return a.state === 'applied' ? 'Applies' : a.state === 'today' ? 'Applies from this day' : `Not yet (${a.days} ${a.days === 1 ? 'day' : 'days'} to go)`;
  if (lang === 'zh') return a.state === 'applied' ? '已适用' : a.state === 'today' ? '自这一天起适用' : `尚未适用（还有 ${a.days} 天）`;
  return a.state === 'applied' ? '適用中' : a.state === 'today' ? 'この日から適用' : `適用前（あと ${a.days} 日）`;
}
