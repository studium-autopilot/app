import { describe, expect, it } from "vitest";
import {
  manifestFile,
  mirrorCandidates,
  mirrorDocuments,
  mirrorEntry,
  mirrorManifest,
  readManifest,
  type MirrorCandidate,
} from "./mirrorManifest";
import type { DocumentRow } from "./types";
import { B110_FOLDER, createHarness, oneCourse, pdf, type PageItem } from "./testing";

const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({
  ref,
  type: "file",
  title,
  props,
});
const asSynced = (c: MirrorCandidate) => mirrorEntry(c, { sha256: c.synced.sha256, size: c.synced.bytes });

describe("mirror manifest", () => {
  it("includes downloaded ILIAS files and excludes videos, missing and student-deleted files", async () => {
    const h = createHarness();
    oneCourse(h, [
      file("1001", "Folien"),
      file("1002", "Aufzeichnung", ["mp4", "20 MB", "12. Okt 2026, 09:31"]),
      file("1003", "Gelöscht"),
    ]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1002", "video bytes");
    h.ilias.files.set("1003", pdf("Gelöscht"));
    await h.sync();
    h.fs.files.delete(`${B110_FOLDER}/B110 Gelöscht.pdf`);
    h.clock.advance(3_600_000);
    await h.sync();
    const candidates = await mirrorCandidates(h.store);
    expect(candidates.map((c) => [c.id, c.path, c.moduleCode])).toEqual([
      ["1001", `${B110_FOLDER}/B110 Folien.pdf`, "B110"],
    ]);
  });

  it("knows a file by its new id until ILIAS shows the old one again", async () => {
    const h = createHarness();
    const upload = (ref: string) => h.ilias.files.set(ref, pdf(`Folien ${ref}`));
    const listed = async (...refs: string[]) => {
      oneCourse(
        h,
        refs.map((ref) => file(ref, "Folien")),
      );
      refs.forEach(upload);
      h.clock.advance(3_600_000);
      await h.sync();
      const { candidates, replaced } = await mirrorDocuments(h.store);
      return { ids: candidates.map((one) => one.id).sort(), replaced: [...replaced] };
    };
    expect(await listed("1001")).toEqual({ ids: ["1001"], replaced: [] });
    expect(await listed("1005")).toEqual({ ids: ["1005"], replaced: [["1001", "1005"]] });
    expect(await listed("1001", "1005")).toEqual({ ids: ["1001", "1005"], replaced: [] });
    // Uploaded anew once more: the later one has the file, in whatever order the rows come.
    expect(await listed("1005", "1009")).toEqual({ ids: ["1005", "1009"], replaced: [["1001", "1009"]] });
    const first = (await h.store.document("1005")) as DocumentRow;
    await h.store.deleteDocument("1005");
    await h.store.putDocument(first);
    expect([...(await mirrorDocuments(h.store)).replaced]).toEqual([["1001", "1009"]]);
  });

  it("writes deterministic sorted manifests, marks edited hashes and validates readManifest", () => {
    const mk = (id: string, path: string, sha: string): MirrorCandidate => ({
      id,
      path,
      moduleCode: "S100",
      title: id,
      iliasUrl: null,
      changed: "2026-11-20",
      newPages: null,
      removed: false,
      synced: { sha256: sha, bytes: 10, modifiedAt: 1 },
      downloadedAt: 1,
    });
    const a = manifestFile(asSynced(mk("1", "Documents/S100/b.pdf", "b".repeat(64))));
    const b = manifestFile(
      mirrorEntry(mk("2", "Documents/S100/a.pdf", "a".repeat(64)), { sha256: "c".repeat(64), size: 12 }),
    );
    const text = mirrorManifest([a, b], { writer: "w1", pending: 0 });
    expect(mirrorManifest([b, a], { writer: "w1", pending: 0 })).toBe(text);
    const parsed = JSON.parse(text) as { files: { path: string; edited: boolean; sha256: string }[] };
    expect(parsed.files.map((f) => [f.path, f.edited, f.sha256])).toEqual([
      ["S100/a.pdf", true, "c".repeat(64)],
      ["S100/b.pdf", false, "b".repeat(64)],
    ]);
    // Read back whole: a push writes again what it can't see on the device.
    const kept = { ...b, path: "S100/c.pdf", newPages: [[2, 3] as const], kept: true as const };
    const back = readManifest(mirrorManifest([a, b, kept], { writer: "w1", pending: 0 }));
    expect(back).toEqual({ writer: "w1", files: [b, a, kept] });
    expect(readManifest('{"format":1,"writer":"abc","files":[{"sha256":"../../etc/passwd"}]}')).toEqual({
      writer: "abc",
      files: [],
    });
    expect(readManifest('{"format":2,"writer":"abc","files":[]}')).toBe("newer");
    expect(readManifest('{"format":1,"writer":"abc","files":[{"sha')).toBeNull();
  });
});
