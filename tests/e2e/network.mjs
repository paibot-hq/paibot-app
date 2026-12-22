// Needs: a running preview.
// The network book (/infra/network, not a registered tool yet): the consoles take what is typed and mark the tasks, the subnet drill
// asks and judges, and every item's page fits a phone.
import assert from 'node:assert/strict';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { NETWORK_CATALOG } from '../../src/tools/infra/network/catalog.ts';

try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  await load(phone, '/ja/infra/network/routing/static');
  const lab = phone.locator('[data-net]').first();
  await drawn(lab, 'closed');
  await lab.getByRole('button', { name: '機器の画面を開く' }).click();
  await lab.getByRole('tab', { name: 'R1' }).waitFor();
  const input = lab.locator('input:visible'), log = lab.locator('[role=log]:visible');
  const type = async line => { await input.fill(line); await input.press('Enter'); };
  const device = async name => { await lab.getByRole('tab', { name }).click(); await phone.waitForFunction(name => [...document.querySelectorAll('[data-net] label')].some(el => el.checkVisibility() && el.textContent.startsWith(name)), name === 'PC1' ? 'C:' : name); };
  await type('en');
  // Tab completes, "?" lists what may follow.
  await input.fill('conf'); await input.press('Tab');
  assert.equal(await input.inputValue(), 'configure ');
  await input.pressSequentially('?');
  await phone.waitForFunction(() => /terminal/.test([...document.querySelectorAll('[data-net] [role=log]')].map(el => el.textContent).join('')));
  await type('configure terminal');
  await lab.getByRole('button', { name: 'ヒントを見る' }).click();
  await lab.getByRole('button', { name: '答えの例を見る' }).click();
  await type('ip route 192.168.2.0 255.255.255.0 10.0.12.2');
  await lab.getByText('1 / 3 できました').waitFor();
  await drawn(lab, 'open');
  await device('PC1');
  await type('ping 192.168.2.10');
  assert.match(await log.textContent(), /要求がタイムアウトしました/);
  await lab.getByText('2 / 3 できました').waitFor();
  await device('R2');
  await type('enable'); await type('configure terminal'); await type('ip route 192.168.1.0 255.255.255.0 10.0.12.1');
  await lab.getByText('全部できました').waitFor();
  await device('PC1');
  await input.press('ArrowUp');
  assert.equal(await input.inputValue(), 'ping 192.168.2.10');
  await input.press('Enter');
  assert.match(await log.textContent(), /192\.168\.2\.10 からの応答/);
  await drawn(lab, 'done');
  await fits(phone, 'static, a lab open');
  await lab.getByRole('button', { name: '最初からやり直す' }).click();
  await lab.getByText('0 / 3 できました').waitFor();
  // The subnet drill.
  await load(phone, '/ja/infra/network/drill');
  const drill = phone.locator('[data-drill]');
  await drawn(drill, 'drill');
  for (let n = 0; n < 8; n++) {
    await drill.getByRole('button', { name: '答えを見る' }).click();
    await drill.getByText('です。', { exact: false }).first().waitFor();
    await fits(phone, 'drill');
    await drill.getByRole('button', { name: '次の問題' }).click();
  }
  assert.match(await drill.textContent(), /8問中 0問正解/);
  // Every item's page on a phone, with its first lab open.
  const pages = await Promise.all([1, 2, 3].map(() => open({ width: 360, height: 780 })));
  const paths = ['/ja/infra/network', '/ja/infra/network/test', ...NETWORK_CATALOG.flatMap(unit => unit.items.flatMap(item => [`/ja/infra/network/${unit.id}/${item.id}`, `/ja/infra/network/${unit.id}/${item.id}/1`]))];
  await Promise.all(pages.map(async page => {
    for (let path = paths.shift(); path; path = paths.shift()) {
      await load(page, path);
      await fits(page, path);
      for (const part of await page.locator('[data-net]').all()) await drawn(part, path);
    }
  }));
  const wide = await open({ width: 1280, height: 900 }, 'dark');
  await load(wide, '/ja/infra/network/routing/static');
  const last = wide.locator('[data-net]').last();
  await last.getByRole('button', { name: '機器の画面を開く' }).click();
  await last.getByRole('tab', { name: 'R1' }).waitFor();
  await drawn(last, 'dark, on a wide screen');
  assert.deepEqual(errors, []);
  console.log('PASS: the network book works and fits a phone');
} finally { await browser.close(); }
