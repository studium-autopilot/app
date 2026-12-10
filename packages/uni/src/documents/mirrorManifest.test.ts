import { describe, expect, it } from "vitest";
import { mirrorCandidates, mirrorEntry, mirrorManifest, readManifest, type MirrorCandidate } from "./mirrorManifest";
import { markSeen } from "./queries";
import { B110_FOLDER, createHarness, fakeSha, oneCourse, pdf, serve, type PageItem } from "./testing";

const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({ ref, type: "file", title, props });

/** As the disk has it when nobody changed the file. */
const asSynced = (candidate: MirrorCandidate) => mirrorEntry(candidate, { sha256: candidate.synced.sha256, size: candidate.synced.bytes });

describe("mirror candidates", () => {
  it("are the downloaded files under the sync's names, with their module, ILIAS link and change date", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), { ref: "1100", type: "fold", title: "Übungen" }]);
    serve(h, "1100", "fold", [file("1101", "Blatt 1")]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1101", pdf("Blatt 1"));
    await h.sync();
    const candidates = await mirrorCandidates(h.store);
    expect(candidates.map((c) => [c.id, c.path, c.moduleCode, c.title, c.changed, c.removed, c.newPages])).toEqual([
      ["1001", `${B110_FOLDER}/B110 Folien.pdf`, "B110", "Folien", "2026-10-12", false, null],
      ["1101", `${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`, "B110", "Blatt 1", "2026-10-12", false, null],
    ]);
    expect(candidates[1]?.iliasUrl).toContain("1100");
    expect(candidates[0]?.synced.sha256).toBe(fakeSha(pdf("Folien")));
  });

  it("leave out what isn't on disk, what the student deleted, videos and files over the limit", async () => {
    const h = createHarness();
    oneCourse(h, [
      file("1001", "Folien"),
      file("1002", "Aufzeichnung", ["mp4", "20 MB", "12. Okt 2026, 09:31"]),
      file("1003", "Noch nicht da"),
      file("1004", "Gelöscht"),
    ]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1002", "video bytes");
    h.ilias.files.set("1004", pdf("Gelöscht"));
    h.ilias.intercept = (request) => (request.url.includes("1003") && request.url.includes("sendfile") ? { status: 500, body: "" } : null);
    await h.sync();
    h.fs.files.delete(`${B110_FOLDER}/B110 Gelöscht.pdf`);
    h.clock.advance(3_600_000);
    await h.sync();
    expect((await mirrorCandidates(h.store)).map((c) => c.id)).toEqual(["1001"]);
  });

  it("carry the pages of a new version until the student opens it, and a file gone from ILIAS stays", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", pdf("Kapitel 1", "Kapitel 2"));
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    oneCourse(h, [file("1001", "Folien", ["pdf", "1.3 MB", "13. Okt 2026, 10:00"])]);
    h.ilias.files.set("1001", pdf("Kapitel 1", "Kapitel 2 neu"));
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect((await mirrorCandidates(h.store))[0]?.newPages).toEqual([{ from: 2, to: 2 }]);
    oneCourse(h, []);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect((await mirrorCandidates(h.store))[0]).toMatchObject({ id: "1001", removed: true });
  });
});

describe("the manifest", () => {
  const candidate = (id: string, path: string, sha: string): MirrorCandidate => ({
    id, path, moduleCode: "S100", title: id, iliasUrl: null, changed: "2026-11-20", newPages: null, removed: false,
    synced: { sha256: sha, bytes: 10, modifiedAt: 1 }, downloadedAt: 1,
  });

  it("is the same bytes for the same tree in any order, sorted by path, without Documents/", () => {
    const a = asSynced(candidate("1", "Documents/S100/b.pdf", "b".repeat(64)));
    const b = asSynced({ ...candidate("2", "Documents/S100/a.pdf", "a".repeat(64)), newPages: [{ from: 5, to: 7 }] });
    const one = mirrorManifest([a, b], { writer: "w1", pending: 1 });
    expect(mirrorManifest([b, a], { writer: "w1", pending: 1 })).toBe(one);
    const parsed = JSON.parse(one) as { format: number; writer: string; pending: number; files: { path: string; newPages: unknown }[] };
    expect(parsed).toMatchObject({ format: 1, writer: "w1", pending: 1 });
    expect(parsed.files.map((f) => f.path)).toEqual(["S100/a.pdf", "S100/b.pdf"]);
    expect(parsed.files[0]?.newPages).toEqual([[5, 7]]);
    expect(Object.keys(parsed.files[0] ?? {})).toEqual(["path", "sha256", "size", "module", "title", "iliasId", "iliasUrl", "changed", "newPages", "removed", "edited"]);
  });

  it("marks a file the student annotated with its own hash", () => {
    const c = candidate("1", "Documents/S100/a.pdf", "a".repeat(64));
    const entry = mirrorEntry(c, { sha256: "c".repeat(64), size: 12 });
    expect(entry).toMatchObject({ sha256: "c".repeat(64), size: 12, edited: true });
    expect(JSON.parse(mirrorManifest([entry], { writer: "w", pending: 0 })).files[0]).toMatchObject({ sha256: "c".repeat(64), edited: true });
  });

  it("reads back its writer and the blobs it names, and nothing else counts as one", () => {
    const entry = asSynced(candidate("1", "Documents/S100/a.pdf", "a".repeat(64)));
    expect(readManifest(mirrorManifest([entry], { writer: "abc", pending: 0 }))).toEqual({ writer: "abc", blobs: ["a".repeat(64)] });
    expect(readManifest('{"format":1,"writer":"abc","files":[{"sha256":"../../etc/passwd"}]}')).toEqual({ writer: "abc", blobs: [] });
    expect(readManifest('{"format":2,"writer":"abc","files":[]}')).toBeNull();
    expect(readManifest("<html>")).toBeNull();
  });
});
