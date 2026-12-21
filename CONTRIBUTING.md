# Contributing to Studium Autopilot

Thanks for your interest in contributing. All architecture rules, coding conventions, and safety invariants live in
[AGENTS.md](AGENTS.md) — please read it before opening a pull request.

## Local Setup & Checks

```sh
npm ci
npm test            # Vitest across all packages
npm run typecheck   # tsc -b for packages, app, and tools
npm run lint        # ESLint
```

To preview screens without a Mac or phone:

```sh
npx playwright install chromium   # once
node scripts/web-shot.mjs --build
```

## Pull Request Workflow

1. Create a topic branch from `origin/main` (one topic per PR).
2. Keep files focused (one concept per file, at most 300 non-blank/comment lines) and add colocated `*.test.ts` tests with invented/anonymised fixtures.
3. Ensure `npm test`, `npm run typecheck`, and `npm run lint` all pass cleanly.
4. Open a pull request against `main` describing what changed and how it was proven. Checks and automated CodeRabbit review run on every PR; changes land as one squashed commit.

For security issues, please see [SECURITY.md](SECURITY.md) instead of opening a public issue.
