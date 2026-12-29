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
});
