# Repository Guidelines

This repository is a pnpm workspace for the AI-Bucherstellung app. Use these notes to keep changes consistent and easy to review.

## Project Structure & Module Organization
- `apps/web`: Next.js app (App Router). Routes live in `apps/web/src/app`, API routes in `apps/web/src/app/api`, shared UI in `apps/web/src/components`, and static assets in `apps/web/public`.
- `packages/db`: Prisma schema in `packages/db/prisma/schema/schema.prisma` and the DB client in `packages/db/src`.
- `packages/env`: Runtime/env validation helpers in `packages/env/src`.
- `packages/config`: Shared TypeScript config.
- `local.db`: Local SQLite file used by `pnpm db:local`.

## Build, Test, and Development Commands
- `pnpm install`: install workspace dependencies.
- `pnpm dev`: run the web dev server (web app on `http://localhost:3001`).
- `pnpm dev:web`: run only the Next.js app.
- `pnpm build`: build all workspaces.
- `pnpm check-types`: run TypeScript checks across workspaces.
- `pnpm db:push` / `pnpm db:migrate` / `pnpm db:generate`: Prisma schema and client tasks.
- `pnpm db:studio`: open Prisma Studio.
- `pnpm db:local`: run local SQLite via Turso dev.

## Coding Style & Naming Conventions
Use TypeScript/TSX with ES modules and strict type checking. Follow the existing formatting in each file (double quotes, semicolons, and grouped imports are common). In `apps/web`, prefer the `@/*` path alias for local imports. Component files are `PascalCase.tsx`, while Next.js route files use `page.tsx` and `route.ts`.

## Testing Guidelines
Run `pnpm verify` with Node 24.14+ and pnpm 12.31.0 to build and type-check the workspace and run the unit and standalone integration tests. The integration suite uses a temporary database and a local provider fixture. It requires the Git CLI to clone and verify exported bundles. The app itself uses embedded Git.

For browser regressions, install Chromium once with `pnpm --filter web exec playwright install chromium` or set `CHROMIUM_PATH` to an installed executable. After the build, run `pnpm test:browser`. The Playwright tests launch an isolated server, use a temporary SQLite database and discard the browser profile.

After a production build, run `SCREENSHOTS_DIR=/tmp/forge-shots pnpm screenshots` for the desktop and mobile UI gallery. Use a dedicated output directory. The capture scripts use generated test books and a local AI fixture.

Run `pnpm test:security` for dependency security regressions (Node's built-in test runner). Run `pnpm audit` separately to check current advisories, including dependencies without published fixes.

Run `pnpm --filter web test:history` for the local chapter history tests (Node's built-in test runner, no additional dependencies). There are no coverage requirements. At minimum, run `pnpm check-types` and perform manual UI checks for the affected routes. If you add a test framework, include scripts and document it here.

## Commit & Pull Request Guidelines
Git history only shows "initial commit", so there is no established convention. Use concise, imperative commit messages (e.g., "Add book editor autosave"). PRs should include a short summary, testing notes, and screenshots for UI changes; call out any Prisma schema updates and include the migration steps.

## Security & Configuration Tips
Do not commit secrets; `.env` files are ignored. AI provider keys can be configured via the app settings screen or local env. Treat `apps/web/public/uploads` as user content; keep samples minimal.
