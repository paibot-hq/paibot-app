// Browser flow for this tool, run by tests/e2e/tools.mjs against a preview.
import assert from 'node:assert/strict';

export default async function ({ page, main, go }) {
  await go('ambient-noise');
  const play = main.locator('[data-ambient="play"]');
  assert.equal(await play.getAttribute('aria-pressed'), 'false', 'nothing plays by itself');
  // A mix sets the levels; a name switches its sound off and on again at the same level.
  await main.locator('[data-preset="seaside"]').click();
  const waves = main.locator('[data-sound="waves"]'), level = main.getByLabel('Level of Sea waves');
  assert.equal(await level.inputValue(), '80');
  await waves.click();
  assert.equal(await level.inputValue(), '0');
  await waves.click();
  assert.equal(await level.inputValue(), '80');
  assert.equal(await main.locator('[data-preset="seaside"]').getAttribute('aria-pressed'), 'true');
  // Playing draws the graph, and the timer counts.
  await main.getByLabel('Timer').selectOption('15');
  await play.click();
  await main.getByText('15 min left').waitFor();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-ambient="graph"]');
    const { data } = canvas.getContext('2d').getImageData(0, Math.floor(canvas.height * 0.5), canvas.width, 1);
    return data.some(value => value > 0);
  }, null, { timeout: 20000 });
  await play.click();
  assert.equal(await play.getAttribute('aria-pressed'), 'false');
  // The mix is kept on this device.
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[data-sound="waves"]')?.getAttribute('aria-pressed') === 'true');
  console.log('PASS: ambient-noise: mixes, levels, play, graph, timer, kept mix');
}
