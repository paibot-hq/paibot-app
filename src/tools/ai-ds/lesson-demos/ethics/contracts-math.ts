// The stages behind ethics/contracts's staged-dev (./contracts.tsx), apart so that the tests can check them
// (../../contracts-demo.test.mjs).

import type { Lang } from '../lang';

export interface Stage { name: string; purpose: string; contract: string; delegation: boolean }

const STAGE_TEXT: Record<Lang, readonly Stage[]> = {
  ja: [
    { name: 'アセスメント', purpose: '少量のデータで、作れそうかを確かめる', contract: '秘密保持契約', delegation: false },
    { name: 'PoC', purpose: '実データで試作して、導入の可否を検証する', contract: '導入検証契約', delegation: true },
    { name: '開発', purpose: '本番用のモデルを作る', contract: 'ソフトウェア開発契約', delegation: true },
    { name: '追加学習', purpose: '運用後に、新しいデータで性能を高める', contract: '内容に応じて定める', delegation: false },
  ],
  en: [
    { name: 'Assessment', purpose: 'Check with a small amount of data whether a model seems feasible', contract: 'Non-disclosure agreement', delegation: false },
    { name: 'PoC', purpose: 'Build a prototype with real data and verify whether to adopt it', contract: 'PoC agreement', delegation: true },
    { name: 'Development', purpose: 'Build the production model', contract: 'Software development agreement', delegation: true },
    { name: 'Additional training', purpose: 'After it goes into operation, improve performance with new data', contract: 'Set according to its content', delegation: false },
  ],
  zh: [
    { name: '评估', purpose: '用少量数据确认能否做出来', contract: '保密协议', delegation: false },
    { name: 'PoC', purpose: '用真实数据试做，验证能否导入', contract: '导入验证合同', delegation: true },
    { name: '开发', purpose: '开发正式使用的模型', contract: '软件开发合同', delegation: true },
    { name: '追加学习', purpose: '投入运营后，用新数据提升性能', contract: '根据内容来约定', delegation: false },
  ],
};

// The four stages in a language (the same stages, in the same order, in every language).
export const stages = (lang: Lang = 'ja'): readonly Stage[] => STAGE_TEXT[lang];
export const STAGES: readonly Stage[] = STAGE_TEXT.ja;

export type Decision = 'go' | 'stop' | null;
export type StageState = 'done' | 'active' | 'stopped' | 'skipped' | 'waiting';

// What each stage looks like after the decisions so far: the stages passed are done, the first undecided one is under
// way, a stop greys out every stage after it. Going on after the last stage completes them all.
export function stageStates(decisions: readonly Decision[]): StageState[] {
  const stop = decisions.indexOf('stop');
  return STAGES.map((_, i) => {
    if (stop >= 0 && i > stop) return 'skipped';
    if (decisions[i] === 'stop') return 'stopped';
    if (decisions[i] === 'go') return 'done';
    const before = decisions.slice(0, i);
    return before.every(d => d === 'go') ? 'active' : 'waiting';
  });
}

// The decisions after deciding stage i (only the stage under way can be decided).
export function decide(decisions: readonly Decision[], i: number, d: Exclude<Decision, null>): Decision[] {
  if (stageStates(decisions)[i] !== 'active') return [...decisions];
  const next = [...decisions];
  next[i] = d;
  return next;
}

export const START: readonly Decision[] = STAGES.map(() => null);
export const allDone = (decisions: readonly Decision[]) => decisions.every(d => d === 'go');
export const stoppedAt = (decisions: readonly Decision[]) => decisions.indexOf('stop');
