---
publishedOn: "2026-12-08"
title: "The day our Cloudflare Workers deploy got stuck"
description: "After a failed readiness check, traffic went back to the old version. The uploaded version remained undeployed and blocked later releases."
category: "infra"
tags: ["Cloudflare","Workers","Deployment","CI","Incident"]
minutes: 9
type: "Incident report"
level: "For people deploying to Cloudflare Workers from CI"
takeaway: "The gradual-deployment check that calls a new version at 0% only works once the data center has the new deployment. When it fails, the uploaded version stays as the latest version, undeployed, and Cloudflare then refuses to change secrets. A deploy that sets secrets every time stops right there."
order: 23
sources:
  - { title: "Cloudflare Workers — Gradual deployments", url: "https://developers.cloudflare.com/workers/configuration/versions-and-deployments/gradual-deployments/" }
  - { title: "Cloudflare Workers — Versions & deployments", url: "https://developers.cloudflare.com/workers/configuration/versions-and-deployments/" }
  - { title: "Cloudflare Workers — Secrets", url: "https://developers.cloudflare.com/workers/configuration/secrets/" }
  - { title: "Workers Logs", url: "https://developers.cloudflare.com/workers/observability/logs/workers-logs/" }
---

## The results first

A change that only added quiz data reached development but never made it to [paibot.app](https://paibot.app/) in production. The first failure happened while checking whether the new version would start.

The site runs on Cloudflare Workers. After a merge to main, CI runs its checks and deploys to development before releasing to production.

<figure class="diagram"><svg viewBox="0 0 400 442" role="img" aria-labelledby="ds-t"><title id="ds-t">How production deploys stopped</title><defs><filter id="ds-sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000" flood-opacity=".10"/></filter><linearGradient id="ds-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.09"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient><marker id="ds-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5L9 5L1 8.5z" class="d-arrowhead"/></marker></defs><g class="k-n"><rect x="24" y="8" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="34" r="14" class="d-badge"/></g><g class="k-n"><g transform="translate(39,25) scale(.75)" class="d-ico"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></g></g><text x="70" y="32" class="d-ntitle">Set secrets (secret put)</text><text x="70" y="47" class="d-nsub">every time; each makes a version at 100%</text><path d="M200 62 V80" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0.5s" repeatCount="indefinite" path="M200 62 V80"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0.5s" repeatCount="indefinite"/></circle><g class="k-a"><rect x="24" y="82" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="108" r="14" class="d-badge"/></g><g class="k-a"><g transform="translate(39,99) scale(.75)" class="d-ico"><path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7 1.2A3.4 3.4 0 0 1 17 18z"/></g></g><text x="70" y="106" class="d-ntitle">Upload the new version</text><text x="70" y="121" class="d-nsub">serves nobody yet</text><path d="M200 136 V154" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1s" repeatCount="indefinite" path="M200 136 V154"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1s" repeatCount="indefinite"/></circle><g class="k-a"><rect x="24" y="156" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="182" r="14" class="d-badge"/></g><g class="k-a"><g transform="translate(39,173) scale(.75)" class="d-ico"><path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></g></g><text x="70" y="180" class="d-ntitle">Old 100% + new 0%</text><text x="70" y="195" class="d-nsub">this reaches data centers over time</text><path d="M200 210 V228" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1.5s" repeatCount="indefinite" path="M200 210 V228"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1.5s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="24" y="230" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="256" r="14" class="d-badge"/></g><g class="k-w"><g transform="translate(39,247) scale(.75)" class="d-ico"><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20"/></g></g><text x="70" y="254" class="d-ntitle">Call the new version by name</text><text x="70" y="269" class="d-nsub">IAD did not have it: old answered 6 times</text><path d="M200 284 V302" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0s" repeatCount="indefinite" path="M200 284 V302"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="24" y="304" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="330" r="14" class="d-badge"/></g><g class="k-w"><g transform="translate(39,321) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="70" y="328" class="d-ntitle">Back to old at 100%</text><text x="70" y="343" class="d-nsub">the uploaded version stays the latest</text><path d="M200 358 V376" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0.5s" repeatCount="indefinite" path="M200 358 V376"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0.5s" repeatCount="indefinite"/></circle><g class="k-d"><rect x="24" y="378" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="404" r="14" class="d-badge"/></g><g class="k-d"><g transform="translate(39,395) scale(.75)" class="d-ico"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></g></g><text x="70" y="402" class="d-ntitle">Next deploy: set secrets</text><text x="70" y="417" class="d-nsub">latest version not deployed → 10215</text><g class="k-w"><rect x="262" y="217" width="114" height="22" rx="11" class="d-pill"/></g><text x="319" y="232" class="d-tagtext" text-anchor="middle">timed out in 10s</text><g class="k-d"><rect x="262" y="365" width="114" height="22" rx="11" class="d-pill"/></g><text x="319" y="380" class="d-tagtext" text-anchor="middle">everything stops here</text></svg><figcaption>Figure 1 The readiness check timed out, leaving the uploaded version as the latest version, undeployed. In that state secret changes are refused, and a deploy that set secrets first stopped there every time.</figcaption></figure>

Three things happened in a chain:

- **The new version's readiness check timed out.** The deploy tool adds the new version at 0% and calls it by name to check it. But the check ended before the 0% deployment reached the data center nearest CI, so the old version answered. After about 10 seconds the tool gave up and went back to the old version.
- **The new version stayed as the latest version, undeployed.** In that state, Cloudflare refuses to change the Worker's secrets.
- **The deploy set the secrets again every time.** So the rerun, and every release after it, stopped at the secrets.

The new version's code was never called. Visitors kept getting the old version, so the site never went down; only releases stopped.

We rolled the new version forward by hand, 0% then 100%, and changed two things: secrets are set only when missing, and a failed readiness check waits 30 seconds and deploys once more.

## The setup: from merge to production

This is how a change reaches production. Deploys use a tool called Void, which uploads the Worker and switches traffic in one command.

```text
merge to main
  → checks (types, unit tests, build, browser tests)
  → deploy to development and check it
  → release check: wait for a person only when the change holds a DB migration
  → production: build → migrate → set secrets → deploy → wait for the edge → smoke checks → tag
```

Void releases a new version with Cloudflare's **gradual deployments**:

1. Upload the new version (it serves nobody yet).
2. Create a deployment of "old version 100% + new version 0%".
3. Call the readiness URL with a header that names the new version.
4. If the new version answers, switch it to 100%. If not, go back to the old version at 100%.

Step 3 uses the `Cloudflare-Workers-Version-Overrides` header. Named this way, even a version at 0% handles the request, so you can check that the new version starts in production before anyone gets it.

## Attempt 1: the old version answered

The CI log only said the readiness check had failed. It could not tell us whether the new code was broken or the check itself was.

<figure class="diagram"><svg viewBox="0 0 400 372" role="img" aria-labelledby="oc-t"><title id="oc-t">When naming a 0% version still gets the old one</title><defs><filter id="oc-sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000" flood-opacity=".10"/></filter><linearGradient id="oc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.09"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient><marker id="oc-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5L9 5L1 8.5z" class="d-arrowhead"/></marker></defs><g class="k-n"><rect x="24" y="8" width="352" height="50" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="48" cy="33" r="14" class="d-badge"/></g><g class="k-n"><g transform="translate(39,24) scale(.75)" class="d-ico"><path d="M5 6h14v9H5zM3 19h18"/></g></g><text x="70" y="31" class="d-ntitle">CI (GitHub Actions, US)</text><text x="70" y="46" class="d-nsub">calls with a header naming the new version</text><path d="M110 60 V110" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.6s" begin="1s" repeatCount="indefinite" path="M110 60 V110"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.6s" begin="1s" repeatCount="indefinite"/></circle><text x="118" y="86" class="d-nsub">this time</text><path d="M290 60 V110" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.6s" begin="1.5s" repeatCount="indefinite" path="M290 60 V110"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.6s" begin="1.5s" repeatCount="indefinite"/></circle><text x="298" y="86" class="d-nsub">last time</text><rect x="8" y="96" width="384" height="268" rx="14" fill="url(#oc-g)" class="d-group"/><text x="24" y="352" class="d-gtitle">CLOUDFLARE DATA CENTERS</text><g class="k-w"><rect x="30" y="112" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="110" cy="133" r="13" class="d-badge"/></g><g class="k-w"><g transform="translate(101,124) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="110" y="160" class="d-ntitle" text-anchor="middle">IAD</text><text x="110" y="174" class="d-nsub" text-anchor="middle">no 0% deployment yet</text><g class="k-ok"><rect x="210" y="112" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="290" cy="133" r="13" class="d-badge"/></g><g class="k-ok"><g transform="translate(281,124) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="290" y="160" class="d-ntitle" text-anchor="middle">PDX</text><text x="290" y="174" class="d-nsub" text-anchor="middle">deployment arrived</text><path d="M110 186 V236" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0s" repeatCount="indefinite" path="M110 186 V236"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0s" repeatCount="indefinite"/></circle><path d="M290 186 V236" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0.5s" repeatCount="indefinite" path="M290 186 V236"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0.5s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="30" y="238" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="110" cy="259" r="13" class="d-badge"/></g><g class="k-w"><g transform="translate(101,250) scale(.75)" class="d-ico"><path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></g></g><text x="110" y="286" class="d-ntitle" text-anchor="middle">Old version answers</text><text x="110" y="300" class="d-nsub" text-anchor="middle">header ignored</text><g class="k-ok"><rect x="210" y="238" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="290" cy="259" r="13" class="d-badge"/></g><g class="k-ok"><g transform="translate(281,250) scale(.75)" class="d-ico"><path d="M5 12.5l4.5 4.5L19 7"/></g></g><text x="290" y="286" class="d-ntitle" text-anchor="middle">New version answers</text><text x="290" y="300" class="d-nsub" text-anchor="middle">check passes in 0.7s</text></svg><figcaption>Figure 2 The override header works only once the deployment with the new version has reached that data center. Before then the header is ignored and the old version answers.</figcaption></figure>

So we read the Worker's logs (Workers Logs) with Cloudflare's CLI, `cf`. Narrowed to the time of the deploy, they show for each request which version answered, and in which data center.

```bash
export CLOUDFLARE_ACCOUNT_ID=<account id>
cf o11y telemetry query --query-id adhoc --view events --limit 60 \
  --timeframe-from <start ms> --timeframe-to <end ms> \
  --parameters-filters '[{"key":"$metadata.service","operation":"eq","type":"string","value":"<worker name>"}]'
```

In each event, `$workers.scriptVersion.id` is the version that answered and `$workers.event.request.cf.colo` the data center (an airport code). The request headers are there too.

| Time (UTC) | Data center | Version named | Version that answered |
| --- | --- | --- | --- |
| 10:05:23 | | | the 0% deployment exists |
| 10:05:24–34 | IAD (US East) | new | **old** (6 times) |
| 10:05:34 | | | check failed; back to old at 100% |

All six checks named the new version, and all six were answered by the old one. The new code never ran.

The override header only works **in a data center that already has the deployment containing the new version**. A deployment reaches data centers around the world over time. IAD, where requests from CI (GitHub Actions, in the US) landed, still did not have the 0% deployment after 10 seconds. A data center asked for a version it does not know ignores the header and answers with the deployment it has: the old version at 100%.

In the previous release, the same check had landed in PDX (US West), and the new version answered after 0.7 seconds. Whether the check passed depended on which data center it hit and when the deployment got there.

## Attempt 2: the secret update was refused

A propagation delay should pass on a retry. We reran CI, and this time it failed before the deploy, at the step that sets the secrets.

```text CI log (excerpt)
Cloudflare command failed (secret.put, exit 1):
  [code: 10215] Secret edit failed. You attempted to modify a secret, but the
  latest version of your Worker isn't currently deployed.
```

Each `wrangler secret put` creates a new version, the same code with the new secret, and deploys it at 100%. So Cloudflare **refuses to change a secret while the latest version is not deployed**: otherwise a secret change would silently skip over that undeployed version.

Attempt 1 had left exactly that. Void went back to the old version at 100%, but it does not delete the version it uploaded.

And this site's deploy set the secrets (the sign-in service's keys) first, every time. Once, a key had been set by hand and recorded nowhere, so "set them on every deploy" looked safe: `secret put` with the same value is harmless however often you run it. That assumption broke here. The rerun, and every release after it, stopped at the same step.

## Rolling it forward by hand

Deploying the latest version clears the state, and the secrets step passes again. The new version had only failed the check; it was not necessarily broken. So we did by hand, slowly, what Void had tried to do.

```bash
# 1. Add the new version at 0%. Visitors keep the old one.
npx wrangler versions deploy <old>@100% <new>@0% --message "..." --yes

# 2. After a short wait, call the new version by name. If versionId is the new one, it started.
curl -s -H 'Cloudflare-Workers-Version-Overrides: <worker name>="<new>"' https://paibot.app/__void/ready

# 3. If all is well, send it to 100%.
npx wrangler versions deploy <new>@100% --message "..." --yes
```

Step 2 returned the new version's ID, and the main pages returned 200. Right after step 3, one request got a 404: one request caught mid-switch, and it was back to 200 at once.

Throughout, visitors saw the old version. Only releases had stopped, so there was no need to rush to 100%. Had the new version been bad, we could have left it at 0% and released a fixed commit as usual, which would become the latest version.

## So it cannot stop the same way

We changed two things:

- **Set the secrets only when the Worker lacks them.** `wrangler secret list` gives the secrets' **names only** (Cloudflare never returns values). When a key changes, run the production workflow by hand and choose to set the secrets.
- **When the readiness check fails, wait 30 seconds and deploy once more.** If Void's output shows a failed readiness check, it waits and deploys again. The old version keeps serving, so a retry costs visitors nothing. The second deploy makes its version the latest, which also clears the state that blocks secrets.

In the next release, the new version passed the readiness check the first time and the secrets step was skipped.

We also changed what needs approval. Until then, changes to the Worker config, the CI or dependencies waited for a person too. But all of them pass the same checks in development and roll back by releasing an older commit, while an approval wait stops every release behind it. That day, a change of quiz data waited half a day behind a dependency update. Now only DB migrations, which do not roll back with an older commit, wait for a person.

## Bonus: a smoke check that failed because of an ad

When the fix was released, the deploy passed but the smoke check after it failed. It clicks the link from the top page to the games list and waits for the URL to change, and it timed out after 30 seconds.

Opening the same page in a browser and clicking, the URL gained `#google_vignette` and an ad covered the whole screen: AdSense's full-screen (vignette) ad, which had started serving the day before. It shows up between two pages, so the test's click hit the ad and the page never changed.

Ads are not ours to test. We made the test browser (Playwright's Chromium) unable to reach the ad networks.

```js tests/e2e/lib/browser.mjs
import { chromium } from 'playwright';

export const AD_HOSTS = ['*.googlesyndication.com', '*.doubleclick.net', '*.googleadservices.com', '*.adtrafficquality.google', 'fundingchoicesmessages.google.com'];

export function launchBrowser(options = {}) {
  const rules = AD_HOSTS.map(host => `MAP ${host} ~NOTFOUND`).join(', ');
  return chromium.launch({ ...options, args: [...(options.args ?? []), `--host-resolver-rules=${rules}`] });
}
```

`--host-resolver-rules` rewrites Chromium's name resolution; a name mapped to `~NOTFOUND` does not exist. Unlike `page.route` on each page, it is written once where the browser starts and covers every page and context. Whether a page asks for ads is still checked from the `<script>` in its HTML.

## What we learned

- The gradual-deployment check that names a version at 0% only works once the deployment has reached that data center. Check too early and it fails even when the new version is fine.
- A deploy that fails its check leaves the uploaded version behind. While that version is the latest and undeployed, secret changes are refused.
- A step that is "harmless however often you run it" stops every release once that stops being true. Run it only when it is needed.
- When the CI log cannot tell you why, filter the Worker's logs by time: you can see which version answered, and in which data center.
- Browser checks against production meet what only production has, such as ads. Keep them out of the test browser.
