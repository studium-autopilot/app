# Connector tool use (eval)

Runs Claude Code (`claude --bare -p`) as an MCP client against this checkout's real MCP handler (`world.ts`) on invented demo data (`cases.ndjson`). Use when changing server instructions, tool descriptions, error hints, or result shapes.

```sh
pnpm --filter @studium-autopilot/connector-worker run eval -- --model claude-haiku-5-5 --out evals/runs/haiku
pnpm --filter @studium-autopilot/connector-worker run eval -- --model claude-sonnet-5-5 --case module-mikro --out evals/runs/check
pnpm --filter @studium-autopilot/connector-worker run eval -- --model claude-haiku-5-5 --out evals/runs/after --baseline evals/runs/haiku/results.jsonl
```

Flags: `--case <ids>`, `--cases <file.ndjson>`, `--samples <n>` (default 2, 3rd on disagreement), `--effort low|medium|high`, `--concurrency <n>`, `--baseline <results.jsonl>`, `--regrade <results.jsonl>`. Outputs `results.jsonl` and `summary.md` under `--out` (`runs/` is gitignored). The `files` and `filesSilent` worlds allow Claude Code's built-in `Read` tool so the model can inspect the PDF that `get_document` returns.
