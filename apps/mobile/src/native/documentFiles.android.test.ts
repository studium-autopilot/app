import { describe, expect, it, vi } from "vitest";

// Node has no native module: the binding is tested on a fake of the module's Android half (`fakeModule`).
vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));

const { androidDocumentFiles, excludeFromBackup, iCloudDrive, openInApp, pageTexts, shareTogether } = await import("./documentFiles.android");

type Native = Parameters<typeof androidDocumentFiles>[0];

type Fake = Native & { calls: string[]; marker: boolean; opened: "opened" | "missing" | "unsupported" | Error };

function fakeModule(state: Awaited<ReturnType<Native["folder"]>>): Fake {
  const calls: string[] = [];
  const fake = {
    calls,
    marker: false,
    pickFolder: async () => ({ kind: "picked" as const, uri: "content://com.android.externalstorage.documents/tree/primary%3ADocuments", name: "Documents" }),
    folder: async () => state,
    removeLeftovers: async () => (calls.push("removeLeftovers"), { removed: 0, restored: 0 }),
    hasDeviceMarker: async () => fake.marker,
    setDeviceMarker: async () => (fake.marker = true),
    info: async (location: string) => (calls.push(`info ${location}`), null),
    stat: async () => null,
    ensureLocal: async () => "local" as const,
    makeDirectory: async () => undefined,
    place: async (from: string, to: string) => void calls.push(`place ${from} ${to}`),
    remove: async () => undefined,
    removeEmptyDirectory: async () => undefined,
    list: async () => [],
    sha256: async () => "",
    readBytes: async () => new Uint8Array([1, 2]),
    opened: "opened" as "opened" | "missing" | "unsupported" | Error,
    openDocument: async (uri: string) => {
      calls.push(`openDocument ${uri}`);
      if (fake.opened instanceof Error) throw fake.opened;
      return fake.opened;
    },
    shareFiles: async (uris: string[]) => (calls.push(`shareFiles ${uris.join(" | ")}`), uris.length > 0),
    pageTexts: async () => null,
  };
  return fake;
}

const READY = { kind: "ready" as const, uri: "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FStudium%20Autopilot", name: "Studium Autopilot" };

describe("Android's document-files binding", () => {
  it("keeps what Android has no counterpart for as a binary without it: no backup exclusion, no iCloud Drive (F-5)", async () => {
    await expect(excludeFromBackup(["content://x"])).resolves.toBeUndefined();
    expect(iCloudDrive).toBeNull();
  });

  it("has no page text without the module", async () => {
    await expect(pageTexts("Folien.pdf")).resolves.toBe("unavailable");
  });

  it("has no opening or sharing without the module", () => {
    expect(openInApp).toBeNull();
    expect(shareTogether).toBeNull();
  });

  it("knows the picked tree once the state or a pick named it, for content URIs", async () => {
    const bound = androidDocumentFiles(fakeModule(READY));
    expect(bound.studentFolder.treeUri()).toBeNull();
    await bound.folderChoice.state();
    expect(bound.studentFolder.treeUri()).toBe(READY.uri);
    await bound.folderChoice.pick();
    expect(bound.studentFolder.treeUri()).toBe("content://com.android.externalstorage.documents/tree/primary%3ADocuments");
    const lost = androidDocumentFiles(fakeModule({ kind: "lost", uri: READY.uri }));
    await lost.folderChoice.state();
    expect(lost.studentFolder.treeUri()).toBeNull();
  });

  it("reads the device marker without the folder's grant and says the folder can't be read yet, so only the files' check waits", async () => {
    for (const state of [{ kind: "none" as const }, { kind: "lost" as const, uri: READY.uri }]) {
      const { deviceMarker } = androidDocumentFiles(fakeModule(state));
      await expect(deviceMarker.present()).resolves.toBe(false);
      await expect(deviceMarker.folder?.()).resolves.toBeNull();
    }
    const native = fakeModule(READY);
    const { deviceMarker } = androidDocumentFiles(native);
    await expect(deviceMarker.present()).resolves.toBe(false);
    await expect(deviceMarker.folder?.()).resolves.toBe(READY.uri);
    await deviceMarker.set();
    await expect(deviceMarker.present()).resolves.toBe(true);
  });

  it("hands the module's bytes on as a Uint8Array", async () => {
    const { studentFolder } = androidDocumentFiles(fakeModule(READY));
    expect(await studentFolder.readBytes("a.pdf")).toEqual(new Uint8Array([1, 2]));
  });
});

const DOC = `${READY.uri}/document/primary%3ADocuments%2FStudium%20Autopilot%2FE230%20Macroeconomics%20II%2FReading%20List.pdf`;

describe("opening and sharing go to the module with the files' own URIs (A1-3)", () => {
  it("shares several documents in one sheet: every URI in one call, as chosen", async () => {
    const native = fakeModule(READY);
    const bound = androidDocumentFiles(native);
    const uris = [DOC, DOC.replace("Reading%20List", "Course%20Outline"), DOC.replace("Reading%20List", "Syllabus")];
    await expect(bound.shareTogether(uris)).resolves.toBe(true);
    expect(native.calls).toEqual([`shareFiles ${uris.join(" | ")}`]);
  });

  it("opens a document by its content URI and passes the module's answer on", async () => {
    const native = fakeModule(READY);
    const { openInApp: open } = androidDocumentFiles(native);
    await expect(open(DOC)).resolves.toBe("opened");
    expect(native.calls).toEqual([`openDocument ${DOC}`]);
    native.opened = "unsupported";
    await expect(open(DOC)).resolves.toBe("unsupported");
    native.opened = "missing";
    await expect(open(DOC)).resolves.toBe("missing");
  });

  it("calls a file missing only when the folder's grant is gone, and a refused URI unsupported", async () => {
    const native = fakeModule(READY);
    const { openInApp: open } = androidDocumentFiles(native);
    native.opened = Object.assign(new Error("No picked folder with a grant"), { code: "ERR_NO_FOLDER" });
    await expect(open(DOC)).resolves.toBe("missing");
    native.opened = Object.assign(new Error("Refused a path"), { code: "ERR_INVALID_PATH" });
    await expect(open("content://elsewhere/x.pdf")).resolves.toBe("unsupported");
  });
});

describe("what a killed run left is put back before anything else touches the folder (F-2)", () => {
  it("sweeps once per start, before the first operation, and holds every operation until it is done", async () => {
    const native = fakeModule(READY);
    let finish = () => undefined as void;
    native.removeLeftovers = () =>
      new Promise((resolve) => {
        native.calls.push("removeLeftovers");
        finish = () => resolve({ removed: 1, restored: 1 });
      });
    const { studentFolder } = androidDocumentFiles(native);
    const first = studentFolder.info("B110 Mikro/B110 Folien.pdf");
    const second = studentFolder.place("file:///data/user/0/app/cache/tmp/1.part", "B110 Mikro/B110 Skript.pdf");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(native.calls).toEqual(["removeLeftovers"]);
    finish();
    await Promise.all([first, second]);
    await studentFolder.info("B110 Mikro/B110 Folien.pdf");
    expect(native.calls).toEqual([
      "removeLeftovers",
      "info B110 Mikro/B110 Folien.pdf",
      "place file:///data/user/0/app/cache/tmp/1.part B110 Mikro/B110 Skript.pdf",
      "info B110 Mikro/B110 Folien.pdf",
    ]);
  });

  it("sweeps again before the next operation while there is no folder, and after every pick", async () => {
    const native = fakeModule({ kind: "none" });
    let folder = false;
    native.removeLeftovers = async () => {
      native.calls.push("removeLeftovers");
      if (!folder) throw Object.assign(new Error("No picked folder with a grant"), { code: "ERR_NO_FOLDER" });
      return { removed: 0, restored: 0 };
    };
    const { studentFolder, folderChoice } = androidDocumentFiles(native);
    await studentFolder.info("a.pdf");
    folder = true;
    await studentFolder.info("a.pdf");
    await studentFolder.info("a.pdf");
    await folderChoice.pick();
    await studentFolder.info("a.pdf");
    expect(native.calls).toEqual(["removeLeftovers", "info a.pdf", "removeLeftovers", "info a.pdf", "info a.pdf", "removeLeftovers", "info a.pdf"]);
  });

  it("leaves another failure of the sweep for the next start instead of stopping the app", async () => {
    const native = fakeModule(READY);
    native.removeLeftovers = async () => {
      native.calls.push("removeLeftovers");
      throw Object.assign(new Error("The folder's storage failed to rename an item"), { code: "ERR_FILE_OPERATION" });
    };
    const { studentFolder } = androidDocumentFiles(native);
    await studentFolder.info("a.pdf");
    await studentFolder.info("a.pdf");
    expect(native.calls).toEqual(["removeLeftovers", "info a.pdf", "info a.pdf"]);
  });
});

describe("sharing with the module (A1-3: Teilen with two documents did nothing)", () => {
  it("shares every chosen document through the module in one sheet, not one file at a time through expo-sharing", async () => {
    vi.resetModules();
    const shared: string[][] = [];
    vi.doMock("expo", () => ({
      requireOptionalNativeModule: () => ({
        removeLeftovers: async () => ({ removed: 0, restored: 0 }),
        shareFiles: async (uris: string[]) => (shared.push(uris), true),
      }),
    }));
    const binding = await import("./documentFiles.android");
    const uris = [DOC, DOC.replace("Reading%20List", "Course%20Outline")];
    expect(binding.shareTogether).not.toBeNull();
    await expect(binding.shareTogether?.(uris)).resolves.toBe(true);
    expect(shared).toEqual([uris]);
    vi.doUnmock("expo");
  });
});

describe("the sweep at start", () => {
  it("runs as the binding loads, before anything asks for a file", async () => {
    vi.resetModules();
    const calls: string[] = [];
    vi.doMock("expo", () => ({
      requireOptionalNativeModule: () => ({ removeLeftovers: async () => (calls.push("removeLeftovers"), { removed: 0, restored: 1 }) }),
    }));
    await import("./documentFiles.android");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toEqual(["removeLeftovers"]);
    vi.doUnmock("expo");
  });
});

describe("PDF page text (A5)", () => {
  it("passes the module's pages on and makes a file it can't read, or a failure, \"unavailable\" as on iOS", async () => {
    vi.resetModules();
    const asked: string[] = [];
    const answers: (string[] | null | Error)[] = [["Kapitel III", "", "Fristen"], null, new Error("PDFium failed")];
    vi.doMock("expo", () => ({
      requireOptionalNativeModule: () => ({
        removeLeftovers: async () => ({ removed: 0, restored: 0 }),
        pageTexts: async (uri: string) => {
          asked.push(uri);
          const answer = answers.shift();
          if (answer instanceof Error) throw answer;
          return answer;
        },
      }),
    }));
    const binding = await import("./documentFiles.android");
    await expect(binding.pageTexts(DOC)).resolves.toEqual(["Kapitel III", "", "Fristen"]);
    await expect(binding.pageTexts("file:///data/user/0/app/cache/tmp/1.part")).resolves.toBe("unavailable");
    await expect(binding.pageTexts(DOC)).resolves.toBe("unavailable");
    expect(asked).toEqual([DOC, "file:///data/user/0/app/cache/tmp/1.part", DOC]);
    vi.doUnmock("expo");
  });
});

describe("placeNew: a picked file only where nothing is", () => {
  it("is the module's one step where the binary has it, and a check before place in a binary before it", async () => {
    const withIt = fakeModule(READY);
    const placedNew: string[] = [];
    const { studentFolder } = androidDocumentFiles({ ...withIt, placeNew: async (from: string, to: string) => void placedNew.push(`${from} ${to}`) });
    await studentFolder.placeNew("file:///data/user/0/app/cache/DocumentPicker/1/a.pdf", "B110 Mikro/a.pdf");
    expect(placedNew).toEqual(["file:///data/user/0/app/cache/DocumentPicker/1/a.pdf B110 Mikro/a.pdf"]);
    expect(withIt.calls).not.toContain("place file:///data/user/0/app/cache/DocumentPicker/1/a.pdf B110 Mikro/a.pdf");

    const older = fakeModule(READY);
    await androidDocumentFiles(older).studentFolder.placeNew("file:///data/user/0/app/cache/DocumentPicker/1/a.pdf", "B110 Mikro/a.pdf");
    expect(older.calls.slice(-2)).toEqual(["info B110 Mikro/a.pdf", "place file:///data/user/0/app/cache/DocumentPicker/1/a.pdf B110 Mikro/a.pdf"]);
    older.info = async () => ({ directory: false, size: 1, modifiedAt: 1, local: true });
    await expect(androidDocumentFiles(older).studentFolder.placeNew("file:///x/a.pdf", "B110 Mikro/a.pdf")).rejects.toThrow("taken");
  });
});
