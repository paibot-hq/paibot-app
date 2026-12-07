// Which way a commit that passed dev goes to production (scripts/release-check.mjs, docs/plans/production-deploy.md):
// `auto` releases it with no one asked, `approval` waits for a reviewer on the production-approval environment.
// The change is everything between what production serves now and this commit, not this commit alone: a change held for
// approval stays in every later release until production has it.

// Changes that cannot be taken back by releasing an older commit: the database schema (migrations are forward-only).
// The Worker config, the workflows, the deploy and the dependencies used to wait too (December 2026); they pass the
// same checks on dev and an older commit undoes them, so they are released like any change. A pull request that should
// still wait carries HOLD_LABEL.
export const HELD_PATHS = [
  'db/migrations/',
];
export const HOLD_LABEL = 'hold-release';

export function heldFiles(files) {
  return files.filter(file => HELD_PATHS.some(path => path.endsWith('/') ? file.startsWith(path) : file === path));
}

// head: this commit; deployed: the commit production serves (X-App-Version), or null when it could not be read or is
// not an ancestor of head; files: what changed since it; held: the pull requests in between that carry HOLD_LABEL
// (numbers). Anything unknown asks for approval; a commit production already serves is not released again.
export function releaseGate({ head, deployed, files, held }) {
  if (deployed && deployed === head) return { gate: 'none', reasons: ['production already serves this commit'] };
  const reasons = [];
  if (!deployed) reasons.push('the commit production serves is unknown or not in this branch');
  const risky = deployed ? heldFiles(files) : [];
  if (risky.length) reasons.push(`changes ${risky.join(', ')}`);
  if (held.length) reasons.push(`${held.map(number => `#${number}`).join(', ')} labelled ${HOLD_LABEL}`);
  return { gate: reasons.length ? 'approval' : 'auto', reasons };
}
