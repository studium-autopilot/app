import { describe, expect, it, vi } from "vitest";
import type { FolderItem, StudentFolder } from "./documentFiles";
import { containerUri, createExpoFiles } from "./expoFiles";

// Node has no expo-file-system; the student's folder goes through the document-files module, stubbed below.
const handles = vi.hoisted(() => ({
  opened: [] as { uri: string; mode: string; written: number[][]; closed: boolean }[],
}));

vi.mock("expo-file-system", () => {
  class Stub {
    exists = false;
    constructor(readonly uri: string) {}
    create() {}
    async move() {}
    open(mode: string) {
      const handle = { uri: this.uri, mode, written: [] as number[][], closed: false };
      handles.opened.push(handle);
      return {
        writeBytes: async (bytes: Uint8Array) => {
          if (handle.closed) throw new Error("closed");
          handle.written.push([...bytes]);
        },
        close: () => void (handle.closed = true),
      };
    }
  }
  const FileMode = { WriteOnly: "w" };
  return {
    Directory: Stub,
    File: Stub,
    FileMode,
    Paths: {
      document: { uri: "file:///app/Documents/" },
      cache: { uri: "file:///app/Caches/" },
      info: () => ({ exists: false }),
    },
  };
});

function stubFolder(present: Set<string>): StudentFolder & { placed: [string, string][] } {
  const placed: [string, string][] = [];
  const item: FolderItem = { directory: false, size: 1, modifiedAt: 1, local: true };
  return {
    placed,
    info: async (location) => (present.has(location) ? item : null),
    ensureLocal: async () => "local",
    makeDirectory: async () => undefined,
    place: async (from, to) => void placed.push([from, to]),
    placeNew: async (from, to) => {
      if (present.has(to)) throw new Error("placeNew: the name is taken");
      placed.push([from, to]);
    },
    remove: async () => undefined,
    removeEmptyDirectory: async () => undefined,
    list: async () => [],
    sha256: async () => "",
  };
}

const PICKED = "file:///app/Caches/DocumentPicker/1/Altklausur.pdf";
const TARGET = "file:///app/Documents/S100%20Mathe/Altklausur.pdf";

describe("a file the student adds", () => {
  it("stays in the backup, unlike a download moved in from tmp/", async () => {
    const folder = stubFolder(new Set());
    const excluded: string[] = [];
    const files = createExpoFiles({ folder, excludeFromBackup: async (uris) => void excluded.push(...uris) });
    await files.addFile(PICKED, "Documents/S100 Mathe/Altklausur.pdf");
    expect(folder.placed).toEqual([[PICKED, TARGET]]);
    expect(excluded).toEqual([]);
    await files.move("tmp/document-sync/1.part", "Documents/S100 Mathe/S100 Folien.pdf");
    expect(excluded).toEqual(["file:///app/Documents/S100%20Mathe/S100%20Folien.pdf"]);
  });

  it("never replaces anything, and goes only into the student's folder", async () => {
    const folder = stubFolder(new Set([TARGET]));
    const files = createExpoFiles({ folder });
    await expect(files.addFile(PICKED, "Documents/S100 Mathe/Altklausur.pdf")).rejects.toThrow();
    await expect(files.addFile(PICKED, "tmp/Altklausur.pdf")).rejects.toThrow();
    expect(folder.placed).toEqual([]);
  });

  it("checks for a file at the target in the same step as the move, so one that appears in between is never replaced", async () => {
    const folder = stubFolder(new Set([TARGET]));
    // The check alone would find nothing: a file another app puts there in between must still stop the move.
    const files = createExpoFiles({ folder: { ...folder, info: async () => null } });
    await expect(files.addFile(PICKED, "Documents/S100 Mathe/Altklausur.pdf")).rejects.toThrow("taken");
    expect(folder.placed).toEqual([]);
  });
});

describe("a download written in chunks", () => {
  it("goes through one open handle, and a chunk after close is refused", async () => {
    handles.opened.splice(0);
    const writer = await createExpoFiles({ folder: stubFolder(new Set()) }).openWriter("tmp/document-sync/1.part");
    await writer.write(new Uint8Array([1, 2]));
    await writer.write(new Uint8Array([3]));
    await writer.close();
    await expect(writer.write(new Uint8Array([4]))).rejects.toThrow("closed");
    expect(handles.opened).toEqual([
      { uri: "file:///app/Caches/tmp/document-sync/1.part", mode: "w", written: [[1, 2], [3]], closed: true },
    ]);
  });
});

describe("a path's URI", () => {
  const roots = {
    documents: "file:///app/Documents/",
    device: "file:///app/Documents/",
    iCloud: null,
    cache: "file:///app/Caches/",
  };

  it("stays below its root: no empty, dot, backslash or control-character segment, and no root named by an object's prototype", () => {
    expect(containerUri("Documents/S100 Mathe/a.pdf", roots)).toBe("file:///app/Documents/S100%20Mathe/a.pdf");
    expect(containerUri("tmp/document-sync/1.part", roots)).toBe("file:///app/Caches/tmp/document-sync/1.part");
    const unsafe = ["Documents/a\\..\\x", "Documents/a\nb", "Documents/a\u007fb"];
    for (const path of [
      "Documents/../Library/x",
      "Documents/a/../../x",
      "Documents/./x",
      "Documents//x",
      "Documents/a/",
      "tmp/..",
      ...unsafe,
      "constructor/x",
      "__proto__/x",
      "toString",
    ]) {
      expect(() => containerUri(path, roots), path).toThrow();
    }
    expect(() => containerUri("iCloud/x", roots)).toThrow("iCloud Drive is off");
  });
});

describe("a download the sync keeps in place", () => {
  it("leaves the backup as one moved in from tmp/ does: in the device's folder only", async () => {
    const excluded: string[] = [];
    const files = createExpoFiles({
      folder: stubFolder(new Set()),
      excludeFromBackup: async (uris) => void excluded.push(...uris),
    });
    await files.adopt("Documents/S100 Mathe/S100 Folien.pdf");
    expect(excluded).toEqual(["file:///app/Documents/S100%20Mathe/S100%20Folien.pdf"]);
    files.setDocumentsRoot("icloud", "file:///iCloud/Documents/");
    await files.adopt("Documents/S100 Mathe/S100 Folien.pdf");
    expect(excluded).toHaveLength(1);
  });
});
