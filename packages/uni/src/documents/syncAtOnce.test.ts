import { describe, expect, it } from "vitest";
import { THROTTLE } from "../config";
import { createHarness, documentFiles, oneCourse, pdf, serve, B110_FOLDER, type PageItem } from "./testing";

const SECOND = 1_000;
const DAY = 24 * 3_600_000;

const files = (folder: number, count: number): PageItem[] =>
  Array.from({ length: count }, (_, index) => ({ ref: String(folder * 100 + index), type: "file" as const, title: `Blatt ${folder}-${index}` }));

describe("syncDocuments at once", () => {
  it("fetches up to four pages and files at once, never more and starts at least 250 ms apart", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    const folders = Array.from({ length: 8 }, (_, index) => 20 + index);
    oneCourse(h, folders.map((ref) => ({ ref: String(ref), type: "fold" as const, title: `Ordner ${ref}` })));
    for (const ref of folders) {
      serve(h, String(ref), "fold", files(ref, 5));
      for (const item of files(ref, 5)) h.ilias.files.set(item.ref, pdf(item.title));
    }
    h.ilias.latencyMs = SECOND;

    const report = await h.sync();
    expect([report.stop, report.listed, report.downloaded]).toEqual([null, 10, 40]);
    expect(documentFiles(h.fs)).toHaveLength(40);
    expect(h.load.peak).toBe(4);
    const gaps = h.load.starts.slice(1).map((start, index) => start - (h.load.starts[index] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(250);
    // 50 requests of a second each: 50 s one at a time, about a quarter of that four at once.
    expect(report.finishedAt - report.startedAt).toBeLessThan(16 * SECOND);
  });

  it("ignores the listing of a folder its parent's listing, read at the same time, no longer has", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Alt" }]);
    serve(h, "30", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    serve(h, "20", "fold", []);
    serve(h, "30", "fold", [{ ref: "31", type: "file", title: "Spät" }]);
    h.ilias.files.set("31", pdf("Spät"));
    const report = await h.sync();
    expect(report.stop).toBeNull();
    const dump = h.store.dump();
    expect(dump.containers.find((row) => row.id === "30")?.removedAt).not.toBeNull();
    expect(dump.documents.map((row) => row.id)).toEqual([]);
    expect(documentFiles(h.fs)).toEqual([]);
  });

  it("puts a file that was downloading while its folder was renamed into the renamed folder", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Alt" }]);
    serve(h, "30", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    h.ilias.latencyMs = SECOND;
    // Not there yet: the first run lists it, its download fails and is tried again later.
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([]);

    h.clock.advance(2 * DAY);
    h.ilias.files.set("31", pdf("Skript"));
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Neu" }]);
    // The file takes longer than the listing that renames its folder.
    h.ilias.latencyMs = (request) => (/[?&]cmd=sendfile\b/.test(request.url) ? 10 * SECOND : SECOND);
    const report = await h.sync();
    expect([report.stop, report.downloaded]).toEqual([null, 1]);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Vorlesung/Neu/B110 Skript.pdf`]);
  });
});
