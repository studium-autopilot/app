/**
 * One sample: a model answers the student's question with the world's tools, as a chat client connected to the connector would.
 * The system prompt stands in for a chat client's (date and the server's instructions, as Claude Code and claude.ai place them);
 * the tools, their descriptions and every result are the connector's own. A manual tool loop, so each call is recorded as sent.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { EvalCase } from "./case";
import { addUsage, emptyUsage, type Usage } from "./cost";
import type { RecordedCall, Transcript } from "./grade";
import type { World } from "./world";

export interface AgentOptions {
  model: string;
  effort?: "low" | "medium" | "high";
}

export interface Sample extends Transcript {
  usage: Usage;
  steps: number;
  /** The assistant's text blocks in order, for reading a transcript. */
  texts: string[];
}

/** The chat client's own part of the system prompt: fixed, so the prefix caches across samples. */
export const CLIENT_PROMPT = [
  "You are Claude, an AI assistant made by Anthropic, in a chat with a university student.",
  "The current date is Monday, 16 November 2026; it is 14:02 in Europe/Berlin.",
  "The student has connected the integration Studium Autopilot (their study app); its tools are available to you.",
].join("\n");

/** The whole system prompt for the API: the client's part and the server's instructions, where Claude Code puts them. */
export function systemPrompt(world: World): string {
  return [
    CLIENT_PROMPT,
    "",
    "# MCP Server Instructions",
    "",
    "## studium-autopilot",
    world.instructions,
  ].join("\n");
}

export const toolsOf = (world: World): Anthropic.Tool[] =>
  world.tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.inputSchema as Anthropic.Tool.InputSchema }));

const usageOf = (usage: Anthropic.Usage): Usage => ({
  input: usage.input_tokens,
  output: usage.output_tokens,
  cacheRead: usage.cache_read_input_tokens ?? 0,
  cacheWrite: usage.cache_creation_input_tokens ?? 0,
});

const textOf = (content: readonly Anthropic.ContentBlock[]) =>
  content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

/** The request body of a sample's first step, for `--dry-run`. */
export function firstRequest(evalCase: EvalCase, world: World, options: AgentOptions): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: options.model,
    max_tokens: 16_000,
    system: systemPrompt(world),
    tools: toolsOf(world),
    messages: [{ role: "user", content: evalCase.prompt }],
    cache_control: { type: "ephemeral" },
    ...(options.effort ? { output_config: { effort: options.effort } } : {}),
  };
}

export async function runSample(client: Anthropic, evalCase: EvalCase, world: World, options: AgentOptions): Promise<Sample> {
  const base = firstRequest(evalCase, world, options);
  const messages: Anthropic.MessageParam[] = [...base.messages];
  const calls: RecordedCall[] = [];
  const texts: string[] = [];
  let usage = emptyUsage();
  const maxSteps = evalCase.maxSteps ?? 8;
  for (let step = 1; step <= maxSteps; step++) {
    const response = await client.messages.create({ ...base, messages });
    usage = addUsage(usage, usageOf(response.usage));
    const text = textOf(response.content);
    if (text) texts.push(text);
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason !== "tool_use") {
      const stop = response.stop_reason === "end_turn" ? "end_turn" : String(response.stop_reason);
      return { calls, finalText: stop === "end_turn" ? text : "", stop, usage, steps: step, texts };
    }
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const result = await world.call(block.name, block.input);
      const resultText = result.content.map((part) => part.text).join("\n");
      calls.push({ tool: block.name, args: block.input, isError: result.isError === true, text: resultText });
      results.push({ type: "tool_result", tool_use_id: block.id, content: resultText, ...(result.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
  }
  return { calls, finalText: "", stop: "max_steps", usage, steps: maxSteps, texts };
}
