// strategy/accounting's demos (./accounting.tsx): the coffee stand's month by the number of cups, and its books as transactions come in.

export interface Shop { price: number; variable: number; fixed: number }
export const SHOP: Shop = { price: 500, variable: 150, fixed: 420_000 };

// The three moves the reader can try, alone or together.
export const MOVES = [
  { id: 'price', label: '50円値上げ', apply: (s: Shop): Shop => ({ ...s, price: s.price + 50 }) },
  { id: 'beans', label: '材料を30円安く', apply: (s: Shop): Shop => ({ ...s, variable: s.variable - 30 }) },
  { id: 'rent', label: '家賃を5万円下げる', apply: (s: Shop): Shop => ({ ...s, fixed: s.fixed - 50_000 }) },
] as const;
export type MoveId = typeof MOVES[number]['id'];
export const shopWith = (moves: readonly MoveId[]): Shop => MOVES.filter(m => moves.includes(m.id)).reduce<Shop>((s, m) => m.apply(s), SHOP);

export const profitAt = (s: Shop, cups: number) => (s.price - s.variable) * cups - s.fixed;
// Where the lines cross, and the first whole cup at which the month is not a loss.
export const breakEven = (s: Shop) => s.fixed / (s.price - s.variable);
export const breakEvenCups = (s: Shop) => Math.ceil(breakEven(s) - 1e-9);

// The books, in 万円. The profit so far is part of the owner's equity, so the two sides always balance.
export interface Books { cash: number; receivable: number; stock: number; machine: number; loan: number; capital: number; profit: number }
export const OPENING: Books = { cash: 40, receivable: 0, stock: 20, machine: 40, loan: 30, capital: 70, profit: 0 };
type Change = Partial<Record<Exclude<keyof Books, 'capital'>, number>>;
export interface Deal { id: string; label: string; change: Change; why: string }
export const DEALS: readonly Deal[] = [
  { id: 'cash-sale', label: '現金で売る', change: { cash: 10, stock: -3, profit: 7 }, why: '売上10万円から、使った材料3万円を引いた分が利益です' },
  { id: 'credit-sale', label: '後払いで売る', change: { receivable: 10, stock: -3, profit: 7 }, why: '売った時点で利益になりますが、受け取ったのは「あとで払う」という約束（売掛金）だけです' },
  { id: 'collect', label: '後払いを回収', change: { cash: 10, receivable: -10 }, why: '約束が現金に変わっただけ。利益は売ったときに数え終わっています' },
  { id: 'buy-stock', label: '材料を仕入れる', change: { cash: -15, stock: 15 }, why: '現金が在庫に置き換わりました。費用になるのは、使ったときです' },
  { id: 'rent', label: '家賃を払う', change: { cash: -8, profit: -8 }, why: '売れなくても出ていく固定費です' },
  { id: 'machine', label: '機械を買う', change: { cash: -20, machine: 20 }, why: '現金が設備に置き換わりました。代金は、使う年数に分けて費用にします' },
  { id: 'borrow', label: '銀行から借りる', change: { cash: 10, loan: 10 }, why: '返す義務（負債）も同じだけ増えたので、利益ではありません' },
  { id: 'repay', label: '元金を返す', change: { cash: -10, loan: -10 }, why: '借りたお金を返すのは費用ではないので、利益は減りません' },
];
export const MAX_DEALS = 12;

export const assetsOf = (b: Books) => b.cash + b.receivable + b.stock + b.machine;
export const claimsOf = (b: Books) => b.loan + b.capital + b.profit;

// What stands in the way of a deal: null when it can be done.
export function blocked(b: Books, deal: Deal): 'cash' | 'receivable' | 'stock' | 'loan' | null {
  for (const key of ['cash', 'receivable', 'stock', 'loan'] as const) if (b[key] + (deal.change[key] ?? 0) < 0) return key;
  return null;
}
export function apply(b: Books, deal: Deal): Books {
  const next = { ...b };
  for (const [key, by] of Object.entries(deal.change) as [keyof Change, number][]) next[key] += by;
  return next;
}
export const dealOf = (id: string) => DEALS.find(d => d.id === id)!;
export const booksAfter = (ids: readonly string[]) => ids.reduce((b, id) => apply(b, dealOf(id)), OPENING);
