export default async function ({ page, main, go }) {
  await go('rain-sounds');
  const player = main.locator('[data-rain-sounds="player"]');
  await player.waitFor({ state: 'visible' });
  const initialSrc = await player.getAttribute('src');
  if (!initialSrc?.includes('youtube-nocookie.com/embed/')) {
    throw new Error(`Expected youtube-nocookie embed, got: ${initialSrc}`);
  }
  await main.locator('[data-rain-scene="kyoto-3h"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-rain-sounds="player"]')?.getAttribute('src')?.includes('iCWSMD0ZPsM'),
  );
  await main.locator('[data-rain-timer="15"]').click();
  await main.locator('[data-rain-sounds="countdown"]').waitFor({ state: 'visible' });
  console.log('PASS: rain-sounds: switch scene and start sleep timer');
}
