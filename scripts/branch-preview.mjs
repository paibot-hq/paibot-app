import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PREVIEW_WORKER, branchPreviewConfig, previewName, previewUrl } from './lib/branch-preview.mjs';

// A branch's Preview under the dev Worker (Cloudflare Worker Previews; docs/plans/production-deploy.md), run by
// App (development) for a pull request and by App (preview cleanup) when it closes:
//   node scripts/branch-preview.mjs deploy <branch>   after a dev build with Workers AI
//                                                     (PAIBOT_APP_TARGET=dev PAIBOT_APP_WORKERS_AI=1 npm run build)
//   node scripts/branch-preview.mjs delete <branch>
// Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID; deploy also the Clerk test keys (CLERK_PUBLISHABLE_KEY,
// CLERK_SECRET_KEY), which go to the Preview as secrets (Previews inherit none of the Worker's), and PAIBOT_APP_VERSION.
// Every command names the dev Worker itself (--worker-name), so none can reach production's paibot-app.
// The Preview's URL is written as `url=` to $GITHUB_OUTPUT when there is one.
const [command, branch, ...rest] = process.argv.slice(2);
if (!['deploy', 'delete'].includes(command) || !branch || rest.length) {
  console.error('Usage: node scripts/branch-preview.mjs <deploy|delete> <branch>');
  process.exit(1);
}
const name = previewName(branch);
const root = resolve(import.meta.dirname, '..');

function wrangler(args) {
  const result = spawnSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args], { cwd: root, encoding: 'utf8', input: '', maxBuffer: 64 * 1024 * 1024 });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  return { status: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

if (command === 'delete') {
  const { status, output } = wrangler(['preview', 'delete', '--name', name, '--worker-name', PREVIEW_WORKER, '--skip-confirmation']);
  // A branch that never got a Preview (a draft, a fork, a failed build) has nothing to delete.
  if (status !== 0 && /not found|does not exist|no preview/i.test(output)) {
    console.log(`No Preview ${name} under ${PREVIEW_WORKER} to delete.`);
    process.exit(0);
  }
  process.exit(status);
}

const { CLERK_PUBLISHABLE_KEY: publishable, CLERK_SECRET_KEY: secret } = process.env;
if (!publishable?.startsWith('pk_test_') || !secret?.startsWith('sk_test_')) {
  console.error('A Preview takes the Clerk test keys only (pk_test_/sk_test_), in CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY.');
  process.exit(1);
}
const version = process.env.PAIBOT_APP_VERSION;
if (!/^[0-9a-f]{40}$/.test(version ?? '')) {
  console.error('PAIBOT_APP_VERSION must be the commit being previewed.');
  process.exit(1);
}

const built = JSON.parse(readFileSync(join(root, 'build/server/wrangler.json'), 'utf8'));
// Beside the build's own config, so `main` and `assets` resolve the same way.
const config = join(root, 'build/server/wrangler.preview.json');
writeFileSync(config, JSON.stringify(branchPreviewConfig(built, { name, version }), null, 2));

const dir = mkdtempSync(join(tmpdir(), 'paibot-preview-'));
const secrets = join(dir, 'secrets.json');
let result;
try {
  writeFileSync(secrets, JSON.stringify({ CLERK_PUBLISHABLE_KEY: publishable, CLERK_SECRET_KEY: secret }), { mode: 0o600 });
  // --ignore-base-config: the repository's config is the whole of the Preview's, never settings left in the dashboard.
  result = wrangler(['preview', '--config', config, '--name', name, '--worker-name', PREVIEW_WORKER, '--ignore-base-config',
    '--secrets-file', secrets, '--message', `${branch} ${version.slice(0, 7)}`]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (result.status !== 0) process.exit(result.status);

// The URL Wrangler printed for this Preview, or the one its name gives.
const host = `${name}-${PREVIEW_WORKER}.`;
const url = result.output.match(/https:\/\/[a-z0-9.-]+/g)?.find(found => found.startsWith(`https://${host}`)) ?? previewUrl(name);
console.log(`Preview ${name}: ${url}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `name=${name}\nurl=${url}\n`);
