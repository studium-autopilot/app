import { describe, expect, it } from "vitest";
import type { ModuleCode } from "@studium-autopilot/core";
import { THROTTLE } from "../config";
import type { Attention } from "./attention";
import { syncDocuments } from "./sync";
import { createHarness, oneCourse, pdf, serve, type PageItem } from "./testing";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const REFS = ["20", "21", "22", "23", "24", "25"];
const file = (ref: string): PageItem => ({ ref, type: "file", title: `Blatt ${ref}` });

/** The course "B110 …" with six empty folders, read once; `listed` names the folders asked for since the last call. */
async function world(attention: Partial<Attention> = {}) {
  const h = createHarness({ network: THROTTLE.ilias });
  oneCourse(
    h,
    REFS.map((ref) => ({ ref, type: "fold" as const, title: `Ordner ${ref}` })),
  );
  for (const ref of REFS) serve(h, ref, "fold", []);
  h.ilias.latencyMs = SECOND;
  const opened = new Set<string>();
  const run = async (options: { openedOnly?: boolean; ms?: number } = {}) => {
    const work = syncDocuments({
      ...h,
      attention: { opened, today: new Set<ModuleCode>(), ...attention },
      budget: { ms: options.ms ?? 10 * MINUTE },
      ...(options.openedOnly ? { openedOnly: true } : {}),
    });
    await h.pass(MINUTE);
    return work;
  };
  let seen = 0;
  const listed = () => {
    const asked = h.requests.slice(seen).map((request) => request.url);
    seen = h.requests.length;
    return asked.flatMap((url) => /ref_id=(\d+)/.exec(url)?.[1] ?? []).filter((ref) => ref !== "1000");
  };
  const upload = (folder: string, ref: string) => {
    serve(h, folder, "fold", [file(ref)]);
    h.ilias.files.set(ref, pdf(ref));
  };
  await run();
  listed();
  return { h, opened, run, listed, upload };
}

describe("a folder the student opened", () => {
  it("is read alone when no sync runs, and its new file is loaded", async () => {
    const { h, opened, run, listed, upload } = await world();
    h.clock.advance(20 * MINUTE);
    upload("23", "2301");
    opened.add("23");
    const report = await run({ openedOnly: true });
    expect(listed().filter((ref) => REFS.includes(ref))).toEqual(["23"]);
    expect(report).toMatchObject({ listed: 1, changed: 1, downloaded: 1 });
    expect(opened.size).toBe(0);
  });

  it("isn't read again within two minutes", async () => {
    const { h, opened, run, listed } = await world();
    opened.add("23");
    expect(await run({ openedOnly: true })).toMatchObject({ listed: 0 });
    expect(opened.size).toBe(0);
    h.clock.advance(2 * MINUTE);
    opened.add("23");
    expect(await run({ openedOnly: true })).toMatchObject({ listed: 1 });
    expect(listed()).toEqual(["23"]);
  });

  it("goes before everything else in a sync that runs", async () => {
    const { h, opened, run, listed } = await world();
    h.clock.advance(26 * HOUR);
    opened.add("25");
    await run();
    expect(listed()[0]).toBe("25");
  });

  it("means a module's courses for a module's page", async () => {
    const { h, opened, run } = await world();
    h.clock.advance(20 * MINUTE);
    opened.add("module:B110");
    const report = await run({ openedOnly: true });
    expect(report).toMatchObject({ listed: 1, changed: 0 });
  });

  it("says something changed when only a text under a file or a forum's count did, which the revisits don't count", async () => {
    const { h, opened, run } = await world();
    const visit = async (description: string, unread: string) => {
      h.clock.advance(20 * MINUTE);
      serve(h, "23", "fold", [
        { ...file("2301"), description },
        { ref: "2302", type: "frm", title: "Forum", props: [unread] },
      ]);
      opened.add("23");
      return (await run({ openedOnly: true })).changed;
    };
    h.ilias.files.set("2301", pdf("2301"));
    await visit("Abgabe Montag", "Beiträge (Ungelesen): 0 (0)");
    expect(await visit("Abgabe Montag", "Beiträge (Ungelesen): 0 (0)")).toBe(0);
    const { nextVisitAt, listedAt } = (await h.store.containers()).find((row) => row.id === "23") ?? {};
    expect(await visit("Abgabe Dienstag", "Beiträge (Ungelesen): 0 (0)")).toBe(1);
    expect(await visit("Abgabe Dienstag", "Beiträge (Ungelesen): 2 (2)")).toBe(1);
    // The interval went on doubling from the unchanged visit's, as for a folder without a new file.
    const row = (await h.store.containers()).find((one) => one.id === "23");
    expect((row?.nextVisitAt ?? 0) - (row?.listedAt ?? 0)).toBe(4 * ((nextVisitAt ?? 0) - (listedAt ?? 0)));
  });
});

describe("the folders that keep changing", () => {
  /** Folder 24 got a file after the first sync, and the sync saw it. */
  async function lively(attention: Partial<Attention> = {}) {
    const w = await world(attention);
    w.h.clock.advance(2 * HOUR);
    w.upload("24", "2401");
    await w.run();
    w.listed();
    return w;
  }

  it("are read first when everything is due", async () => {
    const { h, run, listed } = await lively();
    h.clock.advance(26 * HOUR);
    await run();
    expect(listed()[0]).toBe("24");
  });

  it("are read with every refresh in a module with a class today, the others not", async () => {
    const { h, run, listed } = await lively({ today: new Set(["B110" as ModuleCode]) });
    h.clock.advance(15 * MINUTE);
    await run();
    expect(listed().filter((ref) => REFS.includes(ref))).toEqual(["24"]);
    const other = await lively();
    other.h.clock.advance(15 * MINUTE);
    await other.run();
    expect(other.listed().filter((ref) => REFS.includes(ref))).toEqual([]);
  });

  it("keep their place among today's when as many others changed later and were removed", async () => {
    const { h, run, listed } = await lively({ today: new Set(["B110" as ModuleCode]) });
    const gone = ["30", "31", "32", "33", "34", "35", "36", "37"];
    const folder = (ref: string): PageItem => ({ ref, type: "fold", title: `Ordner ${ref}` });
    h.clock.advance(HOUR);
    serve(h, "1000", "crs", [...REFS, ...gone].map(folder));
    for (const ref of gone) {
      serve(h, ref, "fold", [file(`${ref}01`)]);
      h.ilias.files.set(`${ref}01`, pdf(ref));
    }
    await run();
    serve(h, "1000", "crs", REFS.map(folder));
    await run();
    listed();
    h.clock.advance(15 * MINUTE);
    await run();
    expect(listed().filter((ref) => [...REFS, ...gone].includes(ref))).toEqual(["24"]);
  });

  it("are read as often in a course whose files are all from an earlier year", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Skripte" }]);
    serve(h, "20", "fold", [{ ...file("2001"), props: ["pdf", "1 MB", "12. Okt 2024, 09:31"] }]);
    h.ilias.files.set("2001", pdf("2001"));
    const run = async () => {
      const before = h.requests.length;
      const attention = { opened: new Set<string>(), today: new Set(["B110" as ModuleCode]) };
      const work = syncDocuments({ ...h, attention, budget: { ms: 10 * MINUTE } });
      await h.pass(MINUTE);
      await work;
      return h.requests.slice(before).filter((request) => /ref_id=20\b/.test(request.url)).length;
    };
    await run();
    h.clock.advance(15 * MINUTE);
    expect(await run()).toBe(1);
  });
});
