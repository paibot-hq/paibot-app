# English lessons (`/english`)

Started December 2026, after the plan and skeleton of October 2026 (pull requests 208 and 209, closed) which this replaces. A trial (試作中): not in the app
catalog, the sitemap or search results. How the pages work is in `CLAUDE.md` ("English"); this file says why.

## For whom, and how it teaches

Adults coming back to English first of all, and children too. Japanese only. Everything is free. An item takes about ten minutes:

1. A short lesson built on "say it this way and it means this": a scene where the point changes what happens, then the same sentence said in other ways, each with what
   lands in the listener's head. An odd form is met the same way, never with "wrong".
2. すぐ英語で言う: Japanese in, English out, aloud, within a few seconds. The learner judges; a card not yet said comes back.
3. A quiz where every other choice says what it would have meant.

## Steps

| Step | About | Items |
| --- | --- | --- |
| 1 | early junior high | 18 |
| 2 | middle of junior high | 20 |
| 3 | end of junior high | 22 |
| 4 | middle of high school | planned |
| 5 | upper high school | planned |
| 6 | end of high school | planned |

The steps follow the levels the Eiken Foundation publishes for grades 5, 4, 3, Pre-2, Pre-2 Plus and 2 (<https://www.eiken.or.jp/eiken/exam/about/>, read
2026-12-22), as this site reads them; which item belongs where is this site's choice. **The pages do not name the test.** Its name is a registered trademark, and the
owner's guideline (<https://www.eiken.or.jp/trademark/>, read 2026-12-22) asks for permission before any use outside a few exceptions, with a notice and a disclaimer.
Naming it on the pages or in a page title is the operator's decision, after that permission; a test (`english.test.mjs`) keeps it out until then.

## Content rules

- Every sentence is written for this site. No past papers, textbooks, word lists, songs or films are copied or closely followed.
- The writer's brief is `scripts/english-prompts/write.md`, the reviewer's `review.md`. An item is shown only with `reviewedAt`: someone other than its writer has
  solved the quiz without the key, tried to make every other choice fit, and read every claim. `scripts/english-review.mjs` prints the quiz without answers, compares
  and marks; `src/tools/english/check.ts` (in `npm test`) checks the shape.
- The most important check is that exactly one answer fits: English often allows more than one, and a right answer called off is worse than no question.

## Sound

English is read by the voice the visitor's device already has (Web Speech API). No recordings are made or sent, so there is nothing to license; the quality depends on the
device, and where there is no English voice the words are shown instead. Recorded audio for longer listening is an open question for steps 4-6.
