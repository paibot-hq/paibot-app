// The stages behind ethics/contracts's staged-dev (./contracts.tsx), apart so that the tests can check them
// (../../contracts-demo.test.mjs).

export interface Stage { name: string; purpose: string; contract: string; delegation: boolean }

export const STAGES: readonly Stage[] = [
  { name: 'アセスメント', purpose: '少量のデータで、作れそうかを確かめる', contract: '秘密保持契約', delegation: false },
  { name: 'PoC', purpose: '実データで試作して、導入の可否を検証する', contract: '導入検証契約', delegation: true },
  { name: '開発', purpose: '本番用のモデルを作る', contract: 'ソフトウェア開発契約', delegation: true },
  { name: '追加学習', purpose: '運用後に、新しいデータで性能を高める', contract: '内容に応じて定める', delegation: false },
];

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
