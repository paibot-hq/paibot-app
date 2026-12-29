// The receipts and the dominoes of the demos in ./proofs.tsx, as the lesson has them.

// The rule "if the coupon was used (p), then a member (q)" is broken only by p true and q false.
export const implies = (p: boolean, q: boolean) => !p || q;

// A receipt shows one side: whether the coupon was used, or whether it is a member's.
export interface Receipt { id: string; side: 'coupon' | 'member'; value: boolean; text: string }
export const RECEIPTS: readonly Receipt[] = [
  { id: 'used', side: 'coupon', value: true, text: '使った' },
  { id: 'unused', side: 'coupon', value: false, text: '使っていない' },
  { id: 'member', side: 'member', value: true, text: '会員' },
  { id: 'guest', side: 'member', value: false, text: '会員でない' },
];
// What the hidden side would have to say for the rule to be broken, or null when nothing there can break it.
export function breaking(receipt: Receipt): string | null {
  const back = [true, false].find(hidden => receipt.side === 'coupon' ? !implies(receipt.value, hidden) : !implies(hidden, receipt.value));
  if (back === undefined) return null;
  return RECEIPTS.find(other => other.side !== receipt.side && other.value === back)!.text;
}
export const mustTurn = RECEIPTS.filter(receipt => breaking(receipt) !== null).map(receipt => receipt.id);

// Eight dominoes: the n-th stands for "1 + 3 + ... + (2n - 1) = n^2". How many fall, one state a domino: none when the first is not
// pushed, up to the gap when the step from there to the next is missing.
export const DOMINOES = 8;
export const GAP_AFTER = 4;
export const reach = (pushed: boolean, gap: boolean) => !pushed ? 0 : gap ? GAP_AFTER : DOMINOES;
export const oddSum = (n: number) => Array.from({ length: n }, (_, k) => 2 * k + 1);
