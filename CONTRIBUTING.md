# Contributing to Studium Autopilot

Thanks for your interest in contributing. All architecture rules, coding conventions, and safety invariants live in
[AGENTS.md](AGENTS.md) — please read it before opening a pull request.

## Local Setup & Checks

```sh
pnpm install --frozen-lockfile
pnpm test             # Vitest across all packages (`pnpm run test:cached` for Turborepo caching)
pnpm run typecheck    # Turborepo parallel incremental tsc across packages, app, and tools
pnpm run lint         # Turborepo + oxlint
pnpm run format:check # oxfmt check (`pnpm run format` writes)
```

To preview screens without a Mac or phone:

```sh
pnpm exec playwright install chromium   # once
node scripts/web-shot.mjs --build
```

## Pull Request Workflow

1. Create a topic branch from `origin/main` (one topic per PR).
2. Keep files focused (one concept per file, at most 300 non-blank/comment lines) and add colocated `*.test.ts` tests with invented/anonymised fixtures.
3. Ensure `pnpm test`, `pnpm run typecheck`, `pnpm run lint`, and `pnpm run format:check` all pass cleanly.
4. Open a pull request against `main` describing what changed and how it was proven. Checks run on every PR; comment `@coderabbitai review` once it is ready, and answer the findings. Changes land as one squashed commit.

## License of Contributions

The project is licensed under [AGPL-3.0-only](LICENSE). By opening a pull request you confirm that you may contribute the
code, license it under AGPL-3.0-only, and grant Philip Walter a perpetual, worldwide, non-exclusive, royalty-free and
irrevocable right to use, change, distribute and sublicense it under other terms too, including commercially and through app
stores, whose terms can conflict with the AGPL. You keep your copyright.

For security issues, please see [SECURITY.md](SECURITY.md) instead of opening a public issue.
