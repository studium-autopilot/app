import { describe, expect, it } from "vitest";
import { syncDocuments } from "./sync";
import { downloadDocument } from "./tap";
import { createHarness, oneCourse, pdf, type PageItem } from "./testing";

const HOUR = 3_600_000;
const file = (ref: string, ...props: string[]): PageItem => ({ ref, type: "file", title: `Datei ${ref}`, props });

/** One course with a small file, a big one and one whose page doesn't say how big it is. */
function world() {
  const h = createHarness();
  oneCourse(h, [file("20", "pdf", "1.2 MB"), file("21", "pdf", "30 MB"), file("22", "pdf")]);
  for (const ref of ["20", "21", "22"]) h.ilias.files.set(ref, pdf(ref));
  const run = (fileMaxBytes?: () => number) =>
    syncDocuments({ ...h, budget: { ms: HOUR }, ...(fileMaxBytes ? { fileMaxBytes } : {}) });
  const local = () =>
    h.store
      .dump()
      .documents.filter((row) => row.file === "local")
      .map((row) => row.id)
      .sort();
  return { h, run, local };
}

describe("the biggest file the network may load", () => {
  it("leaves bigger files and those of unknown size listed, and is no reason for another round", async () => {
    const { h, run, local } = world();
    const report = await run(() => 10_000_000);
    expect(local()).toEqual(["20"]);
    expect(h.store.dump().documents.map((row) => [row.file, row.oversize])).toContainEqual(["remote", false]);
    expect(report).toMatchObject({ stop: null, pending: { containers: 0, downloads: 0 } });
  });

  it("holds for no tap, and the next run without a limit loads the rest", async () => {
    const { h, run, local } = world();
    await run(() => 0);
    expect(local()).toEqual([]);
    expect(await downloadDocument("21", h)).toMatchObject({ kind: "ok" });
    expect(local()).toEqual(["21"]);
    h.clock.advance(HOUR);
    await run();
    expect(local()).toEqual(["20", "21", "22"]);
  });

  it("of 0 loads nothing, not even a file listed as empty", async () => {
    const { h, run, local } = world();
    oneCourse(h, [file("23", "pdf", "0 B")]);
    h.ilias.files.set("23", pdf("23"));
    const report = await run(() => 0);
    expect(h.store.dump().documents.map((row) => [row.id, row.size])).toEqual([["23", 0]]);
    expect(local()).toEqual([]);
    expect(report.pending.downloads).toBe(0);
    h.clock.advance(HOUR);
    await run(() => 10_000_000);
    expect(local()).toEqual(["23"]);
  });

  it("follows the network while the run goes", async () => {
    const { h, local } = world();
    // The Wi-Fi ends once the first file is there.
    const fileMaxBytes = () => (local().length > 0 ? 0 : Number.POSITIVE_INFINITY);
    await syncDocuments({ ...h, budget: { ms: HOUR }, parallel: 1, fileMaxBytes });
    expect(local()).toHaveLength(1);
    expect(h.store.dump().documents).toHaveLength(3);
  });

  it("holds a big file back when the network changed since the last answer, and goes on with the small ones", async () => {
    const { h, local } = world();
    let known = Number.POSITIVE_INFINITY;
    const asked: number[] = [];
    const mayLoad = async (bytes: number) => {
      asked.push(bytes);
      if (bytes > 10_000_000) known = 10_000_000;
      return bytes <= known;
    };
    const report = await syncDocuments({ ...h, budget: { ms: HOUR }, parallel: 1, fileMaxBytes: () => known, mayLoad });
    expect(local()).toEqual(["20"]);
    expect(asked.filter((bytes) => bytes > 10_000_000)).toHaveLength(1);
    expect(report).toMatchObject({ stop: null, pending: { downloads: 0 } });
  });
});
