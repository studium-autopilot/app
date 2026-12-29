/** `add_chapter_list`: chapters only for a module the snapshot says has none, read as the app reads them; the change's reader. */
import { beforeEach, describe, expect, it } from "vitest";
import type { AgentSnapshot } from "@studium-autopilot/core";
import { CARD_QUEUE } from "../client/contract";
import {
  callTool,
  demoSnapshotAt,
  errorOf,
  fixedClock,
  nodePlatform,
  recordOf,
  TEST_GRANT,
  TEST_KEY,
  TEST_LINK,
  testHandler,
} from "../testing";
import { openPlanChange } from "./changeBlob";
import { readPlanChange } from "./planChange";
import { memoryPlanInbox, testPlanWriter, withPlanRows } from "./testing";

const WS = "WS 2026/27";
const CHAPTERS = "1 Spieltheorie · 32 S.\n  1.1 Nash-Gleichgewicht\n2 Oligopol\n3 Auktionen · 90 Min.";

let inbox: ReturnType<typeof memoryPlanInbox>;
let call: (args: Record<string, unknown>) => ReturnType<typeof callTool>;

async function handlerOn(snapshot: AgentSnapshot) {
  inbox = memoryPlanInbox();
  const plan = testPlanWriter(fixedClock(), inbox.store, TEST_GRANT, nodePlatform(), CARD_QUEUE);
  const { handle } = await testHandler({
    load: { kind: "ok", record: recordOf(snapshot) },
    plan,
    deletes: true,
    cards: async () => ({ kind: "none" }),
  });
  call = (args) => callTool(handle, "add_chapter_list", args);
}

/** The test plan of an app at consent 9; `codes`: the modules it has no chapters for. */
async function withGaps(codes: readonly string[]): Promise<AgentSnapshot> {
  const snapshot = withPlanRows(await demoSnapshotAt());
  const without = codes.map((code) => ({ code, semester: WS, exam: "2027-02-12" }));
  return { ...snapshot, plan: { ...snapshot.plan!, without } };
}

let gap: string;
beforeEach(async () => {
  const snapshot = await demoSnapshotAt();
  gap = snapshot.modules.find((module) => !["S100", "B180"].includes(module.code))!.code;
  await handlerOn(await withGaps([gap]));
});

describe("add_chapter_list", () => {
  it("queues the chapters sealed, answers them as read, and a resend unchanged", async () => {
    const args = { module: gap.toLowerCase(), chapters: CHAPTERS, understood: 2, source: " Folien 00, S. 4 " };
    const res = await call(args);
    expect(res.isError, res.content[0]?.text).toBeUndefined();
    expect(res.structuredContent).toMatchObject({
      status: "queued",
      module: gap,
      chapters: [
        { number: "1", title: "Spieltheorie", pages: 32, parts: 1, understood: true },
        { number: "2", title: "Oligopol", understood: true },
        { number: "3", title: "Auktionen", minutes: 90 },
      ],
      waiting: 1,
    });
    const entry = inbox.entries[0]!;
    expect(entry.cards, "listed only to an app that announces the newest kinds").toBe(true);
    expect(await openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, entry.id, entry.sealed)).toMatchObject({
      kind: "ok",
      change: {
        v: 1,
        chapterList: { module: gap, semester: WS, text: CHAPTERS, understood: 2, source: "Folien 00, S. 4" },
      },
    });
    expect((await call(args)).structuredContent).toMatchObject({ status: "unchanged", waiting: 1 });
  });

  it("never touches a module that has chapters, and names those that lack some", async () => {
    const has = errorOf(await call({ module: "S100", chapters: CHAPTERS }));
    expect([has.code, has.message]).toEqual(["invalid_argument", "S100 has chapters already."]);
    await handlerOn(await withGaps([]));
    const none = errorOf(await call({ module: gap, chapters: CHAPTERS }));
    expect(none.hint).toContain("Every module with an exam this semester has chapters");
    expect(inbox.entries).toEqual([]);
  });

  it("queues nothing for an app that doesn't take a list", async () => {
    await handlerOn(withPlanRows(await demoSnapshotAt()));
    const error = errorOf(await call({ module: gap, chapters: CHAPTERS }));
    expect(error.code).toBe("not_available");
    expect(error.hint).toContain("updates Studium Autopilot");
    expect(inbox.entries).toEqual([]);
  });

  it("refuses a text without chapters, too many, and more understood than there are", async () => {
    const many = Array.from({ length: 41 }, (_, i) => `${i + 1} Kapitel über ${i}`).join("\n");
    const cases: [Record<string, unknown>, string][] = [
      [{ module: gap, chapters: "12\n\n3." }, "chapters holds no chapter."],
      [{ module: gap, chapters: many }, "chapters reads as 41 chapters"],
      [{ module: gap, chapters: CHAPTERS, understood: 4 }, "understood is 4, but chapters has 3."],
      [{ chapters: CHAPTERS }, "module is required."],
    ];
    for (const [args, message] of cases) expect(errorOf(await call(args)).message).toContain(message);
    expect(inbox.entries).toEqual([]);
  });
});

describe("a chapter list's change", () => {
  const list = { module: "E210", semester: WS, text: CHAPTERS };
  const read = (chapterList: unknown, rest: object = {}) => readPlanChange({ v: 1, chapterList, ...rest });

  it("is read only as the server makes it, alone in its change", () => {
    expect(read(list)).toEqual({ v: 1, chapterList: list });
    expect(read({ ...list, understood: 3, source: "Folien 00" })).not.toBeNull();
    for (const [what, value] of Object.entries({
      "an unknown field": { ...list, since: "2026-12-28" },
      "no chapter": { ...list, text: "  \n12" },
      "none understood said": { ...list, understood: 0 },
      "more understood than chapters": { ...list, understood: 4 },
      "an empty source": { ...list, source: " " },
      "no semester": { module: "E210", text: CHAPTERS },
      "text too long": { ...list, text: `1 ${"x".repeat(12_000)}` },
    }))
      expect(read(value), what).toBeNull();
    expect(read(list, { share: 60 })).toBeNull();
  });
});
