import type { Line } from '../../shell/driver.ts';
import type { Lab } from '../../lab-types.ts';
import { random, shuffled } from '../../exam/exams.ts';
import { CONTAINERS_BOOK, type ContainersArea } from '../catalog.ts';

// The hands-on test of the containers book (/infra/containers/exam/cka): tasks done at a terminal, each on a cluster of its own (../../kube) and
// marked by what stands there when it is left. The tasks are ./tasks/<area>.json. This file says what a task is, which ones make a paper and what
// they are worth; ./tasks-grade.ts looks at the cluster, ./tasks-progress.ts keeps the run, ./cka.tsx is the page. Tried by
// scripts/infra/verify.mjs --book containers exam, done blind with scripts/infra/containers/tasks.mjs.
//
// Read on 2026-12-24 (docs/plans/containers-practice.md): 2 hours, "15-20 performance-based tasks", 66% to pass, Kubernetes v1.37, and the areas' shares.
export interface TaskCheck {
  // What is looked at, told with the result.
  what: string;
  points: number;
  // A test run by root on a copy of the cluster (`on`, pc01 when left out) as the task is left: the points are won when it exits 0. It looks at what
  // came about, not at how. None may hold before anything is done.
  state: string; on?: string;
}
export interface Task {
  id: string;
  // Its place in a paper (SLOTS) and the learning item to go back to.
  slot: string; item: string;
  title: string;
  // The request, then what it asks for, one by one.
  ask: string; needs: string[];
  // As a lab's (../../lab-types.ts).
  cluster: NonNullable<Lab['cluster']>; setup?: Lab['setup'];
  checks: TaskCheck[];
  // One way to do it, as typed, and why; shown only once the test is over.
  answer: (string | Line)[]; why: string;
  // Only once somebody other than its writer has done it blind (scripts/infra/containers/review.md).
  published: boolean; reviewedAt?: string;
}

// A paper has one task from each of these; every task of a slot is worth its points. Each area's points are its share of the exam.
export interface Slot { id: string; area: ContainersArea; points: number }
export const SLOTS: readonly Slot[] = [
  { id: 'nodes', area: 'a1', points: 7 }, { id: 'control-plane', area: 'a1', points: 7 }, { id: 'usage', area: 'a1', points: 4 }, { id: 'output', area: 'a1', points: 5 }, { id: 'connectivity', area: 'a1', points: 7 },
  { id: 'access', area: 'a2', points: 6 }, { id: 'lifecycle', area: 'a2', points: 7 }, { id: 'packages', area: 'a2', points: 6 }, { id: 'extensions', area: 'a2', points: 6 },
  { id: 'policies', area: 'a3', points: 7 }, { id: 'services', area: 'a3', points: 6 }, { id: 'entry', area: 'a3', points: 7 },
  { id: 'apps', area: 'a4', points: 7 }, { id: 'placement', area: 'a4', points: 8 },
  { id: 'classes', area: 'a5', points: 5 }, { id: 'claims', area: 'a5', points: 5 },
];
export const areaOf = (task: Task) => SLOTS.find(slot => slot.id === task.slot)!.area;
export const TASK_AREAS: readonly ContainersArea[] = [...new Set(SLOTS.map(slot => slot.area))];
export const FULL = SLOTS.reduce((sum, slot) => sum + slot.points, 0);

export const TASK_EXAM = { id: 'cka', code: 'CKA', certification: 'Certified Kubernetes Administrator', minutes: 120, passPercent: 66, size: SLOTS.length } as const;
export const TASK_EXAM_PATH = `${CONTAINERS_BOOK.base}/exam/${TASK_EXAM.id}`;

// Whether every slot has a task that may be shown.
export const canDrawTasks = (pool: readonly Task[]) => SLOTS.every(slot => pool.some(task => task.slot === slot.id));

// A paper is known by a name in the address, as the other tests' are (../../exam/exams.ts): seven letters that shuffle the tasks, and a last one that says
// which paper of that shuffle it is. So the papers of one shuffle, one after the other, have no task in common while the slots have fresh ones.
export function drawTasks(paper: string, pool: readonly Task[]): Task[] {
  const next = random(paper.slice(0, -1)), round = parseInt(paper.slice(-1), 36) || 0;
  const drawn = SLOTS.flatMap(slot => {
    const list = shuffled(pool.filter(task => task.slot === slot.id).sort((a, b) => a.id < b.id ? -1 : 1), next);
    return list.length ? [list[round % list.length]] : [];
  });
  return shuffled(drawn, next);
}
// The paper to do after this one: the rest of its shuffle, then a new one.
export const PAPERS = 2;
export const freshPaper = () => `${Array.from(crypto.getRandomValues(new Uint8Array(7)), byte => (byte % 36).toString(36)).join('')}0`;
export const paperAfter = (paper: string | undefined) => {
  const round = paper ? parseInt(paper.slice(-1), 36) + 1 : PAPERS;
  return paper && round < PAPERS ? paper.slice(0, -1) + round : freshPaper();
};

// Which of a task's checks held; null: its terminal was never opened.
export type Marks = boolean[] | null;
export const score = (task: Task, marks: Marks | undefined) => task.checks.reduce((sum, check, at) => sum + (marks?.[at] ? check.points : 0), 0);
export const isFull = (task: Task, marks: Marks | undefined) => score(task, marks) === worth(task);
export const worth = (task: Task) => task.checks.reduce((sum, check) => sum + check.points, 0);
