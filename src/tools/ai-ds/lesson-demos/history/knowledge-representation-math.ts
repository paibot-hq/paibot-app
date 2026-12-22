// The reasoning behind history/knowledge-representation's demos (./knowledge-representation.tsx), apart so that the tests
// can check it (../../knowledge-representation-demo.test.mjs).

import type { Lang } from '../lang';

// The facts, conclusions, concepts and properties are named in Japanese inside (they are the ids the reasoning compares);
// termText gives the words shown on the page in each language.
const TERMS: Readonly<Record<string, Readonly<Record<'en' | 'zh', string>>>> = {
  羽毛がある: { en: 'has feathers', zh: '有羽毛' },
  泳ぐ: { en: 'swims', zh: '会游泳' },
  飛べない: { en: 'cannot fly', zh: '不会飞' },
  毛がある: { en: 'has fur', zh: '有毛' },
  縞模様がある: { en: 'has stripes', zh: '有条纹' },
  ひづめがある: { en: 'has hooves', zh: '有蹄' },
  鳥である: { en: 'is a bird', zh: '是鸟' },
  ペンギンである: { en: 'is a penguin', zh: '是企鹅' },
  哺乳類である: { en: 'is a mammal', zh: '是哺乳动物' },
  シマウマである: { en: 'is a zebra', zh: '是斑马' },
  動物: { en: 'animal', zh: '动物' },
  鳥: { en: 'bird', zh: '鸟' },
  哺乳類: { en: 'mammal', zh: '哺乳动物' },
  カナリア: { en: 'canary', zh: '金丝雀' },
  ペンギン: { en: 'penguin', zh: '企鹅' },
  犬: { en: 'dog', zh: '狗' },
  柴犬: { en: 'Shiba Inu', zh: '柴犬' },
  呼吸する: { en: 'breathes', zh: '会呼吸' },
  翼を持つ: { en: 'has wings', zh: '有翅膀' },
  飛べる: { en: 'can fly', zh: '会飞' },
  黄色い: { en: 'is yellow', zh: '是黄色的' },
};
export const termText = (term: string, lang: Lang = 'ja'): string => (lang === 'ja' ? term : TERMS[term]?.[lang] ?? term);

// --- inference-chain: forward and backward chaining over four rules ------------------------------------------------------

export interface Rule { id: string; if: readonly string[]; then: string }

export const RULES: readonly Rule[] = [
  { id: 'R1', if: ['羽毛がある'], then: '鳥である' },
  { id: 'R2', if: ['鳥である', '泳ぐ', '飛べない'], then: 'ペンギンである' },
  { id: 'R3', if: ['毛がある'], then: '哺乳類である' },
  { id: 'R4', if: ['哺乳類である', '縞模様がある', 'ひづめがある'], then: 'シマウマである' },
];

// The facts that can be switched on and off (the others are only concluded).
export const BASE_FACTS = ['羽毛がある', '泳ぐ', '飛べない', '毛がある', '縞模様がある', 'ひづめがある'] as const;
export const INITIAL_FACTS: readonly string[] = ['羽毛がある', '泳ぐ', '飛べない'];
export const GOALS = ['ペンギンである', 'シマウマである'] as const;

export interface ForwardState {
  facts: string[]; // the facts switched on, then the concluded ones in the order they were added
  added: string[]; // the concluded ones
  checks: number; // rules looked at so far (counting each time)
  last: { rule: number; holds: boolean; added: boolean } | null; // the rule looked at by the last step
  round: number; // 1, 2, …: the pass through R1 → R4 the last step belongs to
  done: boolean; // a whole pass added nothing
}

// Every state of forward chaining: one rule a step, R1 → R4 in turn; a rule whose conditions all hold adds its conclusion
// (if new). It stops at the end of a pass that added nothing.
export function forwardTrace(on: readonly string[], rules: readonly Rule[] = RULES): ForwardState[] {
  let s: ForwardState = { facts: [...on], added: [], checks: 0, last: null, round: 0, done: false };
  const states = [s];
  let addedThisRound = false;
  for (let guard = 0; guard < 100 && !s.done; guard++) {
    const i = s.checks % rules.length, rule = rules[i];
    if (i === 0) addedThisRound = false;
    const holds = rule.if.every(c => s.facts.includes(c));
    const added = holds && !s.facts.includes(rule.then);
    if (added) addedThisRound = true;
    const done = i === rules.length - 1 && !addedThisRound;
    s = {
      facts: added ? [...s.facts, rule.then] : s.facts, added: added ? [...s.added, rule.then] : s.added, checks: s.checks + 1,
      last: { rule: i, holds, added }, round: Math.floor(s.checks / rules.length) + 1, done,
    };
    states.push(s);
  }
  return states;
}

export type GoalStatus = 'ok' | 'fail' | 'skip';

// One goal of backward chaining: a fact to look up, or the conclusion of a rule whose conditions become subgoals.
export interface GoalNode {
  goal: string;
  rule: number | null; // the rule it was expanded by (null: a fact looked up)
  children: GoalNode[];
  shownAt: number; // the step it is drawn from (pending)
  checkedAt: number; // the step it is looked up or expanded (Infinity: never, it was skipped)
  settledAt: number; // the step its result is known
  status: GoalStatus;
}

export interface BackwardResult { tree: GoalNode; steps: number; used: number[] }

// Backward chaining from a goal: the rule that concludes it is expanded into its conditions, looked at left to right; a
// condition that is not concluded by any rule is looked up among the facts. The first condition that fails ends the rule
// (the rest are skipped). One goal looked up or expanded a step.
export function backward(goal: string, on: readonly string[], rules: readonly Rule[] = RULES): BackwardResult {
  let t = 0;
  const used: number[] = [];
  const prove = (g: string, shownAt: number): GoalNode => {
    t += 1;
    const r = rules.findIndex(rule => rule.then === g);
    const node: GoalNode = { goal: g, rule: r >= 0 ? r : null, children: [], shownAt, checkedAt: t, settledAt: t, status: 'fail' };
    if (r < 0) {
      node.status = on.includes(g) ? 'ok' : 'fail';
      return node;
    }
    used.push(r);
    const opened = t;
    let failed = false;
    for (const c of rules[r].if) {
      if (failed) {
        node.children.push({ goal: c, rule: null, children: [], shownAt: opened, checkedAt: Infinity, settledAt: node.settledAt, status: 'skip' });
        continue;
      }
      const child = prove(c, opened);
      node.children.push(child);
      node.settledAt = child.settledAt;
      if (child.status === 'fail') failed = true;
    }
    node.status = failed ? 'fail' : 'ok';
    return node;
  };
  const tree = prove(goal, 0);
  return { tree, steps: t, used };
}

// What is drawn of a goal at a step: nothing (not shown yet), 'pending', 'checking' (expanded, its conditions not all
// settled) or its result.
export function goalView(node: GoalNode, step: number): 'hidden' | 'pending' | 'checking' | GoalStatus {
  if (node.status === 'skip') return step >= node.settledAt ? 'skip' : step >= node.shownAt ? 'pending' : 'hidden';
  if (step < node.shownAt) return 'hidden';
  if (step < node.checkedAt) return 'pending';
  if (step < node.settledAt) return 'checking';
  return node.status;
}

const STEP_TEXT = {
  ja: {
    expanded: (step: number, goal: string, rule: string, n: number) => `${step} 手目：「${goal}」を ${rule} でさかのぼり、条件${n}つをサブゴールにしました。`,
    fact: (step: number, goal: string, ok: boolean) => `${step} 手目：「${goal}」は事実に${ok ? 'あります（成り立つ）' : 'ありません（不成立）'}。`,
    holds: (goal: string) => `これで「${goal}」も成り立ちます。`,
    cut: (goal: string) => `「${goal}」は成り立たないので、残りの条件は確かめません。`,
    fails: (goal: string) => `「${goal}」は成り立ちません。`,
  },
  en: {
    expanded: (step: number, goal: string, rule: string, n: number) => `Step ${step}: worked back from "${goal}" with ${rule} and made its ${n} conditions subgoals.`,
    fact: (step: number, goal: string, ok: boolean) => `Step ${step}: "${goal}" is ${ok ? 'among the facts (holds)' : 'not among the facts (fails)'}.`,
    holds: (goal: string) => ` So "${goal}" holds too.`,
    cut: (goal: string) => ` "${goal}" doesn't hold, so the remaining conditions aren't checked.`,
    fails: (goal: string) => ` "${goal}" doesn't hold.`,
  },
  zh: {
    expanded: (step: number, goal: string, rule: string, n: number) => `第 ${step} 步：用 ${rule} 从“${goal}”回溯，把 ${n} 个条件作为子目标。`,
    fact: (step: number, goal: string, ok: boolean) => `第 ${step} 步：“${goal}”${ok ? '在事实中（成立）' : '不在事实中（不成立）'}。`,
    holds: (goal: string) => `这样“${goal}”也成立了。`,
    cut: (goal: string) => `“${goal}”不成立，所以剩下的条件不再确认。`,
    fails: (goal: string) => `“${goal}”不成立。`,
  },
} satisfies Record<Lang, Record<'expanded' | 'fact' | 'holds' | 'cut' | 'fails', unknown>>;

// What backward chaining did at a step (1 … steps), in words: the goal handled at that step, expanded by its rule or looked
// up among the facts, then what that settled above it (a rule's conclusion now known, the rest of its conditions skipped).
export function backwardStepText(result: BackwardResult, step: number, rules: readonly Rule[] = RULES, lang: Lang = 'ja'): string {
  const path: GoalNode[] = [];
  const find = (n: GoalNode): boolean => {
    path.push(n);
    if (n.checkedAt === step || n.children.some(find)) return true;
    path.pop();
    return false;
  };
  if (!find(result.tree)) return '';
  const t = STEP_TEXT[lang], word = (g: string) => termText(g, lang);
  const node = path[path.length - 1];
  let text: string;
  if (node.rule !== null) {
    const r = rules[node.rule];
    text = t.expanded(step, word(node.goal), r.id, r.if.length);
  } else {
    text = t.fact(step, word(node.goal), node.status === 'ok');
  }
  // the conclusions above it that this step settled, nearest first
  for (const up of path.slice(0, -1).reverse()) {
    if (up.settledAt !== step) break;
    if (up.status === 'ok') text += t.holds(word(up.goal));
    else text += up.children.some(c => c.status === 'skip') ? t.cut(word(up.goal)) : t.fails(word(up.goal));
  }
  return text;
}

// --- semantic-net: is-a, inheritance with an exception, part-of ---------------------------------------------------------

export const ISA: Readonly<Record<string, string>> = {
  カナリア: '鳥', ペンギン: '鳥', 鳥: '動物', 柴犬: '犬', 犬: '哺乳類', 哺乳類: '動物',
};
export const NET_NODES = ['動物', '鳥', '哺乳類', 'カナリア', 'ペンギン', '犬', '柴犬'] as const;
export const OWN_PROPS: Readonly<Record<string, readonly string[]>> = {
  動物: ['呼吸する'], 鳥: ['翼を持つ', '飛べる'], 哺乳類: ['毛がある'], カナリア: ['黄色い'],
};
// The exception written on ペンギン, and the inherited property it overrides.
export const EXCEPTION = { node: 'ペンギン', prop: '飛べない', overrides: '飛べる' } as const;

// The node and its is-a ancestors, nearest first.
export function chain(node: string): string[] {
  const out = [node];
  for (let n = node, guard = 0; ISA[n] && guard < 20; guard++) { n = ISA[n]; out.push(n); }
  return out;
}

export interface Inherited { prop: string; from: string; own: boolean; overridden: boolean; wrong: boolean }

// The properties a node has, with where each came from: its own first, then each ancestor's. With the exception written,
// ペンギン's 飛べない overrides 鳥's 飛べる (still listed, struck out); without it ペンギン inherits 飛べる, which is wrong.
export function inherit(node: string, exception: boolean): Inherited[] {
  const out: Inherited[] = [];
  for (const n of chain(node)) {
    const props = [...(OWN_PROPS[n] ?? [])];
    if (exception && n === EXCEPTION.node) props.unshift(EXCEPTION.prop);
    for (const prop of props) {
      const overridden = exception && node === EXCEPTION.node && n !== node && prop === EXCEPTION.overrides;
      const wrong = !exception && node === EXCEPTION.node && prop === EXCEPTION.overrides;
      out.push({ prop, from: n, own: n === node, overridden, wrong });
    }
  }
  return out;
}

// The is-a links that follow by transitivity (two or more steps up): [lower, upper].
export function derivedIsa(): [string, string][] {
  const out: [string, string][] = [];
  for (const n of NET_NODES) for (const up of chain(n).slice(2)) out.push([n, up]);
  return out;
}
