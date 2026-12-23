// A bill: lines of quantity × unit price, and what the choice behind it means besides money (`traits`). The prices are made up for
// practice, in round numbers, and each lab says so; real ones differ by Region and change.
export interface CostState {
  // The unit of money, after the number. Left out: ドル.
  money?: string;
  // `months`: the total is shown for so many months. Left out: 1.
  months?: number;
  // Numbers that several lines count with, each perhaps set by a control of its own: { hours: 730, servers: 4 }.
  factors?: Record<string, number>;
  // A quantity or a price is a number, or a product of factors and numbers: "hours * servers".
  lines: Record<string, { label: string; qty: number | string; unit: string; price: number | string } | null>;
  traits?: Record<string, { label: string; value: string }>;
}
export interface CostWant { max?: number; min?: number; traits?: Record<string, string | string[]> }
const round = (value: number) => Math.round(value * 1e6) / 1e6;
const value = (state: CostState, given: number | string) => typeof given === 'number' ? given : round(given.split('*').reduce((product, part) => {
  const name = part.trim(), number = state.factors?.[name] ?? Number(name);
  if (!name || Number.isNaN(number)) throw new Error(`no factor ${name}`);
  return product * number;
}, 1));
export const amounts = (state: CostState) => Object.entries(state.lines).flatMap(([id, line]) => {
  if (!line) return [];
  const qty = value(state, line.qty), price = value(state, line.price);
  return [{ id, label: line.label, unit: line.unit, qty, price, amount: round(qty * price) }];
});
export const total = (state: CostState) => round(amounts(state).reduce((sum, line) => sum + line.amount, 0) * (state.months ?? 1));
export const costHolds = (state: CostState, want: CostWant) => (want.max === undefined || total(state) <= want.max) && (want.min === undefined || total(state) >= want.min)
  && Object.entries(want.traits ?? {}).every(([id, values]) => ([] as string[]).concat(values).includes(state.traits?.[id]?.value ?? ''));
