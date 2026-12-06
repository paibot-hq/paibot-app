import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldFiles, releaseGate } from '../../scripts/lib/release-gate.mjs';

const head = 'b'.repeat(40);
const deployed = 'a'.repeat(40);

test('an ordinary change is released with no approval', () => {
  assert.deepEqual(releaseGate({ head, deployed, files: ['src/tools/json/route.tsx', 'messages/ja.json', 'docs/x.md'], held: [] }), { gate: 'auto', reasons: [] });
});

test('migrations, the Worker config, CI, the deploy and dependencies wait for approval', () => {
  for (const file of ['db/migrations/0042_x.sql', 'void.config.ts', '.github/workflows/app.yml', '.github/workflows/app-production.yml', '.github/actions/verify-setup/action.yml', 'scripts/deploy.mjs', 'package.json', 'package-lock.json', '.tool-versions']) {
    const { gate, reasons } = releaseGate({ head, deployed, files: ['src/root.tsx', file], held: [] });
    assert.equal(gate, 'approval', file);
    assert.match(reasons[0], new RegExp(file.replaceAll('.', '\\.')));
  }
});

test('only whole paths count, not names that start alike', () => {
  assert.deepEqual(heldFiles(['db/migrations-notes.txt', 'src/void.config.ts', 'tests/package.json', 'db/schema.ts']), []);
  assert.deepEqual(heldFiles(['.github/workflows/breaches-update.yml', '.github/prompts/breaches-update.md']), []);
});

test('a pull request labelled hold-release waits for approval', () => {
  assert.deepEqual(releaseGate({ head, deployed, files: ['src/root.tsx'], held: [12, 15] }), { gate: 'approval', reasons: ['#12, #15 labelled hold-release'] });
});

test('an unknown production commit waits for approval', () => {
  assert.equal(releaseGate({ head, deployed: null, files: [], held: [] }).gate, 'approval');
});

test('a commit production already serves is not released again', () => {
  assert.equal(releaseGate({ head, deployed: head, files: [], held: [] }).gate, 'none');
});
