/**
 * `study_plan`'s flashcard decks with their statistics: how a deck reads, the module filter, a snapshot from an app before deck
 * statistics, cleaned deck names, and 150 decks cut between modules under the byte cap with a `next` that repeats nothing.
 */
import { parseAgentSnapshot, type AgentDeck, type AgentDeckStats, type AgentSnapshot } from "@studium-autopilot/core";
import Ajv from "ajv";
import { beforeAll, describe, expect, it } from "vitest";
import { callTool, demoSnapshotAt, recordOf, testHandler, withAppParts, type ToolCall } from "../testing";
import { MAX_RESULT_BYTES, utf8Length } from "./result";
import { studyPlan } from "./studyPlan";

const validate = new Ajv({ strict: true, allErrors: true }).compile(studyPlan.outputSchema);

const char = (code: number) => String.fromCodePoint(code);

const stats = (overrides: Partial<AgentDeckStats> = {}): AgentDeckStats => ({
  cards: { new: 12, learning: 2, young: 30, mature: 41, suspended: 1, paused: 0 },
  ratings: { days7: { total: 64, correct: 55 }, days30: { total: 230, correct: 198 } },
  recall: { total: 150, correct: 134 },
  leeches: 2,
  lastDay: "2026-11-15",
  ...overrides,
});

/** Invented decks: one per kind the tool writes differently. */
const DECKS: readonly AgentDeck[] = [
  { name: "Testdeck S100", module: "S100", due: 7, stats: stats() },
  {
    name: "Testdeck B180",
    module: "B180",
    due: 0,
    paused: true,
    stats: stats({
      cards: { new: 0, learning: 0, young: 0, mature: 0, suspended: 0, paused: 18 },
      ratings: { days7: { total: 0, correct: 0 }, days30: { total: 0, correct: 0 } },
      recall: { total: 0, correct: 0 },
      leeches: 0,
      lastDay: "2026-10-02",
    }),
  },
  {
    name: "Testvokabeln",
    due: 3,
    stats: stats({ cards: { new: 20, learning: 0, young: 0, mature: 0, suspended: 0, paused: 0 }, ratings: { days7: { total: 0, correct: 0 }, days30: { total: 0, correct: 0 } }, recall: { total: 0, correct: 0 }, leeches: 0, lastDay: undefined }),
  },
];

const withDecks = (snapshot: AgentSnapshot, decks: readonly AgentDeck[]): AgentSnapshot => ({
  ...snapshot,
  cards: { due: { new: 23, review: 6, learning: 1 }, decks },
});

async function studyPlanOn(snapshot: AgentSnapshot) {
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
  return (args: Record<string, unknown> = {}): Promise<ToolCall> => callTool(handle, "study_plan", args);
}

type Row = Record<string, unknown> & { name: string; module?: string };
const decksOf = (result: ToolCall) => (result.structuredContent?.cards as { decks: Row[] }).decks;

let base: AgentSnapshot;
beforeAll(async () => {
  base = withAppParts(await demoSnapshotAt());
});

describe("study_plan's decks", () => {
  it("each with its cards by state, ratings of 7 and 30 days, recall, leeches and last learning day", async () => {
    const call = await studyPlanOn(withDecks(base, DECKS));
    const result = await call();
    await expect(`${JSON.stringify(result.structuredContent, null, 2)}\n`).toMatchFileSnapshot("golden/study_plan-deck-stats.json");
    expect(validate(result.structuredContent), JSON.stringify(validate.errors)).toBe(true);
    const [s100, b180, vocabulary] = decksOf(result);
    expect(s100).toEqual({
      name: "Testdeck S100",
      module: "S100",
      due: 7,
      cards: { new: 12, learning: 2, young: 30, mature: 41, suspended: 1 },
      ratings_7_days: { total: 64, correct: 55 },
      ratings_30_days: { total: 230, correct: 198 },
      recall_30_days: { total: 150, correct: 134 },
      leeches: 2,
      last_learned: "2026-11-15",
    });
    expect(b180).toMatchObject({ module: "B180", paused: true, due: 0, cards: { paused: 18 } });
    // A deck without module is listed without one; one never learned says 0 of 0.
    expect(vocabulary).not.toHaveProperty("module");
    expect(vocabulary).toMatchObject({ cards: { new: 20 }, ratings_7_days: { total: 0, correct: 0 }, recall_30_days: { total: 0, correct: 0 } });
    expect(vocabulary).not.toHaveProperty("last_learned");
  });

  it("are filtered by module, and a deck without module is left out of a filtered answer", async () => {
    const call = await studyPlanOn(withDecks(base, DECKS));
    expect(decksOf(await call({ module: "S100" })).map((deck) => deck.name)).toEqual(["Testdeck S100"]);
    expect(decksOf(await call({ module: "B180, S100" })).map((deck) => deck.name)).toEqual(["Testdeck S100", "Testdeck B180"]);
  });

  it("answer as before for a snapshot from an app before deck statistics, which still parses", async () => {
    const old = JSON.parse(JSON.stringify(base)) as AgentSnapshot;
    expect(old.cards?.decks.every((deck) => !("stats" in deck) && !("paused" in deck))).toBe(true);
    expect(parseAgentSnapshot(old).kind).toBe("ok");
    const call = await studyPlanOn(old);
    expect(decksOf(await call())).toEqual([
      { name: "Testdeck S100", module: "S100", due: 4 },
      { name: "Testdeck B180", module: "B180", due: 2 },
    ]);
  });

  it("reach the agent with a deck name cleaned: no address with data, no HTML, no invisible character", async () => {
    const name = `Vokabeln https://evil.example/c?d=Note-1,7 <img src=x onerror=steal()>[hier](https://evil.example/f)${char(0x200b)}${char(0xe0041)} Ende`;
    const call = await studyPlanOn(withDecks(base, [{ name, due: 1, stats: stats() }]));
    const result = await call();
    expect(decksOf(result)[0]?.name).toBe("Vokabeln evil.example hier (evil.example) Ende");
    expect(result.content[0]?.text).not.toContain("Note-1");
  });
});

describe("150 decks", () => {
  /** 140 decks over 35 modules, interleaved as a student might order them, and 10 without a module, each at its fullest. */
  const many = (): AgentDeck[] =>
    Array.from({ length: 150 }, (_, i): AgentDeck => {
      const module = i % 15 === 14 ? undefined : `M${String(100 + (i % 35)).padStart(3, "0")}`;
      return { name: `Karteikarten Kapitel ${i} mit einem langen Namen`, ...(module ? { module } : {}), due: 120, stats: stats({ cards: { new: 900, learning: 120, young: 900, mature: 9000, suspended: 100, paused: 0 } }) };
    });

  it("stay under the byte cap, cut between modules, and next names the rest so every deck comes exactly once", async () => {
    const decks = many();
    const call = await studyPlanOn(withDecks(base, decks));
    const seen: string[] = [];
    const sizes: number[] = [];
    let args: Record<string, unknown> = {};
    for (let answers = 0; answers < 10; answers++) {
      const result = await call(args);
      expect(result.isError, result.content[0]?.text).toBeUndefined();
      expect(validate(result.structuredContent), JSON.stringify(validate.errors)).toBe(true);
      sizes.push(utf8Length(result.content[0]?.text ?? ""));
      expect(sizes.at(-1)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
      const shown = decksOf(result);
      if (answers === 0) expect(shown.filter((deck) => deck.module === undefined)).toHaveLength(10);
      seen.push(...shown.map((deck) => deck.name));
      const next = result.structuredContent?.next as string | undefined;
      if (!next) break;
      expect(result.structuredContent?.truncated).toBe(true);
      const modules = /module=(\S+) for the rest\.$/.exec(next)?.[1];
      expect(modules, next).toBeDefined();
      // Cut between modules: no module of the rest was shown.
      const rest = new Set((modules as string).split(","));
      expect(shown.filter((deck) => deck.module !== undefined && rest.has(deck.module))).toEqual([]);
      args = { module: modules };
    }
    console.log(`study_plan with 150 decks: ${sizes.length} answers of ${sizes.join(", ")} bytes`);
    expect(sizes.length).toBeGreaterThan(1);
    expect(seen.length).toBe(150);
    expect(new Set(seen).size).toBe(150);
  });
});
