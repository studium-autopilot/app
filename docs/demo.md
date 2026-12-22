# Demo mode (`packages/demo`)

Runs the app without a real university login (App Review, simulator screenshots, web harness, tests) against an in-memory fake university. Nothing leaves the device except update checks, "Fehlt etwas?", and (if linked) invented demo study data to the AI connector (deleted on leaving demo).

## Turning it on
- **User name `demo`** (any password) in Uni-Login — App Review's demo account. Allowed only with no real login or user data; otherwise rejected. Leaving via "Demo beenden" or sign-out wipes demo data, files, and Keychain entries and returns to onboarding.

## Web-Harness Variants & Scenarios
What each holds: `scripts/web-shot.mjs`.
- **Worst case** (`--demo worst`), **Edge case** (`--demo edge`), **Real size** (`--demo large`), **Finished study** (`--demo done`).
- **Scenarios:** `--central`, `--mensa`, `--mail`, `--assistant-reminder`.

## Rules
- All data is invented (no real names, matriculation numbers, grades, or course passwords; `example.org` mail).
- Deterministic PDFs/ZIPs (no timestamps, stable SHA-256).
