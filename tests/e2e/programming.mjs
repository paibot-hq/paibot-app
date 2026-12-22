// Needs: a running preview. The programming lessons (src/tools/programming), which are not in the app catalog: code runs in the page, an
// exercise is judged by its results, a loop that never ends is stopped, and every lesson fits a phone. CHECK_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { launchBrowser } from './lib/browser.mjs';
import { configureAccess } from '../../scripts/lib/access.mjs';
import { COURSES, coursePath, lessonsOf } from '../../src/tools/programming/catalog.ts';

const base = new URL(process.env.CHECK_BROWSER_BASE_URL ?? 'http://localhost:3002').origin;
const shots = process.env.CHECK_SHOTS;
const browser = await launchBrowser();
const errors = [];
async function newPage(options) {
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  await configureAccess(page, base);
  page.on('pageerror', error => errors.push(`${page.url()}: ${error.message}`));
  return page;
}
async function open(page, path) {
  const response = await page.goto(`${base}/ja${path}`);
  assert.equal(response.status(), 200, path);
  await page.waitForFunction(() => document.documentElement.dataset.theme);
  return response;
}
const picture = async (page, name, options = {}) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, ...options }); };
const cells = page => ({
  exercise: id => page.locator(`[data-exercise="${id}"]`),
  async run(cell) {
    await cell.getByRole('button', { name: /^▶/ }).click();
    await cell.getByRole('button', { name: /^▶/ }).and(page.locator(':enabled')).waitFor({ timeout: 60000 });
  },
});

async function python() {
  const page = await newPage({ viewport: { width: 1100, height: 900 } });
  const { exercise, run } = cells(page);
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  const response = await open(page, '/programming');
  assert.match(response.headers()['x-robots-tag'] ?? '', /noindex/);
  await picture(page, 'home', { fullPage: true });
  await page.locator('main').getByRole('link', { name: /はじめる/ }).first().click();
  await page.waitForURL('**/programming/python');
  await picture(page, 'course', { fullPage: true });
  await page.getByRole('link', { name: '第1回からはじめる' }).click();
  await page.locator('[data-exercise]').first().waitFor();
  assert.ok(!requests.some(url => /pyodide|\.wasm/.test(url)), 'Python is not loaded before it is used');

  // Stopped while Python is still loading, then run: a sample's output appears under it.
  const sample = page.locator('[data-cell]').first();
  await sample.getByRole('button', { name: /^▶/ }).click();
  await sample.getByRole('button', { name: '■ 停止' }).click();
  await sample.getByText('停止しました').waitFor();
  await run(sample);
  assert.ok((await sample.locator('[data-programming="output"]').textContent()).length > 0);

  // An exercise: not right as it stands, right with its answer, and marked so after a reload too.
  await open(page, '/programming/python/repeat');
  const first = page.locator('[data-exercise]').first();
  const answer = await first.locator('details pre').textContent();
  await first.locator('textarea').fill('print("ちがう")');
  await run(first);
  await first.getByText('あと少しです').waitFor();
  await first.getByRole('button', { name: /ヒントを見る/ }).click();
  assert.ok(await first.locator('li').count() >= 1);
  await picture(page, 'wrong');
  assert.deepEqual(await lookAt(page), []);
  await first.locator('textarea').fill(answer);
  await run(first);
  await first.getByText('正解です', { exact: true }).waitFor();
  await first.getByText('✓ 正解').waitFor();
  await picture(page, 'right');
  assert.deepEqual(await lookAt(page), []);

  // An error is explained in Japanese beside Python's own words, and its line is marked.
  await first.locator('textarea').fill('x = 1\npritn(x)');
  await run(first);
  assert.match(await first.locator('[data-programming="output"]').textContent(), /NameError/);
  await first.getByText('エラーの意味').waitFor();
  assert.equal(await first.locator('[data-error]').textContent(), '2');
  await picture(page, 'error');
  assert.deepEqual(await lookAt(page), []);

  // A loop that never ends: stopped by hand, and by itself; the page answers meanwhile and Python comes back.
  await first.locator('textarea').fill('while True:\n    pass');
  await first.getByRole('button', { name: /^▶/ }).click();
  await first.getByText('実行中…').waitFor();
  await first.getByRole('button', { name: '■ 停止' }).click();
  await first.getByText('停止しました').waitFor();
  await first.getByRole('button', { name: /^▶/ }).click();
  await first.getByText('終わらないので止めました').waitFor({ timeout: 60000 });
  await first.locator('textarea').fill(answer);
  await run(first);
  await first.getByText('正解です', { exact: true }).waitFor();
  await page.reload();
  await exercise(await first.getAttribute('data-exercise')).getByText('✓ 正解').waitFor();
  assert.equal(await first.locator('textarea').inputValue(), answer);
  await page.context().close();
}

async function sql() {
  const page = await newPage({ viewport: { width: 1100, height: 900 } });
  const { exercise, run } = cells(page);
  await open(page, '/programming/sql/where');
  const tables = page.locator('[data-programming="tables"]');
  await tables.getByRole('button', { name: /^reviews/ }).click();
  assert.equal(await tables.locator('tbody tr').count(), 8);
  const cell = exercise('like-bread');
  await cell.locator('textarea').fill("SELECT name, price FROM products WHERE name LIKE '%ー%'");
  await run(cell);
  await cell.getByText('あと少しです').waitFor();
  await picture(page, 'sql-wrong');
  assert.deepEqual(await lookAt(page), []);
  // Another way of writing it is right too.
  await cell.locator('textarea').fill("SELECT price, name FROM products WHERE price >= 100 AND price <= 200 AND instr(name, 'ー') > 0");
  await run(cell);
  await cell.getByText('正解です', { exact: true }).waitFor();
  // Every exercise of the last lesson with its own answer, in the page.
  await open(page, '/programming/sql/change');
  for (const one of await page.locator('[data-exercise]').all()) {
    await one.locator('textarea').fill(await one.locator('details pre').textContent());
    await run(one);
    await one.getByText('正解です', { exact: true }).waitFor();
  }
  await page.context().close();
}

// What cannot be seen in a log: line numbers beside their lines, code that fits its box, buttons a finger can hit, text that stands out
// from what is behind it (WCAG's 4.5, 3 for large text), and nothing drawn over its neighbour. Returns what is wrong.
const lookAt = page => page.evaluate(() => {
  const wrong = new Set();
  const name = element => `${element.tagName.toLowerCase()}.${String(element.className).replace(/_[\w-]{5,}/g, '')} "${(element.textContent || element.value || '').trim().slice(0, 24)}"`;
  for (const area of document.querySelectorAll('[data-cell] textarea')) {
    const gutter = area.previousElementSibling, style = getComputedStyle(area);
    if (Math.abs(gutter.firstElementChild.getBoundingClientRect().height - parseFloat(style.lineHeight)) > .5) wrong.add('line numbers and lines differ in height');
    if (Math.abs(parseFloat(getComputedStyle(gutter).paddingTop) - parseFloat(style.paddingTop)) > .5) wrong.add('line numbers start at another height than the code');
    if (area.scrollHeight > area.clientHeight + 1) wrong.add(`code taller than its box: ${area.value.slice(0, 30)}`);
  }
  for (const button of document.querySelectorAll('main [lang=ja] button, main [lang=ja] summary')) {
    const { height } = button.getBoundingClientRect();
    if (height > 0 && height < 40) wrong.add(`only ${Math.round(height)}px tall: ${name(button)}`);
  }
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = color => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = ([r, g, b]) => { const [x, y, z] = [r, g, b].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * x + .7152 * y + .0722 * z; };
  for (const element of document.querySelectorAll('main [lang=ja] *')) {
    if (![...element.childNodes].some(node => node.nodeType === 3 && node.data.trim()) && element.tagName !== 'TEXTAREA') continue;
    if (!element.getClientRects().length || element.closest('.katex, :disabled')) continue;
    const layers = [];
    let plain = true;
    for (let at = element; at; at = at.parentElement) { const style = getComputedStyle(at); if (style.backgroundImage !== 'none') plain = false; layers.unshift(rgba(style.backgroundColor)); }
    if (!plain) continue;
    const behind = layers.reduce((under, layer) => over(layer, under), [255, 255, 255, 1]);
    const style = getComputedStyle(element), text = over(rgba(style.color), behind);
    const [a, b] = [light(text), light(behind)].sort((x, y) => y - x), ratio = (a + .05) / (b + .05), size = parseFloat(style.fontSize);
    if (ratio < (size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5)) wrong.add(`contrast ${ratio.toFixed(2)}: ${name(element)}`);
  }
  for (const box of document.querySelectorAll('[data-cell], [data-exercise]')) {
    const parts = [...box.children].map(child => child.getBoundingClientRect()).filter(rect => rect.height > 0);
    for (let i = 1; i < parts.length; i++) if (parts[i].top < parts[i - 1].bottom - 1) wrong.add(`parts overlap in ${box.dataset.cell ?? box.dataset.exercise}`);
  }
  return [...wrong];
});

// Every page at the width of a phone: nothing wider than the screen, and the keys for symbols write into the editor.
async function phone(course, theme) {
  const page = await newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, colorScheme: theme });
  const wrong = [];
  for (const path of [coursePath(course.id), ...lessonsOf(course).map(entry => coursePath(course.id, entry.id))]) {
    await open(page, path);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) wrong.push(`${path}: ${wide}px wider than a phone`);
    wrong.push(...(await lookAt(page)).map(what => `${path} (${theme}): ${what}`));
    await picture(page, `phone-${path.split('/').slice(2).join('-')}`, { fullPage: true });
  }
  const cell = page.locator('[data-cell]').first();
  await cell.locator('textarea').fill('');
  await cell.getByRole('group', { name: '記号を入れる' }).getByRole('button', { name: '(', exact: true }).click();
  assert.equal(await cell.locator('textarea').inputValue(), '(');
  assert.deepEqual(wrong, []);
  await page.context().close();
}

try {
  // All of them run to their end, so that one log shows everything that fails.
  const results = await Promise.allSettled([python(), sql(), phone(COURSES[0], 'light'), phone(COURSES[1], 'dark')]);
  const failed = results.filter(result => result.status === 'rejected').map(result => result.reason);
  for (const reason of failed) console.error(reason);
  if (failed.length) throw failed[0];
  assert.deepEqual(errors, []);
  console.log('PASS: programming: samples run, exercises are judged by results, errors are explained, endless loops stop, progress is kept, every lesson fits a phone');
} finally { await browser.close(); }
