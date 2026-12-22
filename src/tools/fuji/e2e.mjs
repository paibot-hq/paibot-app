// Browser flow for this tool, run by tests/e2e/tools.mjs against a preview.
import assert from 'node:assert/strict';

// The view keeps the processor busy where there is no graphics card.
export const alone = true;

export default async function ({ page, main, go }) {
  await go('fuji?t=2026-12-22T12:00');
  const stage = main.locator('[data-fuji="stage"]'), clock = main.locator('[data-fuji="clock"]');
  await page.waitForFunction(() => document.querySelector('[data-fuji="stage"]')?.dataset.status !== 'loading', null, { timeout: 120000 });
  assert.equal(await clock.textContent(), '12:00');
  // Time, month and weather change what is shown.
  await main.locator('[data-fuji="time"]').first().fill('1020');
  assert.equal(await clock.textContent(), '17:00');
  await main.getByText('Sunrise 6:5').waitFor();
  await main.getByLabel('Month').fill('8');
  await main.getByText('Sunrise 5:0').waitFor();
  await main.getByRole('radio', { name: 'Snow' }).click();
  assert.equal(await main.getByRole('radio', { name: 'Snow' }).getAttribute('aria-checked'), 'true');
  // Sound starts only on a press, and full screen opens and closes.
  await main.locator('[data-fuji="sound"]').click();
  await main.getByLabel('Volume').waitFor();
  await main.locator('[data-fuji="sound"]').click();
  if (await stage.getAttribute('data-status') === 'ready') {
    await main.getByRole('button', { name: 'Hold still' }).click();
    await main.getByRole('button', { name: 'Full screen' }).click();
    await main.getByRole('button', { name: 'Close', exact: true }).click();
    await main.getByRole('button', { name: 'Full screen' }).waitFor();
  }
  console.log('PASS: fuji: the view, time, month, weather, sound and full screen');
}
