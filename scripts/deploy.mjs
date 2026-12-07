import { execFileSync, spawnSync } from 'node:child_process';

// `npm run deploy -- <dev|production|preview>`: deploys the Worker of a target in void.config.ts with Void.
// - Migrations are not Void's here: run `npm run db:migrate:<dev|prod>` (Wrangler) before, so the new code never sees a
//   schema it does not know, and the preview, which shares dev's database, never changes it.
// - CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY stay on the Worker from one version to the next, so a deploy puts them only
//   when the Worker lacks one or PAIBOT_SYNC_SECRETS=1 asks for it (a key changed; App (production) by hand with
//   sync_secrets). Putting them on every deploy failed once Void had left an uploaded version undeployed: Cloudflare
//   refuses to change a secret then (code 10215), so every later deploy stopped there (2026-12-07,
//   docs/plans/production-deploy.md). Production only takes pk_live_/sk_live_ keys, every other target only test keys.
// - X-App-Version is the commit (PAIBOT_APP_VERSION), so CI can wait until it is served (scripts/wait-for-deploy.mjs).
// - Void checks the uploaded version before it gets traffic. A Worker behind Cloudflare Access (dev) needs
//   CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET and CF_ACCESS_READINESS_ORIGIN for that; a workers.dev one (preview)
//   needs CLOUDFLARE_WORKERS_SUBDOMAIN on a machine that has not deployed it before. The check can run before Cloudflare
//   has spread the new version's 0% deployment, and Void gives it about ten seconds: the old version answers, Void keeps
//   it and the deploy fails. That is retried once, after a pause.
const [target, ...rest] = process.argv.slice(2);
if (!['dev', 'production', 'preview'].includes(target) || rest.length) {
  console.error('Usage: npm run deploy -- <dev|production|preview>');
  process.exit(1);
}
const env = {
  ...process.env,
  PAIBOT_APP_TARGET: target,
  PAIBOT_APP_WORKERS_AI: '1',
  PAIBOT_APP_VERSION: process.env.PAIBOT_APP_VERSION || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
};
if (target === 'preview') env.CLOUDFLARE_WORKERS_SUBDOMAIN ||= 'proud-leaf-50e3';
const SECRETS = ['CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY'];
const READINESS_FAILED = /did not pass \/__void\/ready/;
const RETRY_AFTER_MS = 30_000;

function voidCli(args, input) {
  const result = spawnSync(process.execPath, ['node_modules/void/dist/cli/cli.mjs', ...args], { env, input, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'] });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// The deploy's output is read for the readiness failure, then printed as it was.
function voidDeploy() {
  const result = spawnSync(process.execPath, ['node_modules/void/dist/cli/cli.mjs', 'deploy', '--platform', 'cloudflare', '--skip-migrations'], { env, input: '', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  return { ok: result.status === 0, status: result.status ?? 1, readiness: READINESS_FAILED.test(`${result.stdout}${result.stderr}`) };
}

// Names only: Cloudflare never gives a secret's value back.
function secretNames() {
  const out = execFileSync(process.execPath, ['scripts/wrangler.mjs', target, 'secret', 'list', '--format', 'json'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(out.slice(out.indexOf('['))).map(secret => secret.name);
}

// Secret commands act on the platform saved in .void/project.json (never committed).
voidCli(['connect', '--platform', 'cloudflare'], '');

const missing = SECRETS.filter(name => !secretNames().includes(name));
const sync = process.env.PAIBOT_SYNC_SECRETS === '1';
if (sync || missing.length) {
  const { CLERK_PUBLISHABLE_KEY: publishable, CLERK_SECRET_KEY: secret } = process.env;
  const live = target === 'production';
  const ok = live
    ? publishable?.startsWith('pk_live_') && secret?.startsWith('sk_live_')
    : publishable?.startsWith('pk_test_') && secret?.startsWith('sk_test_');
  if (!ok) {
    console.error(`${target} ${sync ? 'was asked to sync its Clerk keys' : `lacks ${missing.join(', ')}`} and needs both, ${live ? 'pk_live_/sk_live_' : 'pk_test_/sk_test_'}`);
    process.exit(1);
  }
  console.error(sync ? 'Putting the Clerk keys on the Worker (PAIBOT_SYNC_SECRETS=1).' : `Putting the Clerk keys on the Worker, which lacks ${missing.join(', ')}.`);
  voidCli(['secret', 'put', 'CLERK_PUBLISHABLE_KEY'], publishable);
  voidCli(['secret', 'put', 'CLERK_SECRET_KEY'], secret);
}

let deploy = voidDeploy();
if (!deploy.ok && deploy.readiness) {
  console.error(`The readiness check failed; the previous version still serves. Retrying once in ${RETRY_AFTER_MS / 1000} seconds.`);
  await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS));
  deploy = voidDeploy();
}
process.exit(deploy.status);
