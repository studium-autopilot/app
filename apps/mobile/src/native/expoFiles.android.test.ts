import { describe, expect, it, vi } from "vitest";
import type { AndroidStudentFolder } from "./documentFiles.android";

// Node has no expo-file-system; `tmp/…` isn't what these tests are about, and the student's folder is the stubbed module.
const handles = vi.hoisted(() => ({ opened: [] as { uri: string; mode: string; written: number[][]; closed: boolean }[] }));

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
  return { Directory: Stub, File: Stub, FileMode, Paths: { cache: { uri: "file:///data/user/0/app/cache/" }, info: () => ({ exists: false }) } };
});

const { contentUri, createAndroidFiles, createExpoFiles, folderLocation } = await import("./expoFiles.android");

const CACHE = "file:///data/user/0/app/cache/";
const TREE = "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FStudium%20Autopilot";

function stubFolder(present: Set<string>, tree: string | null = TREE): AndroidStudentFolder & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    treeUri: () => tree,
    info: async (location) => (calls.push(`info ${location}`), present.has(location) ? { directory: false, size: 3, modifiedAt: 7, local: true } : null),
    stat: async () => ({ size: 3, modifiedAt: 7 }),
    ensureLocal: async () => "local",
    makeDirectory: async (location) => void calls.push(`mkdir ${location}`),
    place: async (from, to) => void calls.push(`place ${from} → ${to}`),
    placeNew: async (from, to) => {
      if (present.has(to)) throw new Error("placeNew: the name is taken");
      calls.push(`placeNew ${from} → ${to}`);
    },
    remove: async (location) => void calls.push(`remove ${location}`),
    removeEmptyDirectory: async (location) => void calls.push(`rmdir ${location}`),
    list: async () => [{ name: "B110 Folien.pdf", directory: false }],
    sha256: async (location) => `sha of ${location}`,
    readBytes: async () => new Uint8Array([9]),
  };
}

describe("paths of the student's folder on Android", () => {
  it("maps Documents/ and Device/ onto the picked folder, keeps tmp/ in the app and refuses the rest", () => {
    expect(folderLocation("Documents")).toBe("");
    expect(folderLocation("Documents/B110 Mikro/B110 Folien.pdf")).toBe("B110 Mikro/B110 Folien.pdf");
    expect(folderLocation("Device/B110 Mikro")).toBe("B110 Mikro");
    expect(folderLocation("tmp/document-sync/1.part")).toBeNull();
    expect(() => folderLocation("iCloud/B110 Mikro")).toThrow("iCloud Drive is off");
    expect(() => folderLocation("Sync/state.json")).toThrow();
  });

  it("names a file by its content URI in the picked tree, as DocumentsContract builds it", () => {
    expect(contentUri(TREE, "B110 Mikro/B110 Folien.pdf")).toBe(
      `${TREE}/document/primary%3ADocuments%2FStudium%20Autopilot%2FB110%20Mikro%2FB110%20Folien.pdf`,
    );
    expect(contentUri(TREE, "")).toBe(`${TREE}/document/primary%3ADocuments%2FStudium%20Autopilot`);
    // The root of a volume: its id ends with ":", and an item's path follows without a "/".
    expect(contentUri("content://com.android.externalstorage.documents/tree/1A2B-3C4D%3A", "x.pdf")).toBe(
      "content://com.android.externalstorage.documents/tree/1A2B-3C4D%3A/document/1A2B-3C4D%3Ax.pdf",
    );
    const files = createAndroidFiles(stubFolder(new Set()), CACHE);
    expect(files.uri("Documents/a b.pdf")).toBe(`${TREE}/document/primary%3ADocuments%2FStudium%20Autopilot%2Fa%20b.pdf`);
    expect(files.uri("tmp/document-sync/1.part")).toBe(`${CACHE}tmp/document-sync/1.part`);
    expect(createAndroidFiles(stubFolder(new Set(), null), CACHE).uri("Documents/a.pdf")).toBe("");
  });
});

describe("Android's AppFileSystem on the module", () => {
  it("moves a finished download in from the app's cache and moves files inside the folder", async () => {
    const folder = stubFolder(new Set());
    const files = createAndroidFiles(folder, CACHE);
    await files.move("tmp/document-sync/1.part", "Documents/B110 Mikro/B110 Folien.pdf");
    await files.move("Documents/B110 Mikro/B110 Folien.pdf", "Documents/B110 Mikro/Kapitel 1/B110 Folien.pdf");
    expect(folder.calls).toEqual([
      `place ${CACHE}tmp/document-sync/1.part → B110 Mikro/B110 Folien.pdf`,
      "place B110 Mikro/B110 Folien.pdf → B110 Mikro/Kapitel 1/B110 Folien.pdf",
    ]);
    await expect(files.move("Documents/B110 Mikro/x.pdf", "tmp/x.pdf")).rejects.toThrow("out of the student's folder");
  });

  it("adds a picked file only to a free name in the folder", async () => {
    const folder = stubFolder(new Set(["B110 Mikro/Altklausur.pdf"]));
    const files = createAndroidFiles(folder, CACHE);
    await expect(files.addFile(`${CACHE}DocumentPicker/1/Altklausur.pdf`, "Documents/B110 Mikro/Altklausur.pdf")).rejects.toThrow("taken");
    await expect(files.addFile(`${CACHE}DocumentPicker/1/Altklausur.pdf`, "tmp/x.pdf")).rejects.toThrow();
    await files.addFile(`${CACHE}DocumentPicker/1/Blatt.pdf`, "Documents/B110 Mikro/Blatt.pdf");
    // The check and the move are one step in the module (placeNew), never an info, then a place.
    expect(folder.calls).toEqual([`placeNew ${CACHE}DocumentPicker/1/Blatt.pdf → B110 Mikro/Blatt.pdf`]);
  });

  it("reads, hashes and stats the student's files through the module", async () => {
    const files = createAndroidFiles(stubFolder(new Set(["a.pdf"])), CACHE);
    expect(await files.exists("Documents/a.pdf")).toBe(true);
    expect(await files.exists("Documents/b.pdf")).toBe(false);
    expect(await files.size("Documents/a.pdf")).toBe(3);
    expect(await files.modifiedAt("Documents/a.pdf")).toBe(7);
    expect(await files.hashFile("Documents/a.pdf")).toBe("sha of a.pdf");
    expect(await files.stat("Documents/a.pdf")).toEqual({ size: 3, modifiedAt: 7 });
    expect(await files.readBytes("Documents/a.pdf")).toEqual(new Uint8Array([9]));
    expect(await files.list("Documents")).toEqual([{ name: "B110 Folien.pdf", directory: false }]);
  });

  it("writes only under tmp/: the student's folder gets files only whole, through place", async () => {
    const files = createAndroidFiles(stubFolder(new Set()), CACHE);
    await expect(files.writeBytes("Documents/a.pdf", new Uint8Array([1]))).rejects.toThrow("outside tmp/");
    await expect(files.openWriter("Documents/a.pdf")).rejects.toThrow("outside tmp/");
    await expect(files.removeTree("Documents/B110 Mikro")).rejects.toThrow("outside tmp/");
  });

  it("refuses a folder without the module's Android half", () => {
    const { stat: _stat, readBytes: _read, treeUri: _tree, ...iosShaped } = stubFolder(new Set());
    expect(() => createExpoFiles({ folder: iosShaped })).toThrow("Android half");
  });
});

describe("a download written in chunks on Android", () => {
  it("goes through one open handle, and a chunk after close is refused", async () => {
    handles.opened.splice(0);
    const writer = await createAndroidFiles(stubFolder(new Set()), CACHE).openWriter("tmp/document-sync/1.part");
    await writer.write(new Uint8Array([1, 2]));
    await writer.write(new Uint8Array([3]));
    await writer.close();
    await expect(writer.write(new Uint8Array([4]))).rejects.toThrow("closed");
    expect(handles.opened).toEqual([{ uri: `${CACHE}tmp/document-sync/1.part`, mode: "w", written: [[1, 2], [3]], closed: true }]);
  });
});
