import { createHash } from 'node:crypto';

// Branch previews (Cloudflare Worker Previews, `wrangler preview`): every pull request's branch gets a Preview under the
// dev Worker, never under production's (docs/plans/production-deploy.md). These are the pure parts, so they can be tested
// without a deploy: the Preview's name and URL, and the Wrangler config that `wrangler preview` reads.
// Previews inherit none of the Worker's settings: whatever the app reads from `env` has to be in the `previews` block.

export const PREVIEW_WORKER = 'paibot-app-dev';
// The PAIBOT account's workers.dev subdomain (also scripts/deploy.mjs).
export const WORKERS_SUBDOMAIN = 'proud-leaf-50e3';
// Previews share dev's database (never production's): they show a branch's pages, and what touches the schema is tried
// on dev after the merge, where the migrations run. A Preview never migrates anything.
export const DEV_DATABASE_ID = '11f4b088-e6f9-4c96-baa7-cfc1859ecae8';
export const PRODUCTION_DATABASE_ID = 'fdfaf455-d8c4-4652-a2a0-4ccda9ed1d61';
// Rate limits count in namespaces of their own (dev 1001.., production 1002.., the Void trial 1007..), shared by all
// the Previews.
const RATE_LIMIT_NAMESPACES = { TOOL_RATE_LIMIT: '1008', GOVFAQ_RATE_LIMIT: '1010', GOVFAQ_ANSWER_RATE_LIMIT: '1012' };
// A hostname label holds at most 63 characters, and the Preview's is `<name>-paibot-app-dev`.
const MAX_NAME = 63 - `-${PREVIEW_WORKER}`.length;

// The branch's Preview name: lower case letters, digits and hyphens. A long branch is cut, with a few characters of its
// hash so that two long branches that start alike still get Previews of their own.
export function previewName(branch) {
  if (!branch) throw new Error('A branch name is required');
  const slug = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'branch';
  if (slug.length <= MAX_NAME) return slug;
  const hash = createHash('sha1').update(branch).digest('hex').slice(0, 6);
  return `${slug.slice(0, MAX_NAME - 7).replace(/-+$/, '')}-${hash}`;
}

export function previewUrl(name) {
  return `https://${name}-${PREVIEW_WORKER}.${WORKERS_SUBDOMAIN}.workers.dev`;
}

// From the dev build's config (build/server/wrangler.json, PAIBOT_APP_TARGET=dev with Workers AI), the same config
// with a `previews` block: dev's database, Workers AI, the version metadata and rate limits of their own, and the vars
// of dev with the Preview's own URL. SITE_INDEXABLE stays "false", so every response carries X-Robots-Tag: noindex
// (src/lib/response-headers.server.ts) and robots.txt disallows everything.
export function branchPreviewConfig(built, { name, version }) {
  if (built.name !== PREVIEW_WORKER) throw new Error(`Previews go under ${PREVIEW_WORKER} only, not ${built.name}`);
  const databases = built.d1_databases ?? [];
  if (databases.some(db => db.database_id === PRODUCTION_DATABASE_ID) || !databases.every(db => db.database_id === DEV_DATABASE_ID)) {
    throw new Error('A Preview must bind dev\'s database only');
  }
  if (!built.ai) throw new Error('Build with PAIBOT_APP_WORKERS_AI=1: the Preview needs the Workers AI binding');
  const ratelimits = (built.ratelimits ?? []).map(limit => {
    const namespace_id = RATE_LIMIT_NAMESPACES[limit.name];
    if (!namespace_id) throw new Error(`No Preview namespace for the rate limit ${limit.name}`);
    return { ...limit, namespace_id };
  });
  return {
    ...built,
    previews: {
      vars: {
        ...built.vars,
        SITE_URL: previewUrl(name),
        SITE_INDEXABLE: 'false',
        SITE_CHECK_ALLOW_PRIVATE: 'false',
        APP_VERSION: version,
      },
      d1_databases: databases.map(({ binding, database_name, database_id }) => ({ binding, database_name, database_id })),
      ratelimits,
      ai: built.ai,
      version_metadata: built.version_metadata,
      observability: built.observability,
    },
  };
}
