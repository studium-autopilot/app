import { describe, expect, it } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, MAX_CHAPTER_IDS, readSentDeck } from "@studium-autopilot/core";
import { MAX_SEALED_PLAN_BYTES } from "../client/contract";
import { openDeck, sealDeck } from "../inbox/deckBlob";
import { openTitle, sealTitle } from "../inbox/deckCheck";
import { deckPayload } from "../inbox/deckPayload";
import { openSnapshot, sealSnapshot } from "../snapshotBlob";
import { demoSnapshotAt, nodePlatform } from "../testing";
import { openPlanChange, sealPackedChange, sealPlanChange } from "./changeBlob";
import { readPlanChange, type PlanChange } from "./planChange";

const platform = nodePlatform();
const key = new Uint8Array(32).fill(5);
const LINK = "link-aaaaaaaaaaaaaaaaaa";
const ENTRY = "plan-bbbbbbbbbbbbbbbbbb";

const TICKS: PlanChange = { v: 1, module: "E101", semester: "WS 2026/27", understood: ["3", "3/3.1"], notUnderstood: ["k7f3/p2x9"], share: 60 };

/** Own-list ids as `ownList.ts` makes them: a small letter and random characters, a sub-chapter's after a slash. */
function ownIds(count: number): string[] {
  let state = 42;
  const next = () => ((state = (state * 1_103_515_245 + 12_345) % 2 ** 31), state / 2 ** 31);
  const id = () => `${"abcdefghijklmnopqrstuvwxyz"[Math.floor(next() * 26)]}${Array.from({ length: 4 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(next() * 36)]).join("")}`;
  return Array.from({ length: count }, () => `${id()}/${id()}`);
}

/** The ids of a module's `chapters` chapters of `parts` sub-chapters each, as the app makes them, in a shuffled order. */
function moduleRowIds(chapters: number, parts: number): string[] {
  let state = 7919;
  const next = () => ((state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0), state >>> 8);
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const id = () => `${chars[next() % 26]}${Array.from({ length: 4 }, () => chars[next() % 36]).join("")}`;
  const ids = Array.from({ length: chapters }, () => id()).flatMap((chapter) => [chapter, ...Array.from({ length: parts }, () => `${chapter}/${id()}`)]);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = next() % (i + 1);
    [ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
  }
  return ids;
}

describe("readPlanChange", () => {
  it("takes what the server makes and rebuilds it in one order", () => {
    const shuffled = { share: 60, notUnderstood: ["k7f3/p2x9"], understood: ["3", "3/3.1"], semester: "WS 2026/27", module: "E101", v: 1 };
    expect(JSON.stringify(readPlanChange(shuffled))).toBe(JSON.stringify(TICKS));
    expect(readPlanChange({ v: 1, share: 80 })).toEqual({ v: 1, share: 80 });
    expect(readPlanChange({ v: 1, module: "E101", semester: "SS 2027", notUnderstood: ["2"] })).toEqual({ v: 1, module: "E101", semester: "SS 2027", notUnderstood: ["2"] });
  });

  it("refuses anything else, so a server that isn't the student's can't slip in more", () => {
    const bad: unknown[] = [
      null,
      [],
      { ...TICKS, v: 2 },
      { ...TICKS, extra: 1 },
      { v: 1 },
      { ...TICKS, understood: [] },
      { ...TICKS, understood: ["3", "3"] },
      { ...TICKS, understood: ["3 4"] },
      { ...TICKS, understood: ["3/4/5"] },
      { ...TICKS, understood: ["a-b"] },
      { ...TICKS, notUnderstood: ["3"] },
      { ...TICKS, module: "Statistik" },
      { ...TICKS, semester: "Winter 2026" },
      { v: 1, understood: ["3"] },
      { v: 1, module: "E101", semester: "WS 2026/27", share: 70 },
      { v: 1, share: 75 },
      { v: 1, share: null },
      { ...TICKS, share: null },
      { v: 1, share: "60" },
      { ...TICKS, understood: ownIds(MAX_CHAPTER_IDS), notUnderstood: ["1"] },
    ];
    for (const value of bad) expect(readPlanChange(value), JSON.stringify(value)?.slice(0, 90)).toBeNull();
    expect(readPlanChange({ ...TICKS, understood: ownIds(MAX_CHAPTER_IDS), notUnderstood: undefined })).not.toBeNull();
  });
});

describe("a sealed plan change", () => {
  it("opens with K for its link and entry into the same change and its JSON", async () => {
    const blob = await sealPlanChange(platform, key, LINK, ENTRY, TICKS);
    expect(blob[0]).toBe(1);
    expect(await openPlanChange(platform, key, LINK, ENTRY, blob)).toEqual({ kind: "ok", change: TICKS, json: JSON.stringify(TICKS) });
  });

  it("doesn't open for another link, another entry, another key, or with a byte changed", async () => {
    const blob = await sealPlanChange(platform, key, LINK, ENTRY, TICKS);
    expect((await openPlanChange(platform, key, "link-cccccccccccccccccc", ENTRY, blob)).kind).toBe("undecryptable");
    expect((await openPlanChange(platform, key, LINK, "plan-dddddddddddddddddd", blob)).kind).toBe("undecryptable");
    expect((await openPlanChange(platform, new Uint8Array(32).fill(6), LINK, ENTRY, blob)).kind).toBe("undecryptable");
    for (const at of [0, 5, blob.length - 1]) {
      const changed = blob.slice();
      changed[at] = (changed[at] as number) ^ 1;
      expect((await openPlanChange(platform, key, LINK, ENTRY, changed)).kind, `byte ${at}`).toBe("undecryptable");
    }
  });

  it("is never a deck, a deck's title or a snapshot sealed with the same K, nor any of them a plan change", async () => {
    const read = readSentDeck("Haus :: house");
    if (read.kind !== "deck") throw new Error(read.kind);
    const plan = await sealPlanChange(platform, key, LINK, ENTRY, TICKS);
    const deck = await sealDeck(platform, key, LINK, ENTRY, deckPayload("Vokabeln", null, read.notes, read.kept));
    const title = await sealTitle(platform, key, LINK, ENTRY, "Vokabeln");
    const snapshot = await sealSnapshot(platform, key, LINK, await demoSnapshotAt());
    for (const id of [ENTRY, LINK, ""]) {
      expect((await openDeck(platform, key, LINK, id, plan)).kind, `deck ${id}`).toBe("undecryptable");
      expect(await openTitle(platform, key, LINK, id, plan), `title ${id}`).toBeNull();
      for (const other of [deck, title]) expect((await openPlanChange(platform, key, LINK, id, other)).kind, `plan ${id}`).toBe("undecryptable");
    }
    expect((await openSnapshot(platform, key, LINK, plan)).kind).toBe("undecryptable");
    // A snapshot passes the plan's byte cap only if it is tiny; cut to the cap, it still doesn't open as a change.
    expect((await openPlanChange(platform, key, LINK, ENTRY, snapshot.slice(0, MAX_SEALED_PLAN_BYTES))).kind).toBe("undecryptable");
  });

  it("inflates at most 64 KB: a change padded to exactly that opens, one byte more is too large though it seals small", async () => {
    const padded = async (bytes: number) => {
      const json = '{"v":1,"share":60}';
      const packed = await platform.gzip(platform.utf8Encode(json.padEnd(bytes, " ")));
      return sealPackedChange(platform, key, LINK, ENTRY, packed);
    };
    const limit = 64 * 1024;
    const [at, past] = [await padded(limit), await padded(limit + 1)];
    expect(past.length).toBeLessThan(MAX_SEALED_PLAN_BYTES);
    expect((await openPlanChange(platform, key, LINK, ENTRY, at)).kind).toBe("ok");
    expect(await openPlanChange(platform, key, LINK, ENTRY, past)).toEqual({ kind: "too-large" });
  });

  it("refuses a change that readPlanChange refuses, though sealed under the right K", async () => {
    const blob = await sealPlanChange(platform, key, LINK, ENTRY, { ...TICKS, share: 75 } as unknown as PlanChange);
    expect((await openPlanChange(platform, key, LINK, ENTRY, blob)).kind).toBe("invalid");
  });

  // A call names only rows of one module, and a module sends at most AGENT_PLAN_MODULE_ROWS: its sub-chapters' ids repeat their
  // chapters'. Every split of those rows into chapters and sub-chapters, the ids in a shuffled order (the worst for gzip), and the
  // ids as the app makes them (`planActions.ts#newChapterId`: a small letter and four random characters).
  it(`seals every row of a module at the row cap, in any order and split, under the ${MAX_SEALED_PLAN_BYTES}-byte cap`, async () => {
    const sizes: string[] = [];
    for (const parts of [0, 1, 4, 9, 19, AGENT_PLAN_MODULE_ROWS - 1]) {
      const ids = moduleRowIds(AGENT_PLAN_MODULE_ROWS / (parts + 1), parts);
      expect(ids).toHaveLength(MAX_CHAPTER_IDS);
      const change: PlanChange = { v: 1, module: "E101", semester: "WS 2026/27", understood: ids, share: 80 };
      const sealed = await sealPlanChange(platform, key, LINK, ENTRY, change);
      sizes.push(`${parts} sub-chapters a chapter: ${sealed.length}`);
      expect(sealed.length, sizes.join("; ")).toBeLessThanOrEqual(MAX_SEALED_PLAN_BYTES);
    }
    console.log(`${MAX_CHAPTER_IDS} ids of one module, sealed: ${sizes.join("; ")}`);
  });
});
