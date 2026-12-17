# PAIBOT.app

The app uses React Router Framework Mode with SSR on Cloudflare Workers.
Read `README.md` and `docs/plans/react-router-cutover.md` before changing deployment configuration.

- Source: `src/`; translations: `messages/`; static assets: `public/`.
- Routes: `src/routes.ts`. Public SEO pages also belong in `src/lib/seo.ts`.
- Runtime environment imports (`cloudflare:workers`) must stay server-only.
- Never print or commit `.env*`, `.void/`, `void.lock.json`, generated builds, or credentials.
- Terraform owns infrastructure; `void.config.ts` (Void) owns Worker code, bindings and routes, with every resource ID given.
- Run `npm run typecheck`, `npm run build`, `npm run e2e -- environments` for routing/server changes.
- Tests live in `tests/` and next to each tool: `npm test` runs every `tests/unit/*.test.mjs` and `src/tools/*/*.test.mjs` (no build, server or browser; a new file joins automatically). `npm run e2e -- <name>` runs `tests/e2e/<name>.mjs` (build, preview, Clerk keys or local D1; see README). `scripts/` is tooling only.
- A tool is a folder `src/tools/<slug>/` (route, components, logic, `*.test.mjs`, `e2e.mjs` flow) plus its catalog entry, icon and messages; see CLAUDE.md "Adding a tool". `e2e -- catalog` covers every published tool with no test code. `CHECK_TOOLS=slug,slug` limits `catalog`/`tools` to some tools.
- Work in a worktree (`git worktree add ../worktrees/<branch>` from `app/`); leave the `app/` checkout on `main` and untouched.
- Use a separate port for verification. Do not stop another person's dev server.
- Merging to `main` deploys to dev (`paibot-app-dev`) only. Production gets the same commit after approval on the `production-approval` environment, every time (`scripts/lib/release-gate.mjs`); the approval names a migration or a pull request labelled `hold-release`. Pull requests from this repository get a branch preview on `paibot-app-dev` with dev's database (`scripts/branch-preview.mjs`); previews never migrate and never touch production. Do not merge what is not ready for dev. Keep rollback support for old vinext release refs.
