// Needs: a running preview.
// The containers book (/infra/containers, not a registered tool yet): kubectl answers in a lesson's terminal and the tasks are marked, the exams
// it covers stand at the top, the full-length test runs once the book has problems enough for it, and every item that is written fits a phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { CONTAINERS_CATALOG } from '../../src/tools/infra/containers/catalog.ts';
import { CONTAINERS_EXAMS } from '../../src/tools/infra/containers/exam/exams.ts';
import { canDraw } from '../../src/tools/infra/exam/exams.ts';

const problemsOf = unit => JSON.parse(readFileSync(new URL(`../../src/tools/infra/containers/data/${unit.id}.json`, import.meta.url), 'utf8')).problems;
const published = CONTAINERS_CATALOG.flatMap(unit => problemsOf(unit).filter(p => p.published).map(p => ({ unit: unit.id, item: p.item, question: p })));
const written = CONTAINERS_CATALOG.flatMap(unit => {
  const problems = problemsOf(unit);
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
  // The full-length test: answered, ended early and marked in per cent; or, with too few problems, no way in and a page that says so.
  const exam = '/ja/infra/containers/exam/kcna', link = phone.locator('[data-containers-exam=kcna]');
  if (canDraw(CONTAINERS_EXAMS[0], CONTAINERS_CATALOG, published)) {
    for (const path of ['/ja/infra/containers', '/ja/infra/containers/test']) { await load(phone, path); await link.waitFor(); }
    await link.click();
    const view = phone.locator('[data-exam-view]');
    await phone.locator('[data-exam-start=exam]:enabled').waitFor();
    await drawn(view, 'the test, its start');
    await phone.locator('[data-exam-start=exam]').click();
    await phone.locator('[data-exam-number="1"]').waitFor();
    await phone.locator('[data-choice="1"]').click();
    await drawn(view, 'the test, a problem');
    await fits(phone, 'the test, a problem');
    await phone.getByText('問題の一覧').click();
    await phone.locator('[data-exam-end]').click();
    await phone.getByText('まだ答えていない問題が59問あります').waitFor();
    await phone.locator('[data-exam-finish-anyway]').click();
    assert.match(await phone.locator('[data-exam-score]').textContent(), /^(0%（60問中0|2%（60問中1)問 正解）$/);
    await drawn(view, 'the test, its result');
    await fits(phone, 'the test, its result');
  } else {
    for (const path of ['/ja/infra/containers', '/ja/infra/containers/test']) { await load(phone, path); await phone.getByText('通しのテストは準備中です').waitFor(); assert.equal(await link.count(), 0, path); }
    for (const path of [exam, `${exam}?paper=abc123`]) { await load(phone, path); await phone.locator('[data-exam-preparing]').waitFor(); assert.equal(await phone.locator('[data-exam-start]').count(), 0, path); }
  }
  for (const path of ['/ja/infra/containers', '/en/infra/containers', '/ja/infra/containers/test', exam, '/en/infra/containers/exam/kcna', ...written.flatMap(item => [item, `${item}/1`])]) { await load(phone, path); await fits(phone, path); }
  assert.deepEqual(errors, []);
  console.log('PASS: the containers book works and fits a phone');
} finally { await browser.close(); }
