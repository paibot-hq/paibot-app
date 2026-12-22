import { capacityHolds } from './capacity.ts';
import { costHolds } from './cost.ts';
import { policyHolds } from './policy.ts';
import { queueHolds } from './queue.ts';
import { vpcHolds } from './vpc.ts';
import type { AnyModelLab, Control } from './types.ts';

export type Chosen = Record<string, number>;
export const starting = (controls: Control[]): Chosen => Object.fromEntries(controls.map(c => [c.id, c.start ?? 0]));
// The state with every control's chosen values put in. A path that leads nowhere is an error of the lab's.
export function stateOf<Lab extends AnyModelLab>(lab: Lab, chosen: Chosen): Lab['state'] {
  const state = structuredClone(lab.state) as unknown as Record<string, unknown>;
  for (const control of lab.controls) for (const [path, value] of Object.entries(control.options[chosen[control.id] ?? 0].set)) {
    const parts = path.split('.'), last = parts.pop()!;
    let at = state;
    for (const part of parts) { if (typeof at[part] !== 'object' || at[part] === null) throw new Error(`${control.id}: no ${path} in the state`); at = at[part] as Record<string, unknown>; }
    at[last] = structuredClone(value);
  }
  return state as unknown as Lab['state'];
}
export function wantHolds(lab: AnyModelLab, chosen: Chosen, n: number): boolean {
  const state = stateOf(lab, chosen);
  if (lab.kind === 'policy') return policyHolds(state as typeof lab.state, lab.tasks[n].want);
  if (lab.kind === 'vpc') return vpcHolds(state as typeof lab.state, lab.tasks[n].want);
  if (lab.kind === 'cost') return costHolds(state as typeof lab.state, lab.tasks[n].want);
  if (lab.kind === 'queue') return queueHolds(state as typeof lab.state, lab.tasks[n].want);
  return capacityHolds(state as typeof lab.state, lab.tasks[n].want);
}
