import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DownloadOutcome, FileRow } from "../../state/documents";
import { useFileActions } from "./useFileActions";

const stub = vi.hoisted(() => ({
  markDocumentsSeen: vi.fn(async (_ids: readonly string[]) => undefined),
  prepareFile: vi.fn(async (_id: string) => "ready" as const),
  openDocument: vi.fn(async (_uri: string): Promise<"opened" | "missing" | "unsupported" | "busy"> => "opened"),
  toast: vi.fn((_message: { text: string; action?: { label: string; onPress: () => void } }) => undefined),
  downloadDocument: vi.fn(async (_id: string): Promise<DownloadOutcome> => "done"),
  file: vi.fn((_id: string): FileRow | null => null),
}));
vi.mock("expo-router", () => ({ router: { push: () => undefined } }));
vi.mock("react-native", () => ({ Linking: { openURL: async () => undefined } }));
vi.mock("../../state/store", () => ({
  useActions: () => ({
    documents: {
      markDocumentsSeen: stub.markDocumentsSeen,
      prepareFile: stub.prepareFile,
      downloadDocument: stub.downloadDocument,
    },
  }),
  useSnapshotReader: () => () => ({ documents: { file: stub.file } }),
}));
vi.mock("../../ui", () => ({ useToast: () => stub.toast }));
vi.mock("../../platform/openDocument", () => ({ openDocument: stub.openDocument, shareDocuments: async () => 0 }));

const NEW_FILE: FileRow = {
  id: "f1",
  title: "Kapitel 3",
  fileName: "S100 Kapitel 3.pdf",
  extension: "pdf",
  sizeBytes: 1000,
  modifiedOn: "2026-11-10",
  state: "new",
  newVersion: null,
  removedInIlias: false,
  uri: "file:///app/Documents/S100%20Mathe/S100%20Kapitel%203.pdf",
  moduleCode: null,
  iliasUrl: null,
  description: "",
  properties: [],
  change: null,
  topFolderId: "m1",
};

describe("useFileActions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks a new file seen only when the viewer actually opened it, never on missing, unsupported or busy", async () => {
    const actions = useFileActions();
    await actions.open(NEW_FILE);
    expect(stub.markDocumentsSeen).toHaveBeenCalledWith(["f1"]);
    stub.markDocumentsSeen.mockClear();

    for (const outcome of ["missing", "unsupported", "busy"] as const) {
      stub.openDocument.mockResolvedValueOnce(outcome);
      await actions.open(NEW_FILE);
      expect(stub.markDocumentsSeen, outcome).not.toHaveBeenCalled();
    }
    expect(stub.toast).toHaveBeenCalledTimes(2);
  });
});

describe("a tap on a file that isn't on the device yet", () => {
  const remote = (id: string): FileRow => ({ ...NEW_FILE, id, state: "remote", uri: null });
  const loaded = (id: string): FileRow => ({ ...NEW_FILE, id, uri: `file:///${id}.pdf` });
  /** The download takes `ms`. */
  const takes = (ms: number) =>
    stub.downloadDocument.mockImplementationOnce(() => new Promise((done) => setTimeout(() => done("done"), ms)));
  const texts = () => stub.toast.mock.calls.map(([message]) => message.text);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    stub.file.mockImplementation(loaded);
  });
  afterEach(() => void vi.useRealTimers());

  it("opens the file once it is loaded (bug: it took a second tap), quietly when that is soon", async () => {
    takes(300);
    const tap = useFileActions().open(remote("a"));
    await vi.advanceTimersByTimeAsync(300);
    await tap;
    expect(stub.openDocument).toHaveBeenCalledWith("file:///a.pdf");
    expect(stub.markDocumentsSeen).toHaveBeenCalledWith(["a"]);
    expect(texts()).toEqual([]);
  });

  it("also opens one the sync is already loading, and says that it loads when it takes a moment", async () => {
    takes(3_000);
    const tap = useFileActions().open({ ...remote("a"), state: "downloading" });
    await vi.advanceTimersByTimeAsync(3_000);
    await tap;
    expect(texts()).toEqual(["Wird geladen …"]);
    expect(stub.openDocument).toHaveBeenCalledTimes(1);
  });

  it("offers it instead of opening it over what the student does by then: after 10 seconds or a later tap", async () => {
    takes(12_000);
    const late = useFileActions().open(remote("a"));
    await vi.advanceTimersByTimeAsync(12_000);
    await late;
    expect(stub.openDocument).not.toHaveBeenCalled();
    const offer = stub.toast.mock.calls.at(-1)?.[0];
    expect(offer?.text).toBe("„Kapitel 3“ ist geladen.");
    offer?.action?.onPress();
    await vi.advanceTimersByTimeAsync(0);
    expect(stub.openDocument).toHaveBeenCalledWith("file:///a.pdf");

    stub.openDocument.mockClear();
    takes(2_000);
    takes(1_000);
    const taps = [useFileActions().open(remote("b")), useFileActions().open(remote("c"))];
    await vi.advanceTimersByTimeAsync(2_000);
    await Promise.all(taps);
    expect(stub.openDocument.mock.calls).toEqual([["file:///c.pdf"]]);
  });

  it("doesn't open one over the file its offer just opened (bug: the offer was no tap)", async () => {
    takes(1_000);
    takes(3_000);
    const taps = [useFileActions().open(remote("a")), useFileActions().open(remote("b"))];
    await vi.advanceTimersByTimeAsync(1_000);
    stub.toast.mock.calls.at(-1)?.[0].action?.onPress();
    await vi.advanceTimersByTimeAsync(2_000);
    await Promise.all(taps);
    expect(stub.openDocument.mock.calls).toEqual([["file:///a.pdf"]]);
    expect(stub.toast.mock.calls.at(-1)?.[0].action?.label).toBe("Öffnen");
  });

  it("offers a file iOS fetches back from iCloud when another was opened meanwhile (bug: it opened over that one)", async () => {
    stub.prepareFile.mockImplementationOnce(() => new Promise((done) => setTimeout(() => done("ready"), 5_000)));
    const first = useFileActions().open(loaded("a"));
    await vi.advanceTimersByTimeAsync(1_000);
    await useFileActions().open(loaded("b"));
    await vi.advanceTimersByTimeAsync(4_000);
    await first;
    expect(stub.openDocument.mock.calls).toEqual([["file:///b.pdf"]]);
    expect(texts()).toEqual(["„Kapitel 3“ ist geladen."]);
  });
});
