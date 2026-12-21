import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FileRow } from "../../state/documents";
import { useFileActions } from "./useFileActions";

const stub = vi.hoisted(() => ({
  markDocumentsSeen: vi.fn(async (_ids: readonly string[]) => undefined),
  prepareFile: vi.fn(async (_id: string) => "ready" as const),
  openDocument: vi.fn(async (_uri: string): Promise<"opened" | "missing" | "unsupported" | "busy"> => "opened"),
  toast: vi.fn((_message: { text: string }) => undefined),
}));
vi.mock("expo-router", () => ({ router: { push: () => undefined } }));
vi.mock("react-native", () => ({ Linking: { openURL: async () => undefined } }));
vi.mock("../../state/store", () => ({
  useActions: () => ({ documents: { markDocumentsSeen: stub.markDocumentsSeen, prepareFile: stub.prepareFile } }),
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
