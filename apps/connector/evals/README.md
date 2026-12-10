# Connector tool use (eval)

A model answers a student's question with the connector's tools, and the run checks what it called and what it answered. Use it
where a unit test can't help: whenever a change touches what an assistant sees or gets back, meaning the server's instructions,
a tool's or field's description, an error's message or hint, a result's shape or its `next`, or how an argument is read. Model
output varies from run to run, and a small change in wording can move it.

The model sees what a connected chat client shows it. The tool list, the instructions and every result come from this checkout's
own MCP handler (`world.ts`), never from a copy. Only the student is invented.

## Run

```sh
npm run eval -w apps/connector -- --model claude-haiku-5-5 --out evals/runs/haiku
npm run eval -w apps/connector -- --model claude-sonnet-5-5 --case module-mikro,next-week --out evals/runs/check
npm run eval -w apps/connector -- --model claude-haiku-5-5 --out evals/runs/after --baseline evals/runs/haiku/results.jsonl
npm run eval -w apps/connector -- --dry-run --case exams-semester   # the first request, no model call
```

- **Backend `claude-code` (default, `claudeCode.ts`):** Claude Code is the MCP client against the world's handler on a local
  port, so it lists the tools, calls them and passes their results to the model as it does for a student. It authenticates with
  `ANTHROPIC_API_KEY` only: from a Claude Code shell on the subscription pool, the pool's token is used, so a run counts against
  those subscriptions and bills nothing. The cost in the summary is Claude Code's list-price estimate.
- **Backend `api` (`--backend api`):** a manual tool loop on the Messages API (`agent.ts`). It bills the Console key in
  `ANTHROPIC_API_KEY`, and it always calls `https://api.anthropic.com`, whatever base URL the shell carries.
- Flags: `--case <ids>`, `--cases <file.ndjson>`, `--samples <n>` (default 2, and a 3rd when the first 2 disagree), `--effort
  low|medium|high`, `--concurrency <n>` (samples in flight, default 4), `--baseline <results.jsonl>`, `--dry-run`, `--regrade
  <results.jsonl>` (saved rows graded again with this checkout's cases and grader, no model call; a change to a world needs
  fresh samples).
- A run writes `results.jsonl` (one row per sample, its transcript) and `summary.md` to `--out`. `runs/` is ignored by git.
- A sample whose model call failed after its retries is an error: it is left out of every pass rate and listed in the summary.
- **What it costs**, measured at list prices: the 30 cases without the document tools, about 60 samples, about $0.06 on Haiku
  and $0.95 on Sonnet; the 14 `doc-*` cases at 4 samples each, about $0.07 on Haiku and $1.10 on Sonnet. On the subscription it
  bills nothing.

## Cases

Cases are JSON lines in `cases.ndjson`. `case.ts` documents every field and check (`EvalCase`, `Expect`, `CallPattern`), and
`readCases` rejects a malformed one by line; `grade.ts` says how a sample passes. The rules are T3 Code's (`pingdotgg/t3code`,
`evals/README.md`):

- **Add the case before the fix.** It must fail on the old text and pass on the new one. Prefer fixing the connector over loosening
  a case.
- **Run each case several times.** A case fails when half or more of its samples fail. Compare against a baseline on the same
  model, not against an absolute score. A single failed sample can be the model's: `english-answer` was answered in German in 1
  of 9 Sonnet samples and 0 of 8 Haiku ones, and `exams-semester` once gave an exam another row's date on Haiku, the data
  being right.
- **Read transcripts** before you trust a case, failing and passing ones: a regex can pass a wrong answer or fail a right one.
- **The numbers go in the commit:** each changed case's passes before → after on Haiku and Sonnet, the client's version and the
  samples per case. Results aren't kept here.

Regexes in `cases.ndjson` hold JSON-escaped backslashes. On the PC, write the file with an editor and not with a shell heredoc,
because Git Bash turns `\\` into `\`.

Most cases guard behaviour the current text already gets right, so they catch regressions rather than tell models apart. New `bad`
cases should come from the connector's log (each failed call's `error` code, `docs/connector.md` › MCP endpoints) and from
students' reports.

## Fidelity limits

- **One client, one prompt.** The system prompt stands in for a chat client's (`agent.ts` › `CLIENT_PROMPT` plus the server's
  instructions where Claude Code puts them). With a replaced system prompt Claude Code drops the server's instructions, so the
  prompt carries them itself. claude.ai, ChatGPT and other clients place them differently or cut them; their models aren't
  measured here.
- **Claude models only.** Students' assistants also run GPT and other models. A case that passes on Haiku may still fail there.
- **One turn.** There is no conversation history and no compaction, and the student never answers a question back.
- **Regex grading.** The final-answer checks look for dates, titles and words that mark what is unofficial. A right answer in
  other words can fail, and a wrong one that quotes the data can pass.
