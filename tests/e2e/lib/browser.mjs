import { chromium } from 'playwright';

// Ad networks the site loads in production (AdSense). The checks never reach them: an ad is not ours to test, and a full-screen
// ad (AdSense's vignette, "#google_vignette") covers the page between two pages, so a click on a link lands on the ad instead
// (the production smoke check of 2026-12-07 timed out on it). Whether a page asks for ads is checked from its HTML, not from the ad.
export const AD_HOSTS = ['*.googlesyndication.com', '*.doubleclick.net', '*.googleadservices.com', '*.adtrafficquality.google', 'fundingchoicesmessages.google.com'];

/** chromium.launch with the ad networks unreachable, so every page and context of the browser loads no ads. */
export function launchBrowser(options = {}) {
  const rules = AD_HOSTS.map(host => `MAP ${host} ~NOTFOUND`).join(', ');
  return chromium.launch({ ...options, args: [...(options.args ?? []), `--host-resolver-rules=${rules}`] });
}
