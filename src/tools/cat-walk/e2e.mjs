// Browser flow for this tool, run by tests/e2e/tools.mjs against a preview: from the page to the game and back. The town is drawn
// with WebGL (headless Chromium draws it in software, one or two seconds a frame), so the window is small and the waits are long.
import assert from 'node:assert/strict';

// Runs on its own (tests/e2e/tools.mjs): the town is drawn the whole time, which keeps the processor busy.
export const alone = true;

export default async function ({ page, main, go }) {
  await page.setViewportSize({ width: 480, height: 270 });
  const missing = [];
  page.on('response', response => { if (response.status() >= 400 && response.url().includes('/cat-walk/')) missing.push(response.url()); });
  await go('cat-walk');
  await main.locator('[data-cat-walk="open"]').click();

  // The town is there: the button to start walking shows once everything is loaded and the first picture is drawn.
  await page.waitForSelector('#modes.on', { timeout: 120000 });
  assert.equal(await page.title(), 'A Walk in Nekogasaka');
  const cat = () => page.evaluate(() => ({ x: G.cat.pos.x, z: G.cat.pos.z }));
  const before = await cat();
  await page.locator('#gowalk').click({ timeout: 60000 });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(from => Math.hypot(G.cat.pos.x - from.x, G.cat.pos.z - from.z) > 0.05, before, { timeout: 90000, polling: 500 });
  await page.keyboard.up('ArrowUp');

  // Who made the models and the sounds, and the way back to the page.
  await page.locator('#about').click({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('#credits li').length > 20, undefined, { timeout: 60000, polling: 500 });
  assert.equal(await page.locator('#exit').getAttribute('href'), '/en/cat-walk');
  assert.deepEqual(missing, []);
  console.log('PASS: cat-walk: the town opened from its page, the cat walked, the credits listed, nothing missing');
}
