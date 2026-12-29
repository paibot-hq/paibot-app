// Needs: a running preview.
// The Linux book (/infra/linux, not a registered tool yet): the terminal takes what is typed, marks the tasks, runs full-screen
// programs, and every item's page fits a phone.
import assert from 'node:assert/strict';
import { launchBrowser } from './lib/browser.mjs';
import { configureAccess } from '../../scripts/lib/access.mjs';
import { LINUX_CATALOG } from '../../src/tools/infra/linux/catalog.ts';

const base = new URL(process.env.CHECK_BROWSER_BASE_URL ?? 'http://localhost:3002').origin;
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
  const wide = await page.evaluate(async () => {
    const width = document.documentElement.clientWidth, over = () => document.documentElement.scrollWidth > width;
    if (!over()) return null;
    await document.fonts.ready; await new Promise(resolve => setTimeout(resolve, 300));
    if (!over()) return null;
    // Those that hang over the edge and not merely inside a box that scrolls.
    const boxed = el => { for (let at = el.parentElement; at; at = at.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(at).overflowX) && at.getBoundingClientRect().right <= width + 1) return true; return false; };
    return [`${document.documentElement.scrollWidth}px`, ...[...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > width + .5 && !boxed(el)).slice(0, 5).map(el => `${el.tagName}.${el.getAttribute('class')} ${Math.round(el.getBoundingClientRect().right)} "${el.textContent.slice(0, 40)}"`)];
  });
  if (wide) errors.push(`${where}: wider than the screen: ${wide.join(' | ')}`);
};
// The parts of a lab as drawn: none over another, keys large enough for a finger, letters large enough to read and apart from their
// background.
const drawn = async (lab, where) => {
  const wrong = await lab.evaluate(card => {
    const out = [], box = card.getBoundingClientRect();
    const parts = [...card.children].map(el => [el, el.getBoundingClientRect()]).filter(([, r]) => r.height > 1);
    for (let i = 1; i < parts.length; i++) if (parts[i][1].top < parts[i - 1][1].bottom - 1) out.push(`${parts[i][0].className} over ${parts[i - 1][0].className}`);
    for (const button of card.querySelectorAll('button')) { const r = button.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) out.push(`a small button ${button.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`); }
    const numbers = text => (text.match(/[\d.]+/g) ?? []).map(Number);
    const light = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const behind = el => { for (let at = el; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor; if (/^rgb/.test(c) && (numbers(c)[3] ?? 1) > 0.9) return numbers(c); } return [255, 255, 255]; };
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement, style = getComputedStyle(el);
      if (!node.textContent.trim() || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || style.clipPath !== 'none') continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || !/^rgb/.test(style.color)) continue;
      if (parseFloat(style.fontSize) < 11.5) out.push(`small letters (${style.fontSize}) ${node.textContent.slice(0, 20)}`);
      if (r.right > box.right + 1 && !el.closest('pre,[role=group],form')) out.push(`outside the card: ${node.textContent.slice(0, 30)}`);
      const [a, b] = [light(numbers(style.color)), light(behind(el))].sort((x, y) => y - x);
      if ((a + 0.05) / (b + 0.05) < 4) out.push(`faint (${((a + 0.05) / (b + 0.05)).toFixed(1)}): ${node.textContent.slice(0, 30)} ${style.color}`);
    }
    return [...new Set(out)].slice(0, 8);
  });
  if (wrong.length) errors.push(`${where}: ${wrong.join(' | ')}`);
};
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
  assert.match(await lab.getByRole('log').textContent(), /cannot access '\/nothing'/);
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
