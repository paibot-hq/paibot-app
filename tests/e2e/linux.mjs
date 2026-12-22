// Needs: a running preview.
// The Linux book (/infra/linux, not a registered tool yet): the terminal takes what is typed, marks the tasks, runs full-screen
// programs, and every item's page fits a phone.
import assert from 'node:assert/strict';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { LINUX_CATALOG } from '../../src/tools/infra/linux/catalog.ts';

try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  // The lesson's terminal: type, see the output, get on to the next task.
  await load(phone, '/ja/infra/linux/shell/redirects');
  const lab = phone.locator('[data-lab]').first();
  await drawn(lab, 'closed');
  await lab.getByRole('button', { name: '端末を開く' }).click();
  const input = lab.locator('input');
  await input.waitFor();
  await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
  const type = async line => { await input.fill(line); await input.press('Enter'); };
  await type('date > time.txt');
  await lab.getByText('1 / 3 できました').waitFor();
  await lab.getByRole('button', { name: 'ヒントを見る' }).click();
  await lab.getByRole('button', { name: '答えの例を見る' }).click();
  await type('whoami > time.txt');
  await input.fill('cat ti');
  await input.press('Tab');
  assert.equal(await input.inputValue(), 'cat time.txt ');
  await drawn(lab, 'open');
  await input.press('Enter');
  await lab.getByText('2 / 3 できました').waitFor();
  await type('ls /etc/hostname /nothing');
  await phone.waitForFunction(() => /cannot access '\/nothing'/.test(document.querySelector('[data-lab] [role=log]')?.textContent));
  await input.press('ArrowUp'); await input.press('ArrowUp'); await input.press('ArrowUp');
  assert.equal(await input.inputValue(), 'whoami > time.txt');
  await type('date >> time.txt');
  await lab.getByText('全部できました').waitFor();
  // Keys a phone lacks, Ctrl+C on a running command, a program on the whole screen.
  await input.fill('sleep 1000'); await input.press('Enter');
  await phone.waitForTimeout(300);
  await lab.getByRole('button', { name: 'Ctrl+C' }).click();
  await phone.waitForFunction(() => /\^C/.test(document.querySelector('[data-lab] [role=log]')?.textContent) && document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
  await type('vi memo');
  await lab.getByRole('button', { name: 'Esc' }).waitFor();
  await input.pressSequentially('ihello');
  await drawn(lab, 'vi');
  await lab.getByRole('button', { name: 'Esc' }).click();
  await input.pressSequentially(':wq');
  await lab.getByRole('button', { name: 'Enter' }).click();
  await type('cat memo');
  await phone.waitForFunction(() => /hello/.test(document.querySelector('[data-lab] [role=log]')?.textContent));
  await type('tmux');
  await lab.getByRole('button', { name: 'Ctrl+B D' }).click();
  await phone.waitForFunction(() => /\[detached/.test(document.querySelector('[data-lab] [role=log]')?.textContent));
  await type('exit');
  await lab.getByText('端末を閉じました').waitFor();
  await lab.getByRole('button', { name: '最初からやり直す' }).click();
  await lab.getByText('0 / 3 できました').waitFor();
  await fits(phone, 'redirects');
  // Every item's page on a phone.
  const pages = await Promise.all([1, 2, 3].map(() => open({ width: 360, height: 780 })));
  const paths = ['/ja/infra/linux', '/ja/infra/linux/test', ...LINUX_CATALOG.flatMap(unit => unit.items.flatMap(item => [`/ja/infra/linux/${unit.id}/${item.id}`, `/ja/infra/linux/${unit.id}/${item.id}/1`]))];
  await Promise.all(pages.map(async page => {
    for (let path = paths.shift(); path; path = paths.shift()) {
      await load(page, path);
      await fits(page, path);
    }
  }));
  const wide = await open({ width: 1280, height: 900 }, 'dark');
  await load(wide, '/ja/infra/linux/shell/redirects');
  const drill = wide.locator('[data-lab]').last();
  await drill.getByRole('button', { name: '端末を開く' }).click();
  await drill.locator('label').filter({ hasText: 'student@pc01' }).waitFor();
  await drawn(drill, 'dark, on a wide screen');
  assert.deepEqual(errors, []);
  console.log('PASS: the Linux book works and fits a phone');
} finally { await browser.close(); }
