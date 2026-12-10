import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FileRow } from "../../state/documents";
import { useFileActions } from "./useFileActions";

// The hook only reads the store's actions and the toast; Node has neither React context nor the native viewer, so all three are stubbed.
const stub = vi.hoisted(() => ({
  markDocumentsSeen: vi.fn(async (_ids: readonly string[]) => undefined),
  prepareFile: vi.fn(async (_id: string) => "ready" as const),
  openDocument: vi.fn(async (_uri: string): Promise<"opened" | "missing" | "unsupported" | "busy"> => "opened"),
  toast: vi.fn((_message: { text: string }) => undefined),
}));
vi.mock("expo-router", () => ({ router: { push: () => undefined } }));
vi.mock("react-native", () => ({ Linking: { openURL: async () => undefined } }));
vi.mock("../../state/store", () => ({
  useActions: () => ({ markDocumentsSeen: stub.markDocumentsSeen, prepareFile: stub.prepareFile }),
}));
vi.mock("../../ui/Toast", () => ({ useToast: () => stub.toast }));
vi.mock("../../ui/openDocument", () => ({ openDocument: stub.openDocument, shareDocuments: async () => 0 }));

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

describe("opening a new file", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks it seen once the viewer is up", async () => {
    await useFileActions().open(NEW_FILE);
    expect(stub.markDocumentsSeen).toHaveBeenCalledWith(["f1"]);
    expect(stub.toast).not.toHaveBeenCalled();
  });

  it("keeps it new and says why when the file isn't on the device", async () => {
    stub.openDocument.mockResolvedValueOnce("missing");
    await useFileActions().open(NEW_FILE);
    expect(stub.markDocumentsSeen).not.toHaveBeenCalled();
    expect(stub.toast).toHaveBeenCalledWith({ text: "Die Datei gibt es auf diesem Gerät nicht mehr." });
  });

  it("keeps it new and says so when nothing here can show it", async () => {
    stub.openDocument.mockResolvedValueOnce("unsupported");
    await useFileActions().open(NEW_FILE);
    expect(stub.markDocumentsSeen).not.toHaveBeenCalled();
    expect(stub.toast).toHaveBeenCalledWith({ text: "Diese Datei lässt sich hier nicht öffnen." });
  });

  it("keeps a second new file new when its tap came while the first one's viewer was coming up (review r2)", async () => {
    stub.openDocument.mockResolvedValueOnce("busy");
    await useFileActions().open({ ...NEW_FILE, id: "f2", uri: "file:///app/Documents/S100%20Mathe/S100%20Kapitel%204.pdf" });
    expect(stub.markDocumentsSeen).not.toHaveBeenCalled();
    expect(stub.toast).not.toHaveBeenCalled();
  });
});
