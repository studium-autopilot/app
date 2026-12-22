/** `delete_flashcards`: queues only decks the snapshot has, by id; `study_plan` shows the ids; the plan change's reader. */
import { beforeEach, describe, expect, it } from "vitest";
import type { AgentSnapshot } from "@studium-autopilot/core";
import {
  callTool,
  demoSnapshotAt,
  errorOf,
  fixedClock,
  nodePlatform,
  recordOf,
  TEST_KEY,
  TEST_LINK,
  testHandler,
  withAppParts,
} from "../testing";
import { MAX_RESULT_BYTES, utf8Length } from "../tools/result";
import { openPlanChange } from "./changeBlob";
import { readPlanChange } from "./planChange";
import { memoryPlanInbox, testPlanWriter } from "./testing";

/** The test decks with the ids an app at consent 6 uploads. */
async function withDeckIds(): Promise<AgentSnapshot> {
  const parts = withAppParts(await demoSnapshotAt());
  const decks = parts.cards!.decks.map((deck, i) => ({ ...deck, id: `deck-test${i}` }));
  return { ...parts, cards: { ...parts.cards!, decks } };
}

let inbox: ReturnType<typeof memoryPlanInbox>;
let handle: Awaited<ReturnType<typeof testHandler>>["handle"];
const call = (args: Record<string, unknown>) => callTool(handle, "delete_flashcards", args);

async function handlerOn(snapshot: AgentSnapshot) {
  inbox = memoryPlanInbox();
  ({ handle } = await testHandler({
    load: { kind: "ok", record: recordOf(snapshot) },
    plan: testPlanWriter(fixedClock(), inbox.store),
    deletes: true,
  }));
}

beforeEach(async () => handlerOn(await withDeckIds()));

describe("delete_flashcards", () => {
  it("queues the named decks sealed, names them as the student knows them, and answers a resend unchanged", async () => {
    const res = await call({ decks: "deck-test1, deck-test0" });
    expect(res.isError, res.content[0]?.text).toBeUndefined();
    expect(res.structuredContent).toMatchObject({
      status: "queued",
      decks: [
        { id: "deck-test1", name: "Testdeck B180", module: "B180" },
        { id: "deck-test0", name: "Testdeck S100", module: "S100" },
      ],
      waiting: 1,
    });
    const entry = inbox.entries[0]!;
    expect(await openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, entry.id, entry.sealed)).toMatchObject({
      kind: "ok",
      change: { v: 1, deleteDecks: ["deck-test1", "deck-test0"] },
    });
    expect((await call({ decks: ["deck-test1", "deck-test0"] })).structuredContent).toMatchObject({
      status: "unchanged",
      waiting: 1,
    });
  });

  it("keeps its answers small whatever the decks' names", async () => {
    const parts = await withDeckIds();
    // The link-like end makes the name one the cleaning works on, and U+FDFA grows to 18 characters there (NFKC): cut before
    // cleaning, 20 such names would pass 70 KB. A module that isn't a code is left out.
    const name = "ﷺ".repeat(110) + "a.bc/x";
    const decks = Array.from({ length: 20 }, (_, i) => ({
      name,
      module: "X".repeat(25_000),
      due: 1,
      id: `deck-big${i}`,
    }));
    await handlerOn({ ...parts, cards: { ...parts.cards!, decks } });
    const ok = await call({ decks: decks.map((deck) => deck.id) });
    const error = await call({ decks: "deck-test9" });
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    for (const res of [ok, error])
      expect([bytes(res.content), bytes(res.structuredContent ?? null)].map((n) => n < 12_000)).toEqual([true, true]);
    expect(ok.structuredContent).toMatchObject({ status: "queued" });
    expect((ok.structuredContent as { decks: unknown[] }).decks).toHaveLength(20);

    // Unclosed markup the length of a long text costs no quadratic cleaning: cut to a bound first.
    const tags = "<a".repeat(100_000);
    await handlerOn({ ...parts, cards: { ...parts.cards!, decks: [{ name: tags, due: 1, id: "deck-tags" }] } });
    const started = performance.now();
    expect((await call({ decks: "deck-tags" })).structuredContent).toMatchObject({ status: "queued" });
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("keeps module codes from newer builds (`isStoredModuleCode`) while dropping invalid module strings", async () => {
    const parts = await withDeckIds();
    await handlerOn({
      ...parts,
      cards: {
        ...parts.cards!,
        decks: [
          { id: "deck-newcode", name: "Neues Fach", module: "NEU-2027 12.b", due: 3 },
          { id: "deck-badcode", name: "Steuerzeichen", module: "BAD\nCODE", due: 1 },
        ],
      },
    });
    const res = await call({ decks: ["deck-newcode", "deck-badcode"] });
    expect(res.isError).toBeUndefined();
    expect((res.structuredContent as { decks: unknown[] }).decks).toEqual([
      { id: "deck-newcode", name: "Neues Fach", module: "NEU-2027 12.b" },
      { id: "deck-badcode", name: "Steuerzeichen" },
    ]);
  });

  it("bounds module size after cleaning so NFKC expansion on 20 worst-case decks stays within MAX_RESULT_BYTES", async () => {
    const parts = await withDeckIds();
    // 40 chars pre-NFKC (passes `isStoredModuleCode`), but `.de/a` triggers `pathless` NFKC expansion (~1,158 UTF-8 bytes each).
    const expandingModule = "ﷺ".repeat(35) + ".de/a";
    const emojiName = "😀".repeat(60);
    const worstCase = Array.from({ length: 20 }, (_, i) => ({
      id: `deck-nfkc-${i}`,
      name: emojiName,
      module: expandingModule,
      due: 1,
    }));
    const valid = { id: "deck-valid", name: "Neues Fach", module: "NEU-2027 12.b", due: 1 };
    await handlerOn({ ...parts, cards: { ...parts.cards!, decks: [...worstCase, valid] } });
    const res = await call({ decks: worstCase.map((deck) => deck.id) });
    expect(res.isError).toBeUndefined();
    const text = res.content[0]?.type === "text" ? res.content[0].text : "";
    expect(utf8Length(text)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(utf8Length(JSON.stringify(res.structuredContent))).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    const rows = (res.structuredContent as { decks: { id: string; module?: string }[] }).decks;
    expect(rows).toHaveLength(20);
    expect(rows.every((row) => row.module === undefined)).toBe(true);

    const preserved = await call({ decks: [valid.id] });
    expect(preserved.isError).toBeUndefined();
    expect((preserved.structuredContent as { decks: { id: string; module?: string }[] }).decks).toEqual([
      { id: valid.id, name: valid.name, module: "NEU-2027 12.b" },
    ]);
  });

  it("refuses names, ids the snapshot lacks and an upload without ids, storing nothing", async () => {
    expect(errorOf(await call({})).code).toBe("invalid_argument");
    expect(errorOf(await call({ decks: "Testdeck S100" })).code).toBe("invalid_argument");
    const unknown = errorOf(await call({ decks: "deck-test0, deck-made-up" }));
    expect(unknown.code).toBe("unknown_deck");
    expect(unknown.hint).toContain('"Testdeck S100" (deck-test0)');
    expect(errorOf(await call({ decks: Array.from({ length: 21 }, (_, i) => `deck-${i}`) })).code).toBe(
      "invalid_argument",
    );
    await handlerOn(withAppParts(await demoSnapshotAt()));
    expect(errorOf(await call({ decks: "deck-test0" })).code).toBe("not_available");
    expect(inbox.calls.put).toBe(0);
  });

  it("shows each deck's id in study_plan once the app uploads it", async () => {
    const res = await callTool(handle, "study_plan", {});
    const decks = (res.structuredContent as { cards: { decks: { id?: string; name: string }[] } }).cards.decks;
    expect(decks.map((deck) => deck.id)).toEqual(["deck-test0", "deck-test1"]);
  });
});

describe("readPlanChange with decks", () => {
  it("takes a change that only deletes decks and refuses bad, repeated or too many ids", () => {
    expect(readPlanChange({ v: 1, deleteDecks: ["deck-a1", "demo-deck-s100"] })).toEqual({
      v: 1,
      deleteDecks: ["deck-a1", "demo-deck-s100"],
    });
    expect(readPlanChange({ v: 1, share: 60, deleteDecks: ["deck-a1"] })).toEqual({
      v: 1,
      share: 60,
      deleteDecks: ["deck-a1"],
    });
    for (const deleteDecks of [
      [],
      ["deck-a1", "deck-a1"],
      ["Deck A"],
      Array.from({ length: 21 }, (_, i) => `deck-${i}`),
      "deck-a1",
    ]) {
      expect(readPlanChange({ v: 1, deleteDecks })).toBeNull();
    }
  });
});
