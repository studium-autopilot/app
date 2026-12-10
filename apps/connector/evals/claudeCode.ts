/**
 * One sample with Claude Code as the MCP client: `claude --bare -p` with the chat client's system prompt, no built-in tools and
 * only the world's server, which `serve.ts` puts on a local port. Claude Code lists the tools and passes the results to the model
 * itself, so this measures a real client; the calls come from the server's own record. A replaced system prompt loses the
 * server's instructions (Claude Code 2.1.331 answered "NONE" when asked for them), so the prompt carries them where Claude Code
 * otherwise puts them, as the API backend does.
 * A call of a name Claude Code doesn't have (the tool's bare name, where Claude Code lists `mcp__<server>__<tool>`) never reaches
 * the server; Claude Code answers it with an error itself, so it is read from the stream and recorded as a failed call.
 * `--bare` reads no CLAUDE.md, hooks, plugins or other MCP servers and authenticates only with ANTHROPIC_API_KEY: from a
 * Claude Code shell on the subscription pool, the pool's token is that key, so a run counts against the subscriptions.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { systemPrompt, type AgentOptions, type Sample } from "./agent";
import type { EvalCase } from "./case";
import { emptyUsage, type Usage } from "./cost";
import { serve } from "./serve";
import type { World } from "./world";

export const SERVER = "studium-autopilot";

/** Variables of the Claude Code session the eval runs from; a child that inherits them takes itself for a nested session. */
const SESSION_VARIABLES = /^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|CHILD_SESSION|SESSION_ID|MESSAGING_SOCKET|MESSAGING_TOKEN|CHILD_NOTES_DIR|SESSION_ATTENDED)|CLAUDE_PID)$/;

function childEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !SESSION_VARIABLES.test(name)));
  return { ...env, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN ?? "" };
}

export function claudeArgs(evalCase: EvalCase, options: AgentOptions, mcpConfig: string, system: string): string[] {
  return [
    "--bare",
    "-p",
    evalCase.prompt,
    "--model",
    options.model,
    "--system-prompt",
    system,
    "--tools",
    "",
    "--mcp-config",
    mcpConfig,
    "--strict-mcp-config",
    "--allowedTools",
    `mcp__${SERVER}`,
    "--max-turns",
    String(evalCase.maxSteps ?? 8),
    "--output-format",
    "stream-json",
    "--verbose",
    "--no-session-persistence",
    ...(options.effort ? ["--effort", options.effort] : []),
  ];
}

interface StreamEvent {
  type?: string;
  subtype?: string;
  result?: string;
  num_turns?: number;
  total_cost_usd?: number;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  message?: { content?: { type?: string; text?: string; name?: string; input?: unknown }[] };
}

/** A tool call that only Claude Code answered: a name that isn't one of the server's. */
export interface MissedCall {
  tool: string;
  args: unknown;
}

const PREFIX = `mcp__${SERVER}__`;

/** The assistant's texts, the final answer, the stop, the usage and the calls of names the server doesn't have, from Claude Code's stream-json lines. */
export function readStream(lines: readonly string[]): { texts: string[]; finalText: string; stop: string; steps: number; usage: Usage; cost: number; missed: MissedCall[] } {
  const texts: string[] = [];
  const missed: MissedCall[] = [];
  let last: StreamEvent | null = null;
  for (const line of lines) {
    let event: StreamEvent;
    try {
      event = JSON.parse(line) as StreamEvent;
    } catch {
      continue;
    }
    if (event.type === "assistant") {
      const text = (event.message?.content ?? []).filter((block) => block.type === "text").map((block) => block.text ?? "").join("\n").trim();
      if (text) texts.push(text);
      for (const block of event.message?.content ?? []) {
        if (block.type === "tool_use" && !(block.name ?? "").startsWith(PREFIX)) missed.push({ tool: block.name ?? "", args: block.input ?? {} });
      }
    }
    if (event.type === "result") last = event;
  }
  if (!last) return { texts, finalText: "", stop: "no result", steps: 0, usage: emptyUsage(), cost: 0, missed };
  const stop = last.subtype === "success" ? "end_turn" : last.subtype === "error_max_turns" ? "max_steps" : String(last.subtype);
  const usage = last.usage ?? {};
  return {
    texts,
    finalText: stop === "end_turn" ? (last.result ?? "").trim() : "",
    stop,
    steps: last.num_turns ?? 0,
    usage: { input: usage.input_tokens ?? 0, output: usage.output_tokens ?? 0, cacheRead: usage.cache_read_input_tokens ?? 0, cacheWrite: usage.cache_creation_input_tokens ?? 0 },
    cost: last.total_cost_usd ?? 0,
    missed,
  };
}

function run(args: string[], cwd: string, timeoutMs: number): Promise<{ lines: string[]; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    const child = spawn(process.env.EVAL_CLAUDE ?? "claude", args, { cwd, env: childEnv(), stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString("utf8")));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ lines: out.split(/\r?\n/), stderr, code });
    });
  });
}

export async function runSampleClaudeCode(evalCase: EvalCase, world: World, options: AgentOptions): Promise<Sample & { cost: number }> {
  const served = await serve(world.handle);
  // An empty folder: no project files, and nothing of the student's for Claude Code to find.
  const dir = mkdtempSync(join(tmpdir(), "sa-eval-"));
  try {
    const mcpConfig = join(dir, "mcp.json");
    writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { [SERVER]: { type: "http", url: served.url, headers: { Authorization: "Bearer test" } } } }));
    const result = await run(claudeArgs(evalCase, options, mcpConfig, systemPrompt(world)), dir, 10 * 60_000);
    const read = readStream(result.lines);
    if (read.stop === "no result") throw new Error(`claude exited ${result.code}: ${result.stderr.slice(0, 500)}`);
    const { missed, ...rest } = read;
    const refused = missed.map(({ tool, args }) => ({ tool, args, isError: true, refused: true, text: `No such tool available: ${tool} (Claude Code lists the server's as ${PREFIX}…)` }));
    return { ...rest, calls: [...served.calls, ...refused] };
  } finally {
    await served.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
