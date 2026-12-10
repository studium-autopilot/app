import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnFileRow } from "../../state/documents";
import { useOwnFileActions } from "./useOwnFileActions";

// As `useFileActions.test.ts`: Node has neither React context nor the native viewer, so the store, the toast and the viewer are stubbed.
const stub = vi.hoisted(() => ({
  prepareOwnFile: vi.fn(async (_path: string): Promise<"ready" | "pending" | "missing" | "failed"> => "ready"),
  openDocument: vi.fn(async (_uri: string): Promise<"opened" | "missing" | "unsupported" | "busy"> => "opened"),
  shareDocuments: vi.fn(async (_uris: readonly string[]) => 1),
  toast: vi.fn((_message: { text: string }) => undefined),
}));
vi.mock("../../state/store", () => ({ useActions: () => ({ prepareOwnFile: stub.prepareOwnFile }) }));
vi.mock("../../ui/Toast", () => ({ useToast: () => stub.toast }));
vi.mock("../../ui/openDocument", () => ({ openDocument: stub.openDocument, shareDocuments: stub.shareDocuments }));

const FILE: OwnFileRow = { path: "Documents/S100 Mathe/Altklausur WS25.pdf", uri: "file:///icloud/S100%20Mathe/Altklausur%20WS25.pdf", name: "Altklausur WS25.pdf", folder: "", folderTitles: [] };

// Orchestrator, 16.11.: "Eigene Dateien" ignored what opening came to, so a file that didn't open said nothing.
describe("opening an own file", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens it quietly once the viewer is up", async () => {
    await useOwnFileActions().open(FILE);
    expect(stub.openDocument).toHaveBeenCalledWith(FILE.uri);
    expect(stub.toast).not.toHaveBeenCalled();
  });

  it("says so when the file is gone or nothing here can show it, as the Unterlagen do", async () => {
    stub.openDocument.mockResolvedValueOnce("missing");
    await useOwnFileActions().open(FILE);
    expect(stub.toast).toHaveBeenLastCalledWith({ text: "Die Datei gibt es auf diesem Gerät nicht mehr." });
    stub.openDocument.mockResolvedValueOnce("unsupported");
    await useOwnFileActions().open(FILE);
    expect(stub.toast).toHaveBeenLastCalledWith({ text: "Diese Datei lässt sich hier nicht öffnen." });
  });

  it("says nothing for a tap while another file's viewer comes up", async () => {
    stub.openDocument.mockResolvedValueOnce("busy");
    await useOwnFileActions().open(FILE);
    expect(stub.toast).not.toHaveBeenCalled();
  });

  it("opens nothing while iCloud still fetches the file, and says why", async () => {
    stub.prepareOwnFile.mockResolvedValueOnce("pending");
    await useOwnFileActions().open(FILE);
    expect(stub.openDocument).not.toHaveBeenCalled();
    expect(stub.toast).toHaveBeenCalledWith({ text: "Die Datei ist noch nicht bereit. Versuch es gleich noch einmal." });
  });

  it("shares a ready file", async () => {
    await useOwnFileActions().share(FILE);
    expect(stub.shareDocuments).toHaveBeenCalledWith([FILE.uri]);
  });
});
