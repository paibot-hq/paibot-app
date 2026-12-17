// How a commit that passed dev goes to production (scripts/release-check.mjs, docs/plans/production-deploy.md): it waits
// for a reviewer on the production-approval environment, every time (December 2026: merging to main releases to dev
// only, production only once approved). `none` when production already serves it.
// The change is everything between what production serves now and this commit, not this commit alone, and the reasons
// name what in it needs the most care, for whoever approves.

// Changes that cannot be taken back by releasing an older commit: the database schema (migrations are forward-only).
export const HELD_PATHS = [
  'db/migrations/',
];
// A pull request the author wants looked at with care before it reaches production.
export const HOLD_LABEL = 'hold-release';

export function heldFiles(files) {
  return files.filter(file => HELD_PATHS.some(path => path.endsWith('/') ? file.startsWith(path) : file === path));
}

// head: this commit; deployed: the commit production serves (X-App-Version), or null when it could not be read or is
// not an ancestor of head; files: what changed since it; held: the pull requests in between that carry HOLD_LABEL
// (numbers). A commit production already serves is not released again; anything else waits for approval.
export function releaseGate({ head, deployed, files, held }) {
  if (deployed && deployed === head) return { gate: 'none', reasons: ['production already serves this commit'] };
  const reasons = ['every release to production waits for approval'];
  if (!deployed) reasons.push('the commit production serves is unknown or not in this branch');
  const risky = deployed ? heldFiles(files) : [];
  if (risky.length) reasons.push(`changes ${risky.join(', ')} (migrations cannot be taken back by releasing an older commit)`);
  if (held.length) reasons.push(`${held.map(number => `#${number}`).join(', ')} labelled ${HOLD_LABEL}`);
  return { gate: 'approval', reasons };
}
