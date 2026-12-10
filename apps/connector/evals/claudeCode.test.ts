import { describe, expect, it } from "vitest";
import { claudeArgs, readStream, SERVER } from "./claudeCode";
import type { EvalCase } from "./case";

const evalCase: EvalCase = { id: "x", kind: "control", source: "s", experience: "e", world: "plan", prompt: "Was steht morgen an?", expect: {}, maxSteps: 5 };

describe("claudeArgs", () => {
  it("runs bare, with the eval's prompt, no built-in tools and only the world's server", () => {
    const args = claudeArgs(evalCase, { model: "claude-haiku-5-5", effort: "low" }, "C:/tmp/mcp.json", "SYSTEM");
    const after = (flag: string) => args[args.indexOf(flag) + 1];
    expect(args[0]).toBe("--bare");
    expect(after("-p")).toBe("Was steht morgen an?");
    expect(after("--system-prompt")).toBe("SYSTEM");
    expect(after("--tools")).toBe("");
    expect(after("--mcp-config")).toBe("C:/tmp/mcp.json");
    expect(args).toContain("--strict-mcp-config");
    expect(after("--allowedTools")).toBe(`mcp__${SERVER}`);
    expect(after("--max-turns")).toBe("5");
    expect(after("--effort")).toBe("low");
  });
});

describe("readStream", () => {
  const assistant = (text: string, tool = `mcp__${SERVER}__dates`) =>
    JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text }, { type: "tool_use", name: tool, input: { days: 7 } }] } });
  const result = (subtype: string, text = "") =>
    JSON.stringify({ type: "result", subtype, result: text, num_turns: 3, total_cost_usd: 0.01, usage: { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 11, cache_creation_input_tokens: 13 } });

  it("reads the texts, the final answer, steps, usage and cost of a finished turn", () => {
    expect(readStream(["not json", assistant("Ich schaue nach."), assistant("Morgen fällt B180 aus."), result("success", "Morgen fällt B180 aus.")])).toEqual({
      texts: ["Ich schaue nach.", "Morgen fällt B180 aus."],
      finalText: "Morgen fällt B180 aus.",
      stop: "end_turn",
      steps: 3,
      usage: { input: 5, output: 7, cacheRead: 11, cacheWrite: 13 },
      cost: 0.01,
      missed: [],
    });
  });

  it("names the calls Claude Code answered itself: a tool's bare name, which never reaches the server", () => {
    expect(readStream([assistant("Ich lese.", "read_document"), result("success", "Fertig.")]).missed).toEqual([{ tool: "read_document", args: { days: 7 } }]);
  });

  it("gives no final answer when the turns ran out, and says when there was no result at all", () => {
    expect(readStream([result("error_max_turns", "partial")])).toMatchObject({ finalText: "", stop: "max_steps" });
    expect(readStream([assistant("…")]).stop).toBe("no result");
  });
});
