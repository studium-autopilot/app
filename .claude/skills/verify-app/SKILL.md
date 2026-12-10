---
name: verify-app
description: Use when you must prove or check a change to the Studium Autopilot app's screens or behaviour (before reporting it done, reviewing it or landing it); the verification map names the features a diff touches and the web-harness commands on the PC that prove them, with the Mac simulator only for what is native.
---

# Verify the app

1. Read [`features/README.md`](./features/README.md): harnesses, baseline preconditions, driving conventions.
2. List the changed paths, committed or not, after `git fetch origin`: `git diff --name-only $(git merge-base origin/main HEAD)`,
   plus new files from `git ls-files --others --exclude-standard` (`git diff origin/main...HEAD` alone misses everything not
   committed yet). Look each up in [`features/touch.md`](./features/touch.md) (grep it for the file name and each parent
   directory) and read the feature file of every area it names.
3. Web first, on the PC: `node scripts/web-shot.mjs --build` once, then each picked file's web commands; check the deciding line
   in `.txt` / `.aria.txt`. `unit` sub-features: their `npx vitest run` commands. A changed screen also needs the same command on
   origin/main for the before, in a worktree of its own after `npm ci` and `--build` there. Before landing a change to a screen
   or its behaviour, run the journey suite on that export: `npm run journeys` (`scripts/README.md` › Journey suite), every
   journey `ok`. A journey that fails because the change meant it to (a line reworded, a flow changed) gets updated in
   `scripts/journeys.mjs` in the same commit, its new lines checked in the run's `artifacts/web/journeys-…/<id>/`; any other
   failure is a regression to fix before landing, or to report with the journey's line and `log.txt` when it isn't yours.
4. Mac (`scripts/mac-sim-run.sh`) only for what the files mark Mac and the web could not show. When the Mac sleeps, the same runs
   go to a GitHub macOS runner (`.github/workflows/sim-shots.yml`), without asking while the month's runs stay inside the free
   Actions allowance (AGENTS.md › Git).
5. Report per the README's "Proof and skip reporting": per sub-feature ID the harness, command, artifact and deciding line; what
   no harness reaches as not verified, with the reason; the journey suite's last line.

The map says what is true now. The runs and measurements behind its lines before they were slimmed are in git:
`git show 2090bca2:.claude/skills/verify-app/features/<area>.md`. When you change the map, cite code as `path#symbol` and run
`node scripts/check-feature-map.mjs` (part of `npm run lint`); it checks the journey suite's manifest against the map too, so a
sub-feature renamed or dropped there is renamed or dropped in a journey's `covers`.
