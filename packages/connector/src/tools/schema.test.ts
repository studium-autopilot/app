import { describe, expect, it } from "vitest";
import { OPEN_TOOLS } from "../open/tools";
import { DECK_INSTRUCTIONS, INSTRUCTIONS, OPEN_INSTRUCTIONS } from "../text";
import { advertisedTools, PLAN_TOOLS, READING_TOOLS, TOOLS } from "./registry";

/**
 * Every agent pays for the tool list before it does anything (T3 Code pins its own the same way). The project's own budget of about
 * 1,000 bytes a tool, no client's limit (`_privat/Plan MCP for all users 2026-11-17.md:78`: 8 tools, 8,000 bytes); 9,000 with
 * `send_flashcards`, the ninth, which only a link whose app announced decks gets (`endpoint.test.ts`); every other link's stays within
 * the 8,000; 10,500 for the ten of a link whose app also applies Lernplan changes, about 1,050 a tool, each of its two new ones
 * within its own budget. The public endpoint's three keep the 9,000 they had.
 */
/** Some clients keep only the first 512 characters of a server's instructions. */
const MAX_INSTRUCTIONS_CHARS = 512;
const NAME = /^[a-z][a-z0-9_]{2,30}$/;
const FORBIDDEN = new Set(["$ref", "anyOf", "oneOf", "allOf", "default"]);

/** Every schema object below `value`, with its path. */
function schemas(value: unknown, path: string): { path: string; node: Record<string, unknown> }[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => schemas(item, `${path}[${i}]`));
  if (typeof value !== "object" || value === null) return [];
  const node = value as Record<string, unknown>;
  return [{ path, node }, ...Object.entries(node).flatMap(([key, inner]) => schemas(inner, `${path}.${key}`))];
}

const READING_NAMES = ["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa"];
const SURFACES = [
  {
    endpoint: "/mcp",
    label: "/mcp, a link whose app also applies Lernplan changes",
    cap: 10_500,
    list: PLAN_TOOLS,
    instructions: DECK_INSTRUCTIONS,
    names: [...READING_NAMES, "send_flashcards", "update_study_plan"],
  },
  { endpoint: "/mcp", label: "/mcp, a link whose app announced decks", cap: 9_000, list: TOOLS, instructions: DECK_INSTRUCTIONS, names: [...READING_NAMES, "send_flashcards"] },
  { endpoint: "/mcp", label: "/mcp, any other link", cap: 8_000, list: READING_TOOLS, instructions: INSTRUCTIONS, names: READING_NAMES },
  { endpoint: "/open/mcp", label: "/open/mcp", cap: 9_000, list: OPEN_TOOLS, instructions: OPEN_INSTRUCTIONS, names: ["timetable", "dates", "mensa"] },
];

describe.each(SURFACES)("the advertised tool list of $label", ({ list, instructions, names, endpoint, label, cap }) => {
  const tools = advertisedTools(list);

  it(`fits the budget of ${cap} bytes`, () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ tools })).length;
    console.log(`${label} tools/list: ${bytes} bytes for ${tools.length} tools`);
    expect(bytes).toBeLessThanOrEqual(cap);
  });

  it(`keeps the server's instructions within ${MAX_INSTRUCTIONS_CHARS} characters`, () => {
    expect(instructions.length).toBeLessThanOrEqual(MAX_INSTRUCTIONS_CHARS);
  });

  it("names every tool so Gemini's mcp_<server>_<tool> and Claude's 64 characters hold", () => {
    expect(tools.map((tool) => tool.name)).toEqual(names);
    for (const tool of tools) expect(tool.name).toMatch(NAME);
  });

  it("uses only flat schemas every client accepts: object roots, string enums, no $ref, unions or defaults", () => {
    for (const tool of tools) {
      for (const key of ["inputSchema", "outputSchema"] as const) {
        const root = tool[key] as Record<string, unknown>;
        expect(root.type, `${tool.name}.${key}`).toBe("object");
        for (const { path, node } of schemas(root, `${tool.name}.${key}`)) {
          for (const name of Object.keys(node)) {
            if (path.endsWith(".properties")) continue;
            expect(FORBIDDEN.has(name), `${path}.${name}`).toBe(false);
          }
          if (Array.isArray(node.enum)) expect(node.enum.every((value) => typeof value === "string"), `${path}.enum`).toBe(true);
        }
      }
    }
  });

  it("annotates every tool honestly: the reading ones read-only and idempotent, send_flashcards neither, update_study_plan destructive and idempotent; only mensa reaches the open world", () => {
    for (const tool of tools) {
      expect(tool.title).toEqual(expect.any(String));
      const sends = tool.name === "send_flashcards";
      const plans = tool.name === "update_study_plan";
      expect(tool.annotations, tool.name as string).toEqual({
        title: tool.title,
        readOnlyHint: !sends && !plans,
        destructiveHint: plans,
        idempotentHint: !sends,
        openWorldHint: tool.name === "mensa",
      });
    }
  });

  it("asks only for what a tool can't do without: send_flashcards' title and cards", () => {
    const required = tools.filter((tool) => "required" in (tool.inputSchema as object)).map((tool) => [tool.name, (tool.inputSchema as { required: string[] }).required]);
    expect(required).toEqual(names.includes("send_flashcards") ? [["send_flashcards", ["title", "cards"]]] : []);
  });

  it("keeps overview loaded in clients that defer tools, and only overview", () => {
    const loaded = tools.filter((tool) => tool._meta !== undefined);
    expect(loaded).toEqual(endpoint === "/mcp" ? [expect.objectContaining({ name: "overview", _meta: { "anthropic/alwaysLoad": true } })] : []);
  });
});

/** The plan link's two new tools, each within its own share of the 10,500 (U4 spec §1). */
const PLAN_BUDGETS: readonly (readonly [name: string, bytes: number])[] = [
  ["update_study_plan", 1_100],
  ["study_plan", 1_050],
];

describe("the plan link's own tools", () => {
  it.each(PLAN_BUDGETS)("keeps %s within %i bytes", (name, budget) => {
    const tool = advertisedTools(PLAN_TOOLS).find((one) => one.name === name);
    const bytes = new TextEncoder().encode(JSON.stringify(tool)).length;
    console.log(`plan link, ${name}: ${bytes} bytes`);
    expect(bytes).toBeLessThanOrEqual(budget);
  });
});
