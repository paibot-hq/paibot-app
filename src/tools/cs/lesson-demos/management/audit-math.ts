// What the auditor finds in the audit demos (./audit.tsx): the accounts of people who left, against the company's own rule, and what
// one person could do alone when two jobs are theirs.

// The rule: an account is stopped by the day after its owner's last day. [month, day]; stopped is null while it still works.
export interface Leaver { name: string; left: readonly [number, number]; stopped: readonly [number, number] | null }
export const LEAVERS: readonly Leaver[] = [
  { name: 'Aさん', left: [3, 31], stopped: [3, 31] },
  { name: 'Bさん', left: [4, 15], stopped: [4, 16] },
  { name: 'Cさん', left: [4, 30], stopped: [5, 12] },
  { name: 'Dさん', left: [5, 31], stopped: [6, 1] },
  { name: 'Eさん', left: [6, 10], stopped: null },
  { name: 'Fさん', left: [6, 30], stopped: [6, 30] },
];
export const TODAY = [7, 15] as const;
const dayOf = ([month, day]: readonly [number, number]) => Date.UTC(2026, month - 1, day) / 86_400_000;
// The days from the last day until the account stopped (until today, if it has not).
export const daysOpen = (person: Leaver) => dayOf(person.stopped ?? TODAY) - dayOf(person.left);
export const breaks = (person: Leaver) => daysOpen(person) > 1;

// Four jobs of paying an expense, and what a person holding two of them can do alone.
export const JOBS = ['申請', '承認', '振込', '照合'] as const;
export const STAFF = ['青木', '石川', '上田', '江口'] as const;
export const RISKS: readonly { jobs: readonly [number, number]; what: string }[] = [
  { jobs: [0, 1], what: '私物を買った代金を申請し、自分で承認できる' },
  { jobs: [1, 2], what: '実際には無い支払いを承認し、そのまま振り込める' },
  { jobs: [2, 3], what: '多く振り込んでも、帳簿と照合するときに隠せる' },
  { jobs: [0, 2], what: '承認された額より多く、自分あてに振り込める' },
  { jobs: [0, 3], what: '自分の申請のおかしな点を、照合で見逃せる' },
  { jobs: [1, 3], what: '甘く通した承認を、照合で見逃せる' },
];
// who[job] is the person who does it.
export const alone = (who: readonly number[]) => RISKS.filter(({ jobs: [a, b] }) => who[a] === who[b]);
