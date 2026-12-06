// Which way a commit that passed dev goes to production (scripts/release-check.mjs, docs/plans/production-deploy.md):
// `auto` releases it with no one asked, `approval` waits for a reviewer on the production-approval environment.
// The change is everything between what production serves now and this commit, not this commit alone: a change held for
// approval stays in every later release until production has it.

// Changes that can break production in ways the checks on dev do not prove safe, or that cannot be taken back by
// releasing an older commit: the database schema (migrations are forward-only), the Worker's bindings and routes, the
// workflows that check and deploy the app (not the others, such as the incident list update) and the dependencies.
export const HELD_PATHS = [
  'db/migrations/',
  'void.config.ts',
  '.github/workflows/app.yml',
  '.github/workflows/app-production.yml',
  '.github/actions/',
  'scripts/deploy.mjs',
  'package.json',
  'package-lock.json',
  '.tool-versions',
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
