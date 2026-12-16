// The data behind ethics/guidelines's demos (./guidelines.tsx), apart so that the tests can check it
// (../../guidelines-demo.test.mjs).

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

// The first shuffle of the cards (CardSorter deals them in seededOrder(RISK_CARDS, seed)): the four tiers mixed, no
// tier twice in a row, so that neither the list's order (banned → high → transparency → minimal) nor runs give them away.
export const RISK_SEED = 0;

// --- eu-timeline: when each part applies --------------------------------------------------------------------------------

export interface Day { y: number; m: number; d: number }
const MS_DAY = 86_400_000;
export const dayNumber = (t: Day) => Math.round(Date.UTC(t.y, t.m - 1, t.d) / MS_DAY);
export const daysBetween = (from: Day, to: Day) => dayNumber(to) - dayNumber(from);
export const dateText = (t: Day) => `${t.y}年${t.m}月${t.d}日`;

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
// Annex III's first date, moved by the amending regulation.
export const ANNEX3_ORIGINAL: Day = { y: 2026, m: 8, d: 2 };
export const ANNEX3_NOTE = '改正規則 (EU) 2026/1744（2026年7月発効）で延期';

export type Applied = { state: 'applied' } | { state: 'today' } | { state: 'before'; days: number };
export function applied(at: Day, date: Day): Applied {
  const days = daysBetween(at, date);
  return days < 0 ? { state: 'applied' } : days === 0 ? { state: 'today' } : { state: 'before', days };
}
export function appliedText(a: Applied) {
  return a.state === 'applied' ? '適用中' : a.state === 'today' ? 'この日から適用' : `適用前（あと ${a.days} 日）`;
}
