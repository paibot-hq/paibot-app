import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldFiles, releaseGate } from '../../scripts/lib/release-gate.mjs';

const head = 'b'.repeat(40);
const deployed = 'a'.repeat(40);

test('an ordinary change waits for approval too: merging releases to dev only', () => {
  assert.deepEqual(releaseGate({ head, deployed, files: ['src/tools/json/route.tsx', 'messages/ja.json', 'docs/x.md'], held: [] }), { gate: 'approval', reasons: ['every release to production waits for approval'] });
});

test('a migration is named for whoever approves', () => {
  const { gate, reasons } = releaseGate({ head, deployed, files: ['src/root.tsx', 'db/migrations/0042_x.sql'], held: [] });
  assert.equal(gate, 'approval');
  assert.match(reasons[1], /db\/migrations\/0042_x\.sql/);
});

test('the Worker config, CI, the deploy and dependencies are not named as held', () => {
  for (const file of ['void.config.ts', '.github/workflows/app.yml', '.github/workflows/app-production.yml', '.github/actions/verify-setup/action.yml', 'scripts/deploy.mjs', 'package.json', 'package-lock.json', '.tool-versions'])
    assert.deepEqual(heldFiles(['src/root.tsx', file]), [], file);
});

test('only whole paths count, not names that start alike', () => {
  assert.deepEqual(heldFiles(['db/migrations-notes.txt', 'src/db/migrations/x.sql', 'db/schema.ts']), []);
});

test('a pull request labelled hold-release is named for whoever approves', () => {
  assert.deepEqual(releaseGate({ head, deployed, files: ['src/root.tsx'], held: [12, 15] }), { gate: 'approval', reasons: ['every release to production waits for approval', '#12, #15 labelled hold-release'] });
});

test('an unknown production commit waits for approval', () => {
  const { gate, reasons } = releaseGate({ head, deployed: null, files: [], held: [] });
  assert.equal(gate, 'approval');
  assert.match(reasons[1], /unknown/);
});

test('a commit production already serves is not released again', () => {
  assert.equal(releaseGate({ head, deployed: head, files: [], held: [] }).gate, 'none');
});
