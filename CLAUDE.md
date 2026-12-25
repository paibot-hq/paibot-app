@AGENTS.md

## Current app

React Router Framework Mode + Void (`void.config.ts`, `voidPlugin()` in place of the Cloudflare Vite plugin) + Clerk React Router + use-intl.
Void generates the Worker entry for React Router itself, so what every response gets (cache, robots and security
headers) is the root route's first middleware, `src/lib/response-headers.server.ts`. The tool view count comes from the
page's own beacon (`src/lib/view-beacon.ts` → `routes/api.view.ts`), so crawlers that never run scripts stay out of it.
The migration snapshot has been consolidated into `src/`; `messages/` is the single
translation source. Next.js, vinext and the Clerk patch are no longer dependencies.
Historical notes are in `docs/archive/next-vinext-notes.md`.

See `README.md` for development/testing and `docs/plans/react-router-cutover.md`
for outstanding deployment checks, environment selection and rollback.

## Infrastructure boundaries

Terraform in `infra/` owns account-level resources (Access, DNS, D1, R2).
`void.config.ts` owns Worker code, bindings and custom domains (Void deploys it; database commands run Wrangler through
`scripts/wrangler.mjs`); give every resource ID there so Void creates nothing, and never manage the same
resource with both. The Terraform state R2 bucket must not become an app binding.
AWS/GCP and Cloudflare account notes are kept outside this repository (operators' private notes).
Do not print secret keys. Runtime Clerk keys must be synced to Workers Secrets;
`.env` only configures local execution and does not provision remote secrets.

## Site

One site, one host: `paibot.app` (development: `dev.paibot.app`), with no subdomains (`paibot.dev` and its
`app.`/`learn.`/`tools.` hosts were tried in October 2026 and dropped; see `docs/plans/domain.md`). The top page is a
search (`src/components/search-home.tsx`, ranking in `src/lib/search.ts`) over every app, with only a few shown under the
box as small cards: the week's most viewed and the featured ones (`FEATURED_SLUGS` in `src/lib/app-catalog.ts`), then a
link to `/apps` (`src/components/app-list.tsx`), every app, narrowed by a tag (`?tag=game`). Each app has one to three
`tags` in the catalog (`APP_TAGS`, names under `App.tags`); the first gives its card its colour and its place in the list,
and shared tags pick the "more apps" on its page. Both are built from the app catalog and the messages, so a new tool is
found by its `title`, `description`, `keywords` and tags and listed on `/apps` with nothing else to register. The math questions are reached through
the "数学問題集" app (`/math`), not searched. The former category pages (`/daily`, `/study`, `/dev` ...) redirect to the
top page. Do not add a subdomain per tool or per kind of page.

## Adding a tool

A tool is a folder, `src/tools/<slug>/`, holding everything that is only its own:
- `route.tsx` (the page; renders `PublicHead`), components, CSS Modules, logic
  (`*.server.ts` for server-only code) and `*.test.mjs` unit tests (run by `npm test`).
- `e2e.mjs`: one short browser flow (`export default async function ({ page, main, go, result, errors })`),
  run by `npm run e2e -- tools`. Checks every tool shares (loads in three locales,
  no uncaught errors, fits 390px) come from `e2e -- catalog` with no code.
  Flows run three at a time (`CHECK_CONCURRENCY`), each in a context of its own, so a flow must not depend on another. The clipboard is the one thing
  contexts share: a flow that mentions it takes turns with the others that do. Wait on the page's clock (`page.clock.install()` then `runFor`) rather
  than in real time when a flow has to sit through an animation or a countdown.
  A flow that keeps the processor busy throughout (3D drawn in software, a live video) exports `const alone = true` and runs on its own after the others.

Then register it in the shared lists (these, and nothing else, change outside the folder):
- `src/lib/app-catalog.ts`: the entry (`slug` = folder name, `href`, one to three `tags` from `APP_TAGS`, the main one first). Routes
  (`src/routes.ts`) and public SEO paths (`src/lib/seo.ts`) are derived from it;
  `private: true` keeps a signed-in page out of the sitemap. Coming-soon entries have no page.
- `APP_ICONS` in `src/lib/apps.tsx`, and `App.<messageKey>` in all three `messages/*.json`.

Code shared by several tools stays in `src/components/`, `src/lib/` and `src/styles/`.
CI runs per-tool browser checks only for the tools a change can affect
(`scripts/affected-tools.mjs`: the tool's folder, its messages, registry additions);
a change to shared code runs the checks every tool shares (`catalog`) on every tool but the tools' own flows only for those it names,
unless the checks, the CI or the dependencies change (`browserScope` in `scripts/lib/ci-jobs.mjs`). The browser checks do not hold back
the deploy to dev, which waits for `static`, `e2e` and `sympy` only. A pull request is compared with its base, a push to `main` with the last
commit on `main` whose run passed (`scripts/ci-changes.mjs`, which also skips the server checks and SymPy when
nothing they read changed). A few tools are checked in one job; more are split by weight (`alone` flows apart).
- Authenticate/authorize in each protected loader/action using Clerk's server API;
  merely nesting a route does not protect it.

## Government FAQ data

The FAQ search (`src/tools/govfaq/`) works on a snapshot of the Ministry of Internal Affairs and Communications' Govbot FAQ:
`src/data/govfaq.json` (`scripts/govfaq-build.mjs`) and the vectors for the search by meaning, `public/govfaq-vectors.bin` plus
`src/data/govfaq-vectors.meta.json` (`scripts/govfaq-embed.mjs`, Workers AI; only new or changed FAQs are sent). The workflow
`.github/workflows/govfaq-update.yml` (weekly, or by hand) finds the Excel file on the Ministry's page, rebuilds both when it differs from the one
the data was built from (SHA-256 in `source.sha256`) and opens a pull request that says what changed; it fails when the page is not as expected.
By hand: `node scripts/govfaq-build.mjs [--if-changed]`, then `CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npm run govfaq:embed`
(a token that may use Workers AI; never print it). The answers written from the FAQ (`src/lib/govfaq-answer.server.ts`) keep the prompt in
`SYSTEM_PROMPT`; locally, `LOCAL_AI_ACCOUNT_ID` and `LOCAL_AI_TOKEN` in `.env` let the site reach Workers AI by its REST address.

## AI and data science practice

`/ai-ds` ("AI・データサイエンス問題集", `src/tools/ai-ds/`; plan: `docs/plans/ai-ds-practice.md`): four-choice problems for the
scopes of three Japanese exams (DS検定 リテラシーレベル, G検定, E資格), one catalog for all three (`catalog.ts`: unit → item →
set, each item tagged with its exams and how its problems are checked). In the app catalog (its top page is the catalog's
route; tests, items and sets are routed in `src/routes.ts`); the Japanese top page and item pages are in the sitemap and search
results (`pathLocales` in `src/lib/seo.ts`), the English and Chinese ones are served but noindex (`isUnpublishedAiDsPath`, in
`root.tsx` and `response-headers.server.ts`), since the text is Japanese. Problems are in
Japanese, bundled with the page from `src/tools/ai-ds/data/<unit>.json` (no database), and served only when `published`.
`npm run ai-ds:generate -- <unit|unit/item> ...` has Claude write a set; `scripts/verify_ds.py` (in `test:sympy`) recomputes every
calculation's answer from its `check` (an expression over a fixed list of functions) and checks each choice shows its value; Codex
then solves the set without the answers, and what it gets wrong or flags goes back to Claude, twice at most. Only problems that
pass are published. Knowledge problems have no check and rest on that blind review. Antigravity (agy) is not called from scripts.
An item page (`item.tsx`) is laid out as math's (`routes/math-item.tsx`, whose CSS module it uses): what you learn (the topics),
links within the page, the lesson, the practice sets, the previous and next items. Lessons are in Japanese in
`src/tools/ai-ds/lessons.json`, in two layers drawn by `src/components/practice/lesson.tsx`: つかむ (a `hook`, then 3-7 `steps` of
short paragraphs, each with a `quick` check, choices or a typed number judged by `src/lib/practice-answer.ts`, and at most one
`demo`) and きっちり (`formal` sections of exact definitions with display formulas, derivations and extras folded with `fold`,
then 2-3 worked `examples` revealed a step at a time, and a three-line `summary`). Text is plain with $...$ TeX; an example's
`check` is recomputed by `verify_ds.py`, which also checks the shape and wording, and `lessons.test.mjs` renders all TeX with
KaTeX. A step's demo id is `site:<unit>/<item>` (the item's demo from `demos/*.tsx`, via `item-demos.tsx`) or
`<unit>/<item>:<name>`, exported as `demos[name]` from `lesson-demos/<unit>/<item>.tsx` and loaded lazily by
`lesson-demos/index.tsx`; one not written yet draws nothing. The list of demos still to write is kept outside the repo. `npm run ai-ds:lessons --
<unit|unit/item> ...` has Claude write one for each item with published problems, checks it, then Codex reviews it and what it
finds goes back to Claude, three rounds at most; only a lesson that passes is saved (with `reviewedAt`), the rest stay in
`.ai-ds-work/lesson-drafts.json`. The models are called through `scripts/lib/ai-ds-models.mjs`.

The pages are shared with computer science practice (`/cs`, `src/tools/cs/`; plan: `docs/plans/cs-practice.md`), the same kind of
book over the IPA exams (ITパスポート, 基本情報, 応用情報) and the J17-CS university curriculum: `src/lib/practice.ts` (types, the
loaders, banks, lessons, the noindex check) and `src/components/practice/` (top page with the exam filter, item page, quiz). A book
is its folder (catalog with a `PracticeBook`, `data/<unit>.json`, `lessons.json`, three thin route files), its routes in
`src/routes.ts`, its noindex check in `root.tsx` and `response-headers.server.ts`, and its names under `App.<book>`; what every book says is under
`App.practice`. `/cs` has its catalog (15 units, 84 items) but no problems or lessons yet.

## Linux practice

`/infra/linux` (`src/tools/infra/linux/`; plan: `docs/plans/linux-practice.md`) is another book on the same pages, over the published
scope of LinuC Level 1 Version 11.0, in Japanese and noindex like all of `/infra`. Its lessons and drills hold terminals
(`src/tools/infra/terminal.tsx`) on a practice shell written in plain TypeScript (`src/tools/infra/shell/`, loaded when a terminal
is opened): two imitated computers, Ubuntu 24.04 and AlmaLinux 9, that connect to nothing. Its commands print what the real ones do:
`src/tools/infra/cases/*.json` keep a real Ubuntu's output (`scripts/infra/compare.mjs --record`), and `npm test` compares. The
guides are `scripts/infra/commands.md` (a command), `write.md` and `review.md` (an item); `scripts/verify_infra.py` checks shape and
wording, `scripts/infra/verify.mjs [--real]` runs every command that the lessons, labs and problems show. Change a problem through
`scripts/infra/bank.py`, run both, and have it reviewed blind before it is published.

## Network practice

`/infra/network` (`src/tools/infra/network/`; plan: `docs/plans/network-practice.md`) covers the published CCNA 200-301 v2.0 topics.
The exam's name is a trademark: never put it, or Cisco's, in the title, address, lessons, labs or problems. Its labs run on a practice
network in plain TypeScript (`src/tools/infra/net/`: `Topology` in `device.ts`, engine in `net.ts`, IOS-style commands in `cli.ts`,
`config.ts` and `show.ts`): a device holds only its configuration, everything else is worked out from it at once.
`src/tools/infra/net/real.json` keeps what FRR and the Linux bridge made of the same networks (`scripts/infra/net/compare/`), and
`npm test` compares. Guides: `scripts/infra/net/write.md` and `review.md`; try commands with `scripts/infra/net/try.mjs`. After a change
to the simulator, a lesson, a lab or a problem run `scripts/verify_infra.py --book network` and `node scripts/infra/net/verify.mjs`;
change a problem through `scripts/infra/bank.py --book network`, and have it reviewed blind before it is published.

## Cloud practice

`/infra/cloud` (`src/tools/infra/cloud/`; plan: `docs/plans/cloud-practice.md`) teaches the cloud with AWS as the example, over the
published exam guides of AWS's entry-level certification (the first ten units) and its associate-level one for architects (the design units:
read the conditions, choose a design). AWS's marks may not be part of a product's name: keep them, and any exam's name,
out of the title and address, and exam names out of lessons, labs and problems. `exam/` has the full-length tests (`/infra/cloud/exam/clf`, `saa`):
65 problems drawn in the shares of the exam's areas. Their page, drawing and saved runs are shared with the containers book
(`src/tools/infra/exam/`: `page.tsx`, `exams.ts`, `progress.ts`); a book gives the exam's numbers and what is said of the real one. The paper's
name in the address redraws the same problems, so changing which are published changes the papers under way. Its labs (`lab/types.ts`, drawn by `lab/view.tsx`) are data: a
sorting game, or a small model with controls (`policy.ts` who may do what, `vpc.ts` what connects, `cost.ts` a bill, `capacity.ts` servers
against demand, `queue.ts` a queue between two services). Nothing reaches a real cloud, and prices are made up. Guides: `scripts/infra/cloud/write.md`, `review.md` and `facts.md`
(what changes often: support plans, free tier, renamed and closed services; look there first when a fact seems old). After a change run
`scripts/verify_infra.py --book cloud` and `node scripts/infra/cloud/verify.mjs`; change a problem through `scripts/infra/bank.py --book cloud`,
and have it reviewed blind before it is published.

## Containers practice

`/infra/containers` (`src/tools/infra/containers/`; plan: `docs/plans/containers-practice.md`) teaches containers and Kubernetes over the published scopes
of two exams: an entry-level one (areas k1-k4) and, in the units named 運用編, a hands-on one for administrators (a1-a5). It is being written:
items without problems show as not ready. `exam/` has the entry-level one's full-length test (`/infra/containers/exam/kcna`, 60 problems in 90
minutes, marked in per cent; made of `src/tools/infra/exam/`), which opens by itself once each area has enough published problems (`canDraw`).
It also has the hands-on one's timed test (`/infra/containers/exam/cka`, 16 tasks in 120 minutes, 100 points): `exam/tasks/<area>.json` holds the tasks, one
cluster each, marked in parts by what stands there when the learner leaves them; `exam/tasks.ts` says what a task is and how a paper is drawn (one task of each
slot; it opens once every slot has a published one). Check them with `verify.mjs --book containers exam` and `verify_infra.py --book containers exam`; a task is
published with `scripts/infra/containers/tasks.mjs` after somebody else has done it blind.
"Kubernetes" and the exams' names are the Linux Foundation's marks: keep them out of the title and address, and exam names out
of lessons, labs and problems. Its labs are the Linux book's terminals with `"cluster": true` (or `"nodes"`, `"bare"`, `"old"`: the nodes are computers to
`ssh` into), which puts `kubectl` and a small model of a cluster (`src/tools/infra/kube/`, one file per family of kinds, registered in `index.ts`; guide:
`scripts/infra/containers/model.md`) behind the practice computer; it was not compared with a real cluster. What it can do is listed in
`scripts/infra/containers/commands.md`. Try commands with `scripts/infra/try.mjs --cluster`. Guides: `scripts/infra/containers/write.md` and `review.md`. After a change run
`scripts/verify_infra.py --book containers` and `node scripts/infra/verify.mjs --book containers`; change a problem through
`scripts/infra/bank.py --book containers`, and have it reviewed blind before it is published.

## Workshops

「作って学ぶAI」: `/workshop` (`home.tsx`, the list: workshops that exist, then 課題2-8 as 準備中 from `WORKSHOPS_PLANNED`),
`/workshop/<id>` and `/workshop/<id>/<n>` (`src/tools/workshop/`): workshop-style lessons for adults who want to learn AI but
are not sure of their math. `/learn` has a 作って学ぶ section above the textbooks, one box per subject in the textbooks' card style (`entry.tsx`,
marked 試作中; AI open, 作って学ぶ統計 準備中, CS later). Shown names live in `catalog.ts`; don't call them ワークショップ
(in Japanese that reads as a scheduled event).
Each workshop builds one small AI in about five ten-minute sessions and teaches the math just before it is needed; the
textbooks (`/math`, `/ai-ds`) stay as they are. A session (`<id>.json`, Japanese, $...$ TeX; types in `catalog.ts`) is a
question, three steps (paragraphs, a guess to make before the demo, a demo from the workshop's lab, a quick check drawn by
`components/practice/lesson.tsx`'s `QuickCheck`), links to the textbook pages it leans on (those pages link back,
`links.tsx`), a three-line summary and a teaser. Progress is kept in this browser (`progress.ts`). Only 課題1「家賃を予測する」
(`rent.json`, data in `rent-math.ts`, demos in `rent-lab.tsx`) exists; `workshop.test.mjs` checks its shape, the textbook
links, the quick checks' answers against the data and every formula. Not in the app catalog: noindex (`paths.ts`). The same
shape is meant for computer science later.

## Math project

Math is organized unit → learning item → practice set, all in
`src/lib/math-catalog.ts` (names under `App.math.units.<unit>.items.<item>` in
`messages/*.json`). Pages:
- `/math` ("数学問題集" / "Math Practice" / "数学题库", `routes/math.tsx` + `components/math-unit-table.tsx`): two tabs
  (`components/math-home-header.tsx`, with "Continue" to the set last opened): Practice, this
  page, every unit folded by area, each linking to its page; a search or a filter (school
  year, Suken level, playability, name) shows the matching learning items instead. Units and
  items with published problems are highlighted, finished ones green.
- `/math/test` (`routes/math-tests.tsx`), the Tests tab, and `/math/test/<id>` (`routes/math-test.tsx`):
  a test per school year (10 problems), per Suken level (Japanese only; 7 from its years, 3 from
  those below) and per group of years ("summary-*", 20; "summary-all" takes 4 from each stage,
  elementary school to university, in order), all defined in `src/lib/math-test.ts`.
  Problems are drawn anew on each visit (`src/lib/math-test-draw.ts`: a different learning item
  each where possible, 40% basic, 40% standard, 20% advanced, easiest first); the result links
  each problem's item. Not saved, not indexed; a test is offered when its years have enough problems.
- `/math/test/placement` (`routes/math-placement.tsx`): the placement test, 15 problems whose school year
  goes up after a right answer and down after a wrong one (`src/lib/math-placement.ts`: 14 levels, small
  steps after each turn), then the highest level with more right than wrong answers. The page draws 8
  problems per level on each visit and picks from them as the learner answers.
- `/math/<unit>` (`routes/math-unit.tsx`): the unit and its learning items, each with a one-line summary.
- `/math/<unit>/<item>` (`routes/math-item.tsx`): the item and its practice sets
  (練習1, 2, ...) with a signed-in user's latest and best score, and the crumbs
  back to the unit. Top to bottom: what you learn (`description`), the two-layer lesson in the page's language when there
  is one (`src/data/lessons-v2/<locale>/<unit>.json`, loaded lazily per locale and unit by `src/lib/math-lessons-v2.server.ts`
  and drawn by the practice books' `components/practice/lesson.tsx` with math's figures (`renderFigure`) and demos
  (`components/math-lesson-demos/`: `<unit>/<item>:<name>` from `<unit>/<item>.tsx`, one not written yet draws nothing;
  `ai-ds:<id>` borrows an ai-ds demo, Japanese only); built by `node scripts/math-lessons-v2.mjs <ja> <en> <zh>` from the
  writers' merged files, which checks the translations' shape and puts the きっちり marks in one form per language;
  `tests/unit/math-lessons-v2.test.mjs` checks the output), otherwise the first lesson if the item has one
  (`src/data/item-lessons.json` via `src/lib/math-lessons.ts`: textbook sections of ja/en/zh prose with $...$ TeX and
  display formulas, then after the key points 2-3 worked examples (`value`, `factor` or `solve`) and common mistakes in
  the formula grammar, which `scripts/verify_lessons.py` checks with SymPy in `test:sympy`; an item with a lesson shows
  its examples instead of the one from its problems). `npm run math:lessons -- <unit|unit/item> ...` has Claude write
  them, checks the format (`scripts/lib/math-lesson-check.mjs`) and the math, then Codex reviews each
  (`scripts/math-prompts/_lesson*.md`; `MATH_LESSON_REVIEWERS=codex,opus` adds Claude Opus), sending what fails back to Claude;
  only a lesson that passed gets
  `reviewedAt`, and the page shows nothing else (`--review` reviews without writing, `--rewrite` writes again,
  `--figures` adds figures to lessons that have none, keeping the old lesson if the new one does not pass). A lesson can
  hold figures (`sections[].figures`, `examples[].figure`, each with a ja/en/zh caption): a `shape` from the quiz
  problems' drawings (`components/math-shape.tsx`, by the same `which` and numbers as a `figure` problem), or a `graph`
  (curves, points, a shaded region on a coordinate plane, `src/lib/math-lesson-graph.ts`, drawn by
  `components/math-lesson-figure.tsx`). `verify_lessons.py` checks with SymPy that a point lies on the curves it names
  and that an equation or coordinates written as a label are the curve's or point's own; the reviewer gets each
  figure in words (`reading`, `scripts/lib/math-lesson-check.mjs`), key points
  (`src/data/item-formulas.json`: per item 2-5 entries, a well-known formula as TeX,
  general forms preferred, and/or a note, each explained in ja/en/zh; written by an LLM
  with no verification beyond KaTeX rendering; `npm run math:formulas`, `-- --rewrite` rewrites
  only the explanations, in plain words for the item's school year, shown above each formula), a worked example (the item's easiest published problem, one with 1-4 steps
  first; without steps just the problem and its answer) and the practice sets. Texts (`summary`, `description` per item in
  `messages/*.json`) come from `npm run math:describe` (`--review` has Codex
  check them, `--fix` rewrites what it flagged); a test requires every item to have both. Old set URLs (`/math/<unit>/<set id>`) 301 to the new ones.
- `/math/<unit>/<item>/<set>` (`routes/math-quiz.tsx`): a five-problem,
  four-choice quiz (`components/math-set-quiz.tsx`), which links back to the
  item's sets and to the unit. A set without published problems shows "being prepared".

A unit's `kind` says what shape its problems have, and so which payload, checker
and display it uses (`components/math-questions.tsx`):
- `expression`: integer expressions and word problems (`src/lib/math-arith.ts`);
  arith, signed, addition, multiplication, division. A single operation on
  whole numbers (23 + 45, 624 - 358, 124 * 32, 756 / 28) is also drawn as its
  written column calculation (筆算, `lib/math-column.ts` + `components/math-column.tsx`)
  in the explanation and the worked example.
- `factorization`: (x + p)(x + q); `pythagoras`: integer-coordinate figures
  drawn by `math-figure.tsx`, labels and accessible descriptions calculated.
- `formula`: `FormulaPayload` (`src/lib/math-formula.ts`), a question and four
  choices in one small formula grammar (numbers, letters, `pi`, `i`, `sqrt`,
  `sin`/`cos`/`tan`, `abs`, `log(x, base)`, `exp`, `ln`, `C`/`P`, `sum(term, k, from, to)`,
  vectors and matrices as lists `[[1, 2], [3, 4]]` with `det`, `inv`, `rank`, `dot`, ...,
  and `lim`, `d`, `taylor`, `int2`, `oo` for calculus; `src/lib/math-formula.ts` lists them),
  of kind `calc`, `expand`, `transform`, `factor`, `solve`, `remainder`,
  `derivative`, `tangent`, `extremum`, `integral`, `area`, `term`, `series`,
  `radian`, `degree`, `recurrence`, `distribution`, `geometry`, `identity`,
  `inequality`, `induction`, `inference`, `region`, `graph`, `number`, `stat`,
  `function`, `rearrange`, `quadratic`, `triangle`, `eigenvector`, `ode`, `conic`,
  `divmod`, `classify`, `mvt`, `sets`, `logic`, `mapping`, `figure` or `statement` (the
  grammar comment there lists each kind's extra fields and variants). The page renders the TeX and the
  instruction line from those strings, and `scripts/verify_math.py` parses the
  same grammar to re-derive the answer, so what is shown is what was checked.
  A `calc` problem can be a word problem (`word`: prose and unit in ja/en/zh; `question` is the
  hidden expression that solves it). Logic problems use a small condition notation
  (`parseCondition` in `math-formula.ts`, `condition` in `verify_math.py`).
  Every problem carries `steps`, its worked solution as 1-6 lines of the same
  grammar (a chain "a = b = c", or "x = 2, x = -2"), shown under the answer;
  SymPy checks each line (`check_steps`). `npm run math:steps -- <unit>` has an
  LLM write and verify steps for problems that lack them.
  A `figure` problem draws a shape from the hidden numbers in `question` (`components/math-shape.tsx`:
  areas, volumes, angles, circles, similar triangles, a clock, ...) and asks for a length, area, angle or
  point; `scripts/math-figure-generate.mjs <unit> <item> <set>` makes these deterministically (no LLM), with
  the usual mistakes as wrong choices, and SymPy re-derives each answer. Elementary circle items use 3.14
  (a second number in `question`), middle school uses π.
  A `statement` problem (constructions, a missing step of a proof) is words only: `statement` holds the
  prompt, four options and the explanation in ja/en/zh, `question` is "0" and `choices` "1" to "4"; SymPy has
  nothing to re-derive, so its key is checked only by the blind review (`npm run math:generate` with a
  `text-*` rule, `math-prompts/_statement.md`).
  A `graph` problem draws its hidden `question` with `components/math-graph.tsx`
  (a curve, circle or shaded region) and asks the learner to read it (except `which: "vertex"`: the
  vertex is found from the equation by completing the square, so the equation is the question and the
  graph only appears in the explanation); the blind
  review is given the same readings as text (`graphReading` in math-pipeline.mjs).
A unit without a kind cannot hold problems yet. Only sets with a `rule` (a key in
`scripts/validate-math-<kind>.mjs`; expression uses `validate-math-arith.mjs`)
can hold problems; a new set of an existing kind needs its rule and prompt
(`scripts/math-prompts/<rule>.md`), a new unit also `src/data/math-<unit>.json`.

Problems live in D1's `math_problems` (unit, item, set_id, position, published,
answer_index, JSON `payload`, grade, tier, reviewed_at); attempts in
`math_attempts` (unit, item, set_id, answers). Scope and difficulty are kept
apart, so tests can be assembled as "these grades or items, so many of each tier":
- grade: the item's school year in Japan's curriculum
  (`src/lib/math-curriculum-jp.ts`: e1-e6, m1-m3, h-i/h-a/h-ii/h-b/h-iii/h-c,
  u1-u2), copied onto each problem on import. The catalog itself stays
  curriculum-neutral; an item that spans years is split. Shown on the item page.
  `docs/plans/math-curriculum-jp.md` lists every item by grade as a checklist
  against the Course of Study, with what each still needs before problems can be
  made (A-D). It is generated by `scripts/math-curriculum-doc.mjs`; `npm test`
  fails when it is stale.
- tier: difficulty within the item and grade, 1 basic, 2 standard, 3 advanced; shown on each quiz problem and, as counts per set, on the item page
  (`scripts/math-prompts/_tiers.md`), stored per problem in the bank. New problems
  get it from `math:generate -- ... --tier N` and the review checks it;
  `scripts/math-tier.mjs <unit>` has Codex judge problems made before tiers.
  Correct rates from `math_attempts` can recalibrate tiers once there are enough.
Coming-soon units' pages are noindex and excluded from publicPaths/the sitemap;
`src/lib/seo.ts` lists the public item pages of published units.

Problems are LLM-generated into `src/data/math-*.json` and never trusted as-is:
`npm run test:sympy` (`scripts/verify_math.py`) re-derives every unit's
answer with SymPy: each unit only converts a problem into its answer and four
choices, and one shared check requires exactly one matching choice. The Node
validators (`scripts/validate-math-*.mjs`, run by `npm test`)
enforce only each set's rules (ranges, exact division, coverage, duplicates);
they no longer check answer keys. Word problems' prose also gets a blind second-model review before they
are published. Problems start as `published: false` and are imported with
`npm run math:import:local|dev|prod` through `scripts/import-math.mjs`, which
runs the Node set-rule checks before upserting common columns and payloads
(answers are gated by CI's `test:sympy` on `main`, which every deploy needs); a set with no
published problems shows "being prepared". `docs/plans/math-units.md` is the unit roadmap and the verification
rules new units must follow; `docs/plans/problemset.md` is the larger plan it
refines (its vinext-specific sections are historical).

| 階層 | ID形式 | 例 |
| --- | --- | --- |
| 単元 | 英小文字 | `arith`, `signed`, `factorization` |
| 学習項目 | 単元内で一意の英小文字 | `order-of-operations` |
| 問題セット | 学習項目内の練習の番号 | `1`, `2` |
| 問題 | 単元+3桁の通し番号 | `arith-001` |

表示順はカタログ(`src/lib/math-catalog.ts`)の並びで決め、IDは変えない。問題IDはセットに依存しない。

問題の生成・検算・盲検レビューから公開までの操作は [問題を追加する手順](docs/plans/math-units.md#9-問題を追加する手順) を参照。
