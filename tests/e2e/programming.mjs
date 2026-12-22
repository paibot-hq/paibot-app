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
  await first.locator('textarea').fill(answer);
  await run(first);
  await first.getByText('正解です', { exact: true }).waitFor();
  await first.getByText('✓ 正解').waitFor();
  await picture(page, 'right');

  // An error is explained in Japanese beside Python's own words, and its line is marked.
  await first.locator('textarea').fill('x = 1\npritn(x)');
  await run(first);
  assert.match(await first.locator('[data-programming="output"]').textContent(), /NameError/);
  await first.getByText('エラーの意味').waitFor();
  assert.equal(await first.locator('[data-error]').textContent(), '2');
  await picture(page, 'error');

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

// Every page at the width of a phone: nothing wider than the screen, and the keys for symbols write into the editor.
async function phone(course, theme) {
  const page = await newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, colorScheme: theme });
  for (const path of [coursePath(course.id), ...lessonsOf(course).map(entry => coursePath(course.id, entry.id))]) {
    await open(page, path);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${path}: ${wide}px wider than a phone`);
    await picture(page, `phone-${path.split('/').slice(2).join('-')}`, { fullPage: true });
  }
  const cell = page.locator('[data-cell]').first();
  await cell.locator('textarea').fill('');
  await cell.getByRole('group', { name: '記号を入れる' }).getByRole('button', { name: '(', exact: true }).click();
  assert.equal(await cell.locator('textarea').inputValue(), '(');
  await page.context().close();
}

try {
  await Promise.all([python(), sql(), phone(COURSES[0], 'light'), phone(COURSES[1], 'dark')]);
  assert.deepEqual(errors, []);
  console.log('PASS: programming: samples run, exercises are judged by results, errors are explained, endless loops stop, progress is kept, every lesson fits a phone');
} finally { await browser.close(); }
