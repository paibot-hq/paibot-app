// Needs: a running preview.
// The cloud book (/infra/cloud, not a registered tool yet): the models answer at once and mark the tasks, the sorting game brings back
// what was put in a wrong bin, a full-length test can be left, gone on with and marked, and every item's page fits a phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { CLOUD_CATALOG } from '../../src/tools/infra/cloud/catalog.ts';

const labsOf = key => JSON.parse(readFileSync(new URL(`../../src/tools/infra/cloud/labs/${key}.json`, import.meta.url), 'utf8'));
const plain = text => text.replace(/`/g, '');
// Puts the model answers in, task by task, looking at the lab as drawn after each.
async function solve(page, card, lab, where) {
  for (const [n, task] of lab.tasks.entries()) {
    for (const [id, option] of Object.entries(task.answer)) {
      const control = lab.controls.findIndex(c => c.id === id);
      await card.locator('fieldset').nth(control).getByRole('button').nth(option).click();
    }
    await card.locator('ol > li[data-state=done]').nth(n).waitFor();
    await drawn(card, `${where}, task ${n + 1}`);
  }
  await card.getByText('全部できました').waitFor();
}

try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  await load(phone, '/ja/infra/cloud/security/iam');
  const iam = labsOf('security/iam'), demo = phone.locator('[data-cloud=policy]').first(), drill = phone.locator('#drill [data-cloud]');
  await drawn(demo, 'iam, the demo');
  await demo.getByRole('button', { name: 'ヒントを見る' }).click();
  await demo.getByRole('button', { name: '答えの例を見る' }).click();
  await solve(phone, demo, iam.demos['deny-wins'], 'iam, the demo');
  await solve(phone, drill, iam.drill, 'iam, the drill');
  await drill.locator('details').first().locator('summary').click();
  await fits(phone, 'iam, a policy open');
  await drill.getByRole('button', { name: '最初からやり直す' }).click();
  await drill.getByText(`0 / ${iam.drill.tasks.length} できました`).waitFor();
  // A sorting game: the first card goes in a wrong bin and comes back last.
  const key = CLOUD_CATALOG.flatMap(unit => unit.items.map(item => `${unit.id}/${item.id}`)).find(key => labsOf(key).drill.kind === 'sort'), sort = labsOf(key).drill;
  await load(phone, `/ja/infra/cloud/${key}`);
  const game = phone.locator('#drill [data-cloud=sort]'), bins = game.locator('[role=group] button');
  const put = async (card, bin) => { await game.getByText(plain(card.text), { exact: true }).waitFor(); await bins.nth(bin).click(); await drawn(game, `${key}, a card`); await game.getByRole('button', { name: /次のカード|まとめを見る/ }).click(); };
  await put(sort.cards[0], (sort.cards[0].bin + 1) % sort.bins.length);
  for (const card of [...sort.cards.slice(1), sort.cards[0]]) await put(card, card.bin);
  await game.getByText('全部仕分けられました').waitFor();
  await drawn(game, `${key}, sorted`);
  await fits(phone, `${key}, sorted`);
  // A full-length test against the clock: no answer is given away, and ending early asks first. Then one with the answers at once, left and gone on with.
  await load(phone, '/ja/infra/cloud/test');
  await fits(phone, 'the tests');
  await phone.locator('[data-cloud-exam=clf]').click();
  const view = phone.locator('[data-exam-view]'), at = n => phone.locator(`[data-exam-number="${n}"]`).waitFor();
  await phone.locator('[data-exam-start=exam]:enabled').waitFor();
  await drawn(view, 'a test, its start');
  await fits(phone, 'a test, its start');
  await phone.locator('[data-exam-start=exam]').click();
  await at(1);
  await phone.locator('[data-choice="2"]').click();
  await phone.locator('[data-choice="2"][aria-pressed=true]').waitFor();
  assert.equal(await phone.locator('[data-choice][data-state]').count(), 0, 'the answer waits for the end');
  await drawn(view, 'a test, a problem');
  await fits(phone, 'a test, a problem');
  await phone.locator('[data-exam-next]').click();
  await at(2);
  await phone.getByText('問題の一覧').click();
  await drawn(view, 'a test, the list of problems');
  await phone.locator('[data-exam-end]').click();
  await phone.getByText('まだ答えていない問題が64問あります').waitFor();
  await phone.locator('[data-exam-finish-anyway]').click();
  assert.match(await phone.locator('[data-exam-score]').textContent(), /^[01] \/ 65問 正解/);
  await phone.locator('[data-exam-view=result] ol details summary').first().click();
  await drawn(view, 'a test, its result');
  await fits(phone, 'a test, its result');
  await load(phone, '/ja/infra/cloud/exam/saa');
  await phone.locator('[data-exam-start=study]:enabled').click();
  await at(1);
  const asked = await phone.locator('[data-exam-problem]').getAttribute('data-exam-problem');
  await phone.locator('[data-choice="1"]').click();
  await phone.locator('[data-choice][data-state=right]').waitFor();
  await drawn(view, 'a test with the answers at once');
  await phone.locator('[data-exam-next]').click();
  await at(2);
  await load(phone, '/ja/infra/cloud/exam/saa');
  await phone.locator('[data-exam-resume]:enabled').click();
  await at(2);
  await phone.getByRole('button', { name: '← 前へ' }).click();
  await at(1);
  assert.equal(await phone.locator('[data-exam-problem]').getAttribute('data-exam-problem'), asked, 'the same paper');
  // Every item's page on a phone, its labs as they stand, and every model solved.
  const pages = await Promise.all([1, 2, 3].map(() => open({ width: 360, height: 780 })));
  const paths = ['/ja/infra/cloud', '/en/infra/cloud', '/ja/infra/cloud/test', '/en/infra/cloud/test', '/en/infra/cloud/exam/saa', ...CLOUD_CATALOG.flatMap(unit => unit.items.flatMap(item => [`/ja/infra/cloud/${unit.id}/${item.id}`, `/ja/infra/cloud/${unit.id}/${item.id}/1`]))];
  await Promise.all(pages.map(async page => {
    for (let path = paths.shift(); path; path = paths.shift()) {
      await load(page, path);
      await fits(page, path);
      for (const part of await page.locator('[data-cloud]').all()) await drawn(part, path);
      const item = /cloud\/([a-z0-9-]+\/[a-z0-9-]+)$/.exec(path)?.[1];
      if (!item || item.startsWith('test') || item.startsWith('exam/')) continue;
      const labs = labsOf(item);
      if (labs.drill.kind !== 'sort') { await solve(page, page.locator('#drill [data-cloud]'), labs.drill, path); await fits(page, `${path}, solved`); }
    }
  }));
  const wide = await open({ width: 1280, height: 900 }, 'dark');
  for (const path of ['security/iam', 'network/vpc', 'compute/scaling', 'billing/purchasing']) {
    await load(wide, `/ja/infra/cloud/${path}`);
    for (const part of await wide.locator('[data-cloud]').all()) await drawn(part, `${path}, dark, on a wide screen`);
  }
  assert.deepEqual(errors, []);
  console.log('PASS: the cloud book works and fits a phone');
} finally { await browser.close(); }
