// Needs: a running preview.
// The Linux book (/infra/linux, not a registered tool yet): the terminal takes what is typed, marks the tasks, runs full-screen
// programs, and every item's page fits a phone. CHECK_SHOTS=<directory> keeps pictures of the screens.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
import { configureAccess } from '../../scripts/lib/access.mjs';
import { LINUX_CATALOG } from '../../src/tools/infra/linux/catalog.ts';

const base = new URL(process.env.CHECK_BROWSER_BASE_URL ?? 'http://localhost:3002').origin;
const shots = process.env.CHECK_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await launchBrowser();
const errors = [];
async function open(viewport, theme = 'light', touch = false) {
  const context = await browser.newContext({ viewport, colorScheme: theme, hasTouch: touch, serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' });
  const page = await context.newPage();
  await configureAccess(page, base);
  page.on('pageerror', error => errors.push(`${page.url()}: ${error.message}`));
  return page;
}
async function load(page, path) {
  const response = await page.goto(`${base}${path}`);
  assert.equal(response.status(), 200, path);
  await page.waitForFunction(() => document.documentElement.dataset.theme);
}
const fits = async (page, where) => {
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return null;
    return [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > width + 1 && !el.closest('pre,[role=group],[data-scroll]')).slice(0, 4).map(el => `${el.tagName}.${el.className} "${el.textContent.slice(0, 40)}"`);
  });
  if (wide) errors.push(`${where}: wider than the screen: ${wide.join(' | ')}`);
};
const shot = async (target, name) => { if (shots) await target.screenshot({ path: `${shots}/${name}.png` }); };
try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  // The lesson's terminal: type, see the output, get on to the next task.
  await load(phone, '/ja/infra/linux/shell/redirects');
  const lab = phone.locator('[data-lab]').first();
  await shot(lab, 'lab-closed');
  await lab.getByRole('button', { name: '端末を開く' }).click();
  const input = lab.locator('input');
  await input.waitFor();
  await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
  const type = async line => { await input.fill(line); await input.press('Enter'); };
  await type('date > time.txt');
  await lab.getByText('1 / 3 できました').waitFor();
  await lab.getByRole('button', { name: 'ヒントを見る' }).click();
  await lab.getByRole('button', { name: '答えの例を見る' }).click();
  await type('date > time.txt');
  await input.fill('cat ti');
  await input.press('Tab');
  assert.equal(await input.inputValue(), 'cat time.txt ');
  await shot(lab, 'lab-phone');
  await input.press('Enter');
  await lab.getByText('2 / 3 できました').waitFor();
  await type('ls /etc/hostname /nothing');
  assert.match(await lab.getByRole('log').textContent(), /cannot access '\/nothing'/);
  await input.press('ArrowUp'); await input.press('ArrowUp'); await input.press('ArrowUp');
  assert.equal(await input.inputValue(), 'date > time.txt');
  await type('date >> time.txt');
  await lab.getByText('全部できました').waitFor();
  // Keys a phone lacks, Ctrl+C on a running command, a program on the whole screen.
  await input.fill('sleep 1000'); await input.press('Enter');
  await phone.waitForTimeout(300);
  await lab.getByRole('button', { name: 'Ctrl+C' }).click();
  await phone.waitForFunction(() => /\^C/.test(document.querySelector('[data-lab] [role=log]').textContent) && document.querySelector('[data-lab] label').textContent.includes('student@pc01'));
  await type('vi memo');
  await lab.getByRole('button', { name: 'Esc' }).waitFor();
  await input.pressSequentially('ihello');
  await shot(lab, 'lab-vi');
  await lab.getByRole('button', { name: 'Esc' }).click();
  await input.pressSequentially(':wq');
  await lab.getByRole('button', { name: 'Enter' }).click();
  await type('cat memo');
  await phone.waitForFunction(() => /hello/.test(document.querySelector('[data-lab] [role=log]').textContent));
  await type('tmux');
  await lab.getByRole('button', { name: 'Ctrl+B D' }).click();
  await phone.waitForFunction(() => /\[detached/.test(document.querySelector('[data-lab] [role=log]').textContent));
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
      if (shots) await page.screenshot({ path: `${shots}/page${path.slice('/ja/infra/linux'.length).replaceAll('/', '_') || '_top'}.jpg`, fullPage: true, type: 'jpeg', quality: 60 });
    }
  }));
  if (shots) {
    const wide = await open({ width: 1280, height: 900 }, 'dark');
    await load(wide, '/ja/infra/linux/shell/redirects');
    await wide.locator('[data-lab]').last().getByRole('button', { name: '端末を開く' }).click();
    await wide.waitForTimeout(3000);
    await wide.screenshot({ path: `${shots}/wide-dark.jpg`, fullPage: true, type: 'jpeg', quality: 70 });
    await load(wide, '/ja/infra/linux');
    await shot(wide, 'wide-top');
  }
  assert.deepEqual(errors, []);
  console.log('PASS: the Linux book works and fits a phone');
} finally { await browser.close(); }
