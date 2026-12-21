/** Runs one eval sample using `claude --bare -p` as the real MCP client. */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EvalCase, WorldName } from "./case";
import type { RecordedCall } from "./grade";
import { serve } from "./serve";
import type { World } from "./world";

export interface AgentOptions {
  model: string;
  effort?: "low" | "medium" | "high";
}

export interface Sample {
  calls: RecordedCall[];
  texts: string[];
  finalText: string;
  stop: string;
  steps: number;
  cost: number;
}

const SERVER = "studium-autopilot";
const PREFIX = `mcp__${SERVER}__`;
/** Claude Code saves a PDF tool result to disk and reads it with Read; `files` worlds allow Read so the model sees figures. */
const BUILT_IN: Partial<Record<WorldName, readonly string[]>> = { files: ["Read"], filesSilent: ["Read"] };
const SESSION_VARS =
  /^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|CHILD_SESSION|SESSION_ID|MESSAGING_SOCKET|MESSAGING_TOKEN|CHILD_NOTES_DIR|SESSION_ATTENDED)|CLAUDE_PID)$/;

const systemPrompt = (world: World) =>
  `You are a helpful AI assistant connected to the student's Studium Autopilot connector.\n\nMCP server "${SERVER}" instructions:\n${world.instructions}`;

function childEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !SESSION_VARS.test(name)));
  return { ...env, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN ?? "" };
}

interface StreamEvent {
  type?: string;
  subtype?: string;
  result?: string;
  num_turns?: number;
  total_cost_usd?: number;
  message?: { content?: { type?: string; text?: string; name?: string; input?: unknown }[] };
}

function readStream(lines: readonly string[], builtIn: readonly string[] = []) {
  const texts: string[] = [];
  const missed: { tool: string; args: unknown }[] = [];
  let last: StreamEvent | null = null;
  for (const line of lines) {
    let event: StreamEvent;
    try {
      event = JSON.parse(line) as StreamEvent;
    } catch {
      continue;
    }
    if (event.type === "assistant") {
      const text = (event.message?.content ?? [])
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("\n")
        .trim();
      if (text) texts.push(text);
      for (const b of event.message?.content ?? []) {
        const name = b.name ?? "";
        if (b.type === "tool_use" && !name.startsWith(PREFIX) && !builtIn.includes(name))
          missed.push({ tool: name, args: b.input ?? {} });
      }
    }
    if (event.type === "result") last = event;
  }
  if (!last) return { texts, finalText: "", stop: "no result", steps: 0, cost: 0, missed };
  const stop =
    last.subtype === "success" ? "end_turn" : last.subtype === "error_max_turns" ? "max_steps" : String(last.subtype);
  return {
    texts,
    finalText: stop === "end_turn" ? (last.result ?? "").trim() : "",
    stop,
    steps: last.num_turns ?? 0,
    cost: last.total_cost_usd ?? 0,
    missed,
  };
}

function run(args: string[], cwd: string): Promise<{ lines: string[]; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    const child = spawn(process.env.EVAL_CLAUDE ?? "claude", args, {
      cwd,
      env: childEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString("utf8")));
    const timer = setTimeout(() => child.kill(), 10 * 60_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ lines: out.split(/\r?\n/), stderr, code });
    });
  });
}

export async function runSampleClaudeCode(evalCase: EvalCase, world: World, options: AgentOptions): Promise<Sample> {
  const served = await serve(world.handle);
  const dir = mkdtempSync(join(tmpdir(), "sa-eval-"));
  try {
    const mcpConfig = join(dir, "mcp.json");
    writeFileSync(
      mcpConfig,
      JSON.stringify({
        mcpServers: { [SERVER]: { type: "http", url: served.url, headers: { Authorization: "Bearer test" } } },
      }),
    );
    const builtIn = BUILT_IN[evalCase.world] ?? [];
    const args = [
      "--bare",
      "-p",
      evalCase.prompt,
      "--model",
      options.model,
      "--system-prompt",
      systemPrompt(world),
      "--tools",
      builtIn.join(","),
      "--mcp-config",
      mcpConfig,
      "--strict-mcp-config",
      "--allowedTools",
      [`mcp__${SERVER}`, ...builtIn].join(","),
      "--max-turns",
      String(evalCase.maxSteps ?? 8),
      "--output-format",
      "stream-json",
      "--verbose",
      "--no-session-persistence",
      ...(options.effort ? ["--effort", options.effort] : []),
    ];
    const result = await run(args, dir);
    const read = readStream(result.lines, builtIn);
    if (read.stop === "no result") throw new Error(`claude exited ${result.code}: ${result.stderr.slice(0, 500)}`);
    const { missed, ...rest } = read;
    const refused = missed.map(({ tool, args: a }) => ({
      tool,
      args: a,
      isError: true,
      refused: true,
      text: `No such tool: ${tool}`,
    }));
    return { ...rest, calls: [...served.calls, ...refused] };
  } finally {
    await served.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
