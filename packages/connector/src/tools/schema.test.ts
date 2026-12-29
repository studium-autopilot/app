/** Advertised tool list budget, flat schema rules, annotations and required fields. */
import { describe, expect, it } from "vitest";
import { OPEN_TOOLS } from "../open/tools";
import { DECK_INSTRUCTIONS, INSTRUCTIONS, OPEN_INSTRUCTIONS } from "../text";
import { CARD_INSTRUCTIONS } from "../cards/cardText";
import { PAGE_INSTRUCTIONS } from "../boards/boardText";
import { advertisedTools, CARD_TOOLS, PAGE_TOOLS, PLAN_TOOLS, READING_TOOLS, TOOLS } from "./registry";

/** What every client keeps of the instructions; what a tier adds comes after it. */
const MAX_INSTRUCTIONS_CHARS = 512;
const NAME = /^[a-z][a-z0-9_]{2,30}$/;
const FORBIDDEN = new Set(["$ref", "anyOf", "oneOf", "allOf", "default"]);

function schemas(value: unknown, path: string): { path: string; node: Record<string, unknown> }[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => schemas(item, `${path}[${i}]`));
  if (typeof value !== "object" || value === null) return [];
  const node = value as Record<string, unknown>;
  return [{ path, node }, ...Object.entries(node).flatMap(([key, inner]) => schemas(inner, `${path}.${key}`))];
}

const READING = ["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa"];
const SURFACES = [
  {
    endpoint: "/mcp",
    // `save_page` carries the whole guide to a page's format.
    cap: 23_000,
    list: PAGE_TOOLS,
    instructions: DECK_INSTRUCTIONS,
    names: [
      ...READING,
      "send_flashcards",
      "update_study_plan",
      "delete_flashcards",
      "flashcards",
      "update_flashcards",
      "pages",
      "save_page",
      "add_page_entries",
    ],
  },
  {
    endpoint: "/mcp",
    cap: 15_000,
    list: CARD_TOOLS,
    instructions: DECK_INSTRUCTIONS,
    names: [...READING, "send_flashcards", "update_study_plan", "delete_flashcards", "flashcards", "update_flashcards"],
  },
  {
    endpoint: "/mcp",
    cap: 10_500,
    list: PLAN_TOOLS,
    instructions: DECK_INSTRUCTIONS,
    names: [...READING, "send_flashcards", "update_study_plan"],
  },
  {
    endpoint: "/mcp",
    cap: 9_000,
    list: TOOLS,
    instructions: DECK_INSTRUCTIONS,
    names: [...READING, "send_flashcards"],
  },
  { endpoint: "/mcp", cap: 8_000, list: READING_TOOLS, instructions: INSTRUCTIONS, names: READING },
  {
    endpoint: "/open/mcp",
    cap: 9_000,
    list: OPEN_TOOLS,
    instructions: OPEN_INSTRUCTIONS,
    names: ["timetable", "dates", "mensa"],
  },
];

describe.each(SURFACES)("advertised tools ($endpoint, cap $cap)", ({ list, instructions, names, endpoint, cap }) => {
  const tools = advertisedTools(list);

  it("fits byte/instruction budgets, uses flat schemas, honest annotations and alwaysLoad on overview only", () => {
    expect(new TextEncoder().encode(JSON.stringify({ tools })).length).toBeLessThanOrEqual(cap);
    expect(instructions.length).toBeLessThanOrEqual(MAX_INSTRUCTIONS_CHARS);
    expect(tools.map((t) => t.name)).toEqual(names);
    for (const tool of tools) {
      expect(tool.name).toMatch(NAME);
      for (const key of ["inputSchema", "outputSchema"] as const) {
        const root = tool[key] as Record<string, unknown>;
        expect(root.type).toBe("object");
        for (const { path, node } of schemas(root, `${tool.name}.${key}`)) {
          if (!path.endsWith(".properties"))
            for (const k of Object.keys(node)) expect(FORBIDDEN.has(k), `${path}.${k}`).toBe(false);
          if (Array.isArray(node.enum)) expect(node.enum.every((v) => typeof v === "string")).toBe(true);
        }
      }
      const sends = tool.name === "send_flashcards";
      const adds = sends || tool.name === "add_page_entries";
      const changes = ["update_study_plan", "delete_flashcards", "update_flashcards", "save_page"].includes(
        tool.name as string,
      );
      expect(tool.annotations).toEqual({
        title: tool.title,
        readOnlyHint: !adds && !changes,
        destructiveHint: changes,
        idempotentHint: !adds,
        openWorldHint: tool.name === "mensa",
      });
    }
    const loaded = tools.filter((t) => t._meta !== undefined);
    expect(loaded).toEqual(
      endpoint === "/mcp"
        ? [expect.objectContaining({ name: "overview", _meta: { "anthropic/alwaysLoad": true } })]
        : [],
    );
  });
});

it("keeps the tiers' own sentences short, after the instructions every client keeps", () => {
  expect(PAGE_INSTRUCTIONS.length).toBeLessThanOrEqual(200);
  expect(DECK_INSTRUCTIONS.length + CARD_INSTRUCTIONS.length).toBeLessThanOrEqual(MAX_INSTRUCTIONS_CHARS + 200);
});
