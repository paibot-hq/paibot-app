import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEV_DATABASE_ID, PRODUCTION_DATABASE_ID, branchPreviewConfig, previewName, previewUrl } from '../../scripts/lib/branch-preview.mjs';

// What a dev build with Workers AI writes to build/server/wrangler.json (the parts the Preview reads).
const built = {
  name: 'paibot-app-dev',
  routes: [{ pattern: 'dev.paibot.app', custom_domain: true }],
  ratelimits: [
    { name: 'TOOL_RATE_LIMIT', namespace_id: '1001', simple: { limit: 10, period: 60 } },
    { name: 'GOVFAQ_RATE_LIMIT', namespace_id: '1003', simple: { limit: 30, period: 60 } },
    { name: 'GOVFAQ_ANSWER_RATE_LIMIT', namespace_id: '1005', simple: { limit: 6, period: 60 } },
  ],
  d1_databases: [{ binding: 'DB', database_name: 'paibot-app-dev-apac', database_id: DEV_DATABASE_ID, migrations_dir: './db/migrations', migrations_table: 'd1_migrations' }],
  preview_urls: true,
  observability: { enabled: true },
  version_metadata: { binding: 'CF_VERSION_METADATA' },
  ai: { binding: 'AI' },
  vars: { SITE_URL: 'https://dev.paibot.app', SITE_INDEXABLE: 'false', SITE_CHECK_ALLOW_PRIVATE: 'false', APP_VERSION: 'local', WHOIS_ROOT_SERVER: 'whois.iana.org:43' },
  main: 'index.js',
};
const version = 'c'.repeat(40);

test('a branch name becomes a hostname-safe Preview name', () => {
  assert.equal(previewName('claude/branch-previews'), 'claude-branch-previews');
  assert.equal(previewName('Fix_Math--Lessons'), 'fix-math-lessons');
  assert.equal(previewUrl('fix-math-lessons'), 'https://fix-math-lessons-paibot-app-dev.proud-leaf-50e3.workers.dev');
});

test('a long branch name is cut to fit a hostname label, and two that start alike stay apart', () => {
  const a = previewName(`feature/${'x'.repeat(80)}-a`);
  const b = previewName(`feature/${'x'.repeat(80)}-b`);
  assert.notEqual(a, b);
  for (const name of [a, b]) {
    assert.ok(`${name}-paibot-app-dev`.length <= 63, name);
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  }
});

test('the Preview binds dev\'s database, Workers AI and rate limits of its own, and stays out of search', () => {
  const { previews } = branchPreviewConfig(built, { name: 'claude-branch-previews', version });
  assert.deepEqual(previews.d1_databases, [{ binding: 'DB', database_name: 'paibot-app-dev-apac', database_id: DEV_DATABASE_ID }]);
  assert.deepEqual(previews.ai, { binding: 'AI' });
  assert.deepEqual(previews.version_metadata, { binding: 'CF_VERSION_METADATA' });
  assert.deepEqual(previews.ratelimits.map(limit => [limit.name, limit.namespace_id]), [['TOOL_RATE_LIMIT', '1008'], ['GOVFAQ_RATE_LIMIT', '1010'], ['GOVFAQ_ANSWER_RATE_LIMIT', '1012']]);
  assert.equal(previews.vars.SITE_URL, 'https://claude-branch-previews-paibot-app-dev.proud-leaf-50e3.workers.dev');
  assert.equal(previews.vars.SITE_INDEXABLE, 'false');
  assert.equal(previews.vars.SITE_CHECK_ALLOW_PRIVATE, 'false');
  assert.equal(previews.vars.APP_VERSION, version);
  assert.equal(previews.vars.WHOIS_ROOT_SERVER, 'whois.iana.org:43');
  assert.equal(previews.routes, undefined);
});

test('a Preview is never made from production\'s build or with production\'s database', () => {
  assert.throws(() => branchPreviewConfig({ ...built, name: 'paibot-app' }, { name: 'x', version }), /paibot-app-dev only/);
  const production = [{ binding: 'DB', database_name: 'paibot-app-apac', database_id: PRODUCTION_DATABASE_ID }];
  assert.throws(() => branchPreviewConfig({ ...built, d1_databases: production }, { name: 'x', version }), /dev's database/);
});

test('a build without Workers AI is refused', () => {
  const { ai, ...withoutAi } = built;
  assert.throws(() => branchPreviewConfig(withoutAi, { name: 'x', version }), /PAIBOT_APP_WORKERS_AI/);
});
