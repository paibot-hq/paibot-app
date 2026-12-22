// A bill: lines of quantity × unit price, and what the choice behind it means besides money (`traits`). The prices are made up for
// practice, in round numbers, and each lab says so; real ones differ by Region and change.
export interface CostState {
  // The unit of money, after the number. Left out: ドル.
  money?: string;
  // `months`: the total is shown for so many months. Left out: 1.
  months?: number;
  lines: Record<string, { label: string; qty: number; unit: string; price: number } | null>;
  traits?: Record<string, { label: string; value: string }>;
}
export interface CostWant { max?: number; min?: number; traits?: Record<string, string | string[]> }
const round = (value: number) => Math.round(value * 1e6) / 1e6;
export const amounts = (state: CostState) => Object.entries(state.lines).flatMap(([id, line]) => line ? [{ id, ...line, amount: round(line.qty * line.price) }] : []);
export const total = (state: CostState) => round(amounts(state).reduce((sum, line) => sum + line.amount, 0) * (state.months ?? 1));
export const costHolds = (state: CostState, want: CostWant) => (want.max === undefined || total(state) <= want.max) && (want.min === undefined || total(state) >= want.min)
  && Object.entries(want.traits ?? {}).every(([id, values]) => ([] as string[]).concat(values).includes(state.traits?.[id]?.value ?? ''));
