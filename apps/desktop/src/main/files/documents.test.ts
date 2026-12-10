import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DISK_IO, createMainFiles, type MoveIo } from "./documents";
import { isStagingName } from "./staging";

let base: string;
let documents: string;
let tmp: string;
let attachments: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-files-"));
  documents = join(base, "Documents", "Studium Autopilot");
  tmp = join(base, "tmp");
  attachments = join(base, "Temp", "postfach");
  for (const folder of [documents, tmp]) mkdirSync(folder, { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

const exdev = () => Object.assign(new Error("cross-device link not permitted"), { code: "EXDEV" });

/** Documents on another drive than the app data: a rename out of `tmp` fails as Windows fails it across volumes. */
const acrossDrives: MoveIo = {
  ...DISK_IO,
  async rename(from, to) {
    if (from.startsWith(tmp)) throw exdev();
    await rename(from, to);
  },
};

/**
 * A volume as NTFS keeps it, on any system: the Mark-of-the-Web and the hidden attribute belong to a file and go with a rename,
 * not with a copy. `seen` records, at each change of the hidden attribute, the file's size then.
 */
function trackedVolume(options: { crossDrives: boolean; keepsStreams?: boolean }) {
  const marked = new Set<string>();
  const hidden = new Set<string>();
  const seen: { hidden: boolean; name: string; size: number }[] = [];
  const io: MoveIo = {
    async rename(from, to) {
      if (options.crossDrives && from.startsWith(tmp)) throw exdev();
      await rename(from, to);
      for (const set of [marked, hidden]) {
        set.delete(to);
        if (set.delete(from)) set.add(to);
      }
    },
    async markFromInternet(full) {
      if (options.keepsStreams === false) return false;
      marked.add(full);
      return true;
    },
    isFromInternet: async (full) => marked.has(full),
    async setHidden(full, on) {
      seen.push({ hidden: on, name: basename(full), size: statSync(full).size });
      if (on) hidden.add(full);
      else hidden.delete(full);
    },
  };
  return { io, marked, hidden, seen };
}

const FOLIEN = "Documents/S100 Mathe/S100 Folien.pdf";
const folien = () => join(documents, "S100 Mathe", "S100 Folien.pdf");

describe("documents arriving in the student's folder", () => {
  it("arrive when the folder is on another drive than the downloads: copied, put in place in one step, the download gone", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, acrossDrives);
    await files.writeBytes("tmp/document-sync/a.part", new Uint8Array([37, 80, 68, 70]));
    await files.move("tmp/document-sync/a.part", FOLIEN);
    expect(readFileSync(folien(), "latin1")).toBe("%PDF");
    expect(existsSync(join(tmp, "document-sync", "a.part"))).toBe(false);
    expect(readdirSync(join(documents, "S100 Mathe"))).toEqual(["S100 Folien.pdf"]);

    // A new version replaces the file, as a rename does.
    await files.writeBytes("tmp/document-sync/b.part", new Uint8Array([37, 80, 68, 70, 50]));
    await files.move("tmp/document-sync/b.part", FOLIEN);
    expect(readFileSync(folien(), "latin1")).toBe("%PDF2");
    expect(readdirSync(join(documents, "S100 Mathe"))).toEqual(["S100 Folien.pdf"]);
  });

  it("leave nothing half-copied behind when putting it in place fails, and keep the download", async () => {
    const failing: MoveIo = { ...DISK_IO, rename: async () => Promise.reject(exdev()) };
    const files = createMainFiles({ documents, tmp, attachments }, failing);
    await files.writeBytes("tmp/a.part", new Uint8Array([1, 2]));
    await expect(files.move("tmp/a.part", "Documents/S100 Folien.pdf")).rejects.toThrow();
    expect(readdirSync(documents)).toEqual([]);
    expect(existsSync(join(tmp, "a.part"))).toBe(true);
  });

  for (const crossDrives of [false, true]) {
    it(`carry the Mark-of-the-Web the moment they show there, new or a new version (${crossDrives ? "another drive" : "same drive"})`, async () => {
      const volume = trackedVolume({ crossDrives });
      const files = createMainFiles({ documents, tmp, attachments }, volume.io);
      for (const [part, bytes] of [["tmp/document-sync/a.part", [1]], ["tmp/document-sync/b.part", [1, 2]]] as const) {
        await files.writeBytes(part, new Uint8Array(bytes));
        await files.move(part, FOLIEN);
        expect(volume.marked.has(folien()), part).toBe(true);
        expect(statSync(folien()).size).toBe(bytes.length);
      }
      // Nothing visible in the folder is left hidden, and nothing hidden is left.
      expect(volume.hidden.size).toBe(0);
      expect(readdirSync(join(documents, "S100 Mathe"))).toEqual(["S100 Folien.pdf"]);
    });
  }

  it("arrive on a volume that keeps no streams (FAT32, exFAT, a share) too, only without the mark", async () => {
    for (const crossDrives of [false, true]) {
      const volume = trackedVolume({ crossDrives, keepsStreams: false });
      const files = createMainFiles({ documents, tmp, attachments }, volume.io);
      await files.writeBytes("tmp/a.part", new Uint8Array([37, 80, 68, 70]));
      await files.move("tmp/a.part", FOLIEN);
      expect(readFileSync(folien(), "latin1")).toBe("%PDF");
      expect(volume.marked.size).toBe(0);
    }
  });

  it("copy across drives into a staging file that is hidden before its first byte and until it is complete", async () => {
    const volume = trackedVolume({ crossDrives: true });
    const files = createMainFiles({ documents, tmp, attachments }, volume.io);
    await files.writeBytes("tmp/a.part", new Uint8Array(4096));
    await files.move("tmp/a.part", FOLIEN);
    expect(volume.seen.map(({ hidden, size }) => ({ hidden, size }))).toEqual([
      { hidden: true, size: 0 },
      { hidden: false, size: 4096 },
    ]);
    expect(volume.seen.every(({ name }) => isStagingName(name))).toBe(true);
  });

  it("leave a file moved within the folder as it is: only a download is marked", async () => {
    const volume = trackedVolume({ crossDrives: false });
    const files = createMainFiles({ documents, tmp, attachments }, volume.io);
    await files.writeBytes("tmp/a.part", new Uint8Array([1]));
    await files.move("tmp/a.part", "Documents/a.pdf");
    volume.marked.clear();
    await files.move("Documents/a.pdf", "Documents/S100 Mathe/a.pdf");
    expect(volume.marked.size).toBe(0);
  });

  it("mark a download the sync keeps in place, as its move would; one marked already keeps its mark and its time", async () => {
    const volume = trackedVolume({ crossDrives: false });
    const writes: string[] = [];
    const io: MoveIo = { ...volume.io, markFromInternet: async (full) => (writes.push(full), volume.io.markFromInternet(full)) };
    const files = createMainFiles({ documents, tmp, attachments }, io);
    // Copied in from another PC or a backup with the bytes ILIAS sends, but without a mark.
    mkdirSync(join(documents, "S100 Mathe"));
    writeFileSync(folien(), "%PDF");
    await files.adopt(FOLIEN);
    expect(volume.marked.has(folien())).toBe(true);
    await files.adopt(FOLIEN);
    expect(writes).toEqual([folien()]);
    // Nothing there: no stream that would make an empty file. Outside the student's folder: refused.
    await files.adopt("Documents/S100 Mathe/S100 Skript.pdf");
    expect(readdirSync(join(documents, "S100 Mathe"))).toEqual(["S100 Folien.pdf"]);
    await files.writeBytes("tmp/a.part", new Uint8Array([1]));
    await expect(files.adopt("tmp/a.part")).rejects.toThrow();
    expect(writes).toEqual([folien()]);
  });
});

const zoneOf = (full: string) => readFileSync(`${full}:Zone.Identifier`, "utf8");
const attributesOf = (full: string) => execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "attrib.exe"), [full], { encoding: "utf8" }).slice(0, 12);

describe.skipIf(process.platform !== "win32")("on Windows' own disk", () => {
  it("a download in the folder carries Zone.Identifier with ZoneId=3 and nothing more, on the same drive or copied across", async () => {
    for (const io of [DISK_IO, acrossDrives]) {
      const files = createMainFiles({ documents, tmp, attachments }, io);
      await files.writeBytes("tmp/a.part", new Uint8Array([37, 80, 68, 70]));
      await files.move("tmp/a.part", FOLIEN);
      expect(zoneOf(folien())).toBe("[ZoneTransfer]\r\nZoneId=3\r\n");
      expect(attributesOf(folien())).not.toContain("H");
      rmSync(folien());
    }
  });

  it("a download kept in place carries the same Zone.Identifier", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, DISK_IO);
    writeFileSync(join(documents, "a.pdf"), "%PDF");
    await files.adopt("Documents/a.pdf");
    expect(zoneOf(join(documents, "a.pdf"))).toBe("[ZoneTransfer]\r\nZoneId=3\r\n");
  });

  it("the staging file is hidden (attribute read back) while the copy fills it", async () => {
    const reads: string[] = [];
    const io: MoveIo = {
      ...acrossDrives,
      async setHidden(full, on) {
        if (!on) reads.push(attributesOf(full));
        await DISK_IO.setHidden(full, on);
        if (on) reads.push(attributesOf(full));
      },
    };
    const files = createMainFiles({ documents, tmp, attachments }, io);
    await files.writeBytes("tmp/a.part", new Uint8Array(4096));
    await files.move("tmp/a.part", FOLIEN);
    expect(reads).toHaveLength(2);
    for (const read of reads) expect(read).toContain("H");
    expect(attributesOf(folien())).not.toContain("H");
  });
});
