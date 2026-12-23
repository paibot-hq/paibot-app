// Needs: a running preview.
// The containers book (/infra/containers, not a registered tool yet): kubectl answers in a lesson's terminal and the tasks are marked, the exams
// it covers stand at the top, and every item that is written fits a phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { CONTAINERS_CATALOG } from '../../src/tools/infra/containers/catalog.ts';

const written = CONTAINERS_CATALOG.flatMap(unit => {
  const { problems } = JSON.parse(readFileSync(new URL(`../../src/tools/infra/containers/data/${unit.id}.json`, import.meta.url), 'utf8'));
  return unit.items.filter(item => problems.some(p => p.item === item.id)).map(item => `/ja/infra/containers/${unit.id}/${item.id}`);
});
try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  await load(phone, '/ja/infra/containers');
  for (const name of ['KCNA', 'CKA']) await phone.getByText(name, { exact: true }).first().waitFor();
  await load(phone, '/ja/infra/containers/basics/pods');
  const lab = phone.locator('[data-lab]').first();
  await lab.getByRole('button', { name: '端末を開く' }).click();
  const input = lab.locator('input');
  await input.waitFor();
  await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
  const type = async line => { await input.fill(line); await input.press('Enter'); };
  await type('kubectl run hello --image=nginx:1.29');
  await lab.getByText('1 / 3 できました').waitFor();
  // The practice clock goes with the real one here: the pod needs a few seconds until it runs.
  await phone.waitForTimeout(5000);
  await type('kubectl get pods');
  await lab.getByText('2 / 3 できました').waitFor();
  await type('kubectl get pods -o wide');
  await lab.getByText('全部できました').waitFor();
  assert.match(await lab.locator('[role=log]').textContent(), /hello\s+1\/1\s+Running/);
  await drawn(lab, 'after kubectl');
  for (const path of ['/ja/infra/containers', '/en/infra/containers', '/ja/infra/containers/test', ...written.flatMap(item => [item, `${item}/1`])]) { await load(phone, path); await fits(phone, path); }
  assert.deepEqual(errors, []);
  console.log('PASS: the containers book works and fits a phone');
} finally { await browser.close(); }
