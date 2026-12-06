# AdSense review preparation

This change does not guarantee approval and does not submit a review.

- Home explains the site's purpose and offers four practical starting tasks.
- Six tools have worked examples with expected results and limits: character count,
  date calculation, SQL, JSON, metadata and photo redaction. Copy is localized in
  Japanese, English and Chinese. Photo redaction no longer promises that mosaic or
  blur prevents reconstruction or inference.
- About explains local vs external processing, incident sources, AI-assisted maths
  and how to request a correction. The existing support address is linked from
  the footer and tool descriptions.
- Empty maths sets are noindex and cannot be started from an item's primary button.
  Test pages have one noindex directive, rather than conflicting root and leaf tags.
- Production keeps `ads.txt` and emits `google-adsense-account` in the server-rendered
  head. The global Auto ads script is removed while awaiting approval, including
  across client-side navigation. This is verification, not ad serving. Enabling
  ads after approval needs a separate placement decision; ads will not automatically
  start serving after this change.

Google supports verification using a meta tag or ads.txt as well as an ad script:
https://support.google.com/adsense/answer/7584263

After the production release, check the new page content, the verification meta tag
and `/ads.txt` on paibot.app. If the AdSense console still has the code-snippet method
selected, select the meta-tag or ads.txt method and verify it before requesting a
review. The AdSense account UI and review submission are not changed by this PR.

Follow the existing production workflow after the development checks pass. Merging
this change alone does not deploy it to production. Do not bypass the development
release gate using the rollback ref input.

## Final content audit

The privacy policy now identifies Google Analytics and its data collection, explains
cookies and conditional AdSense ad serving, and links to Google's data-use policy,
privacy policy, ad controls and Analytics opt-out. Advertising remains disabled;
this disclosure does not replace any consent configuration needed before ads are
subsequently enabled. The operator must review applicable audience/region settings
when enabling ads. No AdSense account settings were changed.

Sources checked:
- https://support.google.com/adsense/answer/1348695
- https://policies.google.com/technologies/partner-sites
- https://pyodide.org/en/stable/usage/wasm-constraints.html

The Python tool no longer claims the entire standard library is supported or that
virtual file operations are unavailable. Its description now reflects Pyodide's
browser and OS limitations. These corrections are in all three languages.

## Ad serving (2026-12-06)

The site passed review. Auto ads (`adsbygoogle.js`) load in production on the pages that are ad inventory only:
the same pages that get `index, follow` (`indexPage` in `src/root.tsx`). Sign-in, diary, profile, the commerce notice,
practice tests, error pages and unfinished pages never load it. Auto ads cannot be unloaded, so when the client router
leaves an ad page for one of those, the page is loaded again from the server, without the script.
Ad formats, page exclusions and the consent message for the EEA, the UK and Switzerland are set in the AdSense console.
The privacy policy now says ads are served.
