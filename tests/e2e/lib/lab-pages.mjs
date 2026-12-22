// What the checks of the practice books with labs share (../linux.mjs, ../network.mjs): pages, whether they fit, how a lab is drawn.
import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { configureAccess } from '../../../scripts/lib/access.mjs';

export const base = new URL(process.env.CHECK_BROWSER_BASE_URL ?? 'http://localhost:3002').origin;
export const browser = await launchBrowser();
export const errors = [];
export async function open(viewport, theme = 'light', touch = false) {
  const context = await browser.newContext({ viewport, colorScheme: theme, hasTouch: touch, serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' });
  const page = await context.newPage();
  await configureAccess(page, base);
  page.on('pageerror', error => errors.push(`${page.url()}: ${error.message}`));
  return page;
}
export async function load(page, path) {
  const response = await page.goto(`${base}${path}`);
  assert.equal(response.status(), 200, path);
  await page.waitForFunction(() => document.documentElement.dataset.theme);
}
export const fits = async (page, where) => {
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
export const drawn = async (lab, where) => {
  const wrong = await lab.evaluate(card => {
    const out = [], box = card.getBoundingClientRect();
    const parts = [...card.children].map(el => [el, el.getBoundingClientRect()]).filter(([, r]) => r.height > 1);
    for (let i = 1; i < parts.length; i++) if (parts[i][1].top < parts[i - 1][1].bottom - 1) out.push(`${parts[i][0].className} over ${parts[i - 1][0].className}`);
    // The consoles of the other devices are there but hidden.
    for (const button of card.querySelectorAll('button')) { if (button.closest('[hidden]')) continue; const r = button.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) out.push(`a small button ${button.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`); }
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
      if (r.right > box.right + 1 && !el.closest('pre,[role=group],form,svg')) out.push(`outside the card: ${node.textContent.slice(0, 30)}`);
      const [a, b] = [light(numbers(style.color)), light(behind(el))].sort((x, y) => y - x);
      if ((a + 0.05) / (b + 0.05) < 4) out.push(`faint (${((a + 0.05) / (b + 0.05)).toFixed(1)}): ${node.textContent.slice(0, 30)} ${style.color}`);
    }
    return [...new Set(out)].slice(0, 8);
  });
  if (wrong.length) errors.push(`${where}: ${wrong.join(' | ')}`);
};
