// The hands-on part of the cloud book: small models of how a cloud decides, counts and connects, as data. Nothing here reaches a
// real cloud or needs an account. A lab is either a sorting game (`sort`) or a model with controls: each control sets some values of
// the model's state, the model is worked out again at once (./policy.ts, ./vpc.ts, ./cost.ts, ./capacity.ts, ./queue.ts), and a task is done when
// everything in its `want` holds.
import type { PolicyState, PolicyWant } from './policy.ts';
import type { VpcState, VpcWant } from './vpc.ts';
import type { CostState, CostWant } from './cost.ts';
import type { CapacityState, CapacityWant } from './capacity.ts';
import type { QueueState, QueueWant } from './queue.ts';

export interface SortLab {
  kind: 'sort'; title: string; intro?: string;
  // 2-4 bins; every card belongs to exactly one of them (its number, from 0) and says why.
  bins: string[];
  cards: { text: string; bin: number; why: string }[];
}
// `set`: values by their path in the state ("policies.読むだけ.on": true). The first option is chosen at the start, or `start`.
export interface Control { id: string; label: string; options: { label: string; set: Record<string, unknown> }[]; start?: number }
export interface Task<Want> {
  ask: string; hint: string;
  // The model answer: the option of each control that matters (its number, from 0). The others may stand as they are.
  answer: Record<string, number>;
  want: Want;
  // What just happened, told when the task is done.
  done: string;
}
interface ModelLab<Kind extends string, State, Want> { kind: Kind; title: string; intro?: string; state: State; controls: Control[]; tasks: Task<Want>[] }
export type PolicyLab = ModelLab<'policy', PolicyState, PolicyWant>;
export type VpcLab = ModelLab<'vpc', VpcState, VpcWant>;
export type CostLab = ModelLab<'cost', CostState, CostWant>;
export type CapacityLab = ModelLab<'capacity', CapacityState, CapacityWant>;
export type QueueLab = ModelLab<'queue', QueueState, QueueWant>;
export type AnyModelLab = PolicyLab | VpcLab | CostLab | CapacityLab | QueueLab;
export type CloudLab = SortLab | AnyModelLab;
// The labs of an item: those its lesson's steps show, by name, and the one before the practice sets.
export interface CloudLabs { demos: Record<string, CloudLab>; drill?: CloudLab }
