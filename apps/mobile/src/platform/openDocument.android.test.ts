import { beforeEach, describe, expect, it, vi } from "vitest";

// Node has no other apps: the module's open and share are stand-ins that record what they got.
const apps = vi.hoisted(() => ({
  files: new Set<string>(),
  types: new Set<string>(["pdf"]),
  opened: [] as string[],
  shared: [] as string[][],
  up: null as (() => void) | null,
}));
vi.mock("../native/documentFiles.android", () => ({
  openInApp: (uri: string) =>
    new Promise((resolve) => {
      if (!apps.files.has(uri)) return resolve("missing");
      if (!apps.types.has(uri.slice(uri.lastIndexOf(".") + 1))) return resolve("unsupported");
      apps.opened.push(uri);
      apps.up = () => resolve("opened");
    }),
  shareTogether: async (uris: readonly string[]) => (apps.shared.push([...uris]), true),
}));

const { openDocument, shareDocuments } = await import("./openDocument.android");

const TREE = "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FStudium%20Autopilot";
const doc = (name: string) =>
  `${TREE}/document/primary%3ADocuments%2FStudium%20Autopilot%2FE230%2F${encodeURIComponent(name)}`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Android's openDocument", () => {
  beforeEach(() => {
    apps.files = new Set([doc("Reading List.pdf"), doc("Course Outline.pdf"), doc("Notizen.xyz")]);
    apps.opened = [];
    apps.shared = [];
    apps.up = null;
  });

  it("opens a document that is in the folder by its own content URI, never calling it missing (A1-3)", async () => {
    const result = openDocument(doc("Reading List.pdf"));
    await settle();
    apps.up?.();
    expect(await result).toBe("opened");
    expect(apps.opened).toEqual([doc("Reading List.pdf")]);
  });

  it("says a file that isn't there is missing, and one no app opens unsupported", async () => {
    expect(await openDocument(doc("Gone.pdf"))).toBe("missing");
    expect(await openDocument(doc("Notizen.xyz"))).toBe("unsupported");
  });

  it("joins a second tap on the same file and answers one on another file as busy", async () => {
    const first = openDocument(doc("Reading List.pdf"));
    const again = openDocument(doc("Reading List.pdf"));
    expect(await openDocument(doc("Course Outline.pdf"))).toBe("busy");
    await settle();
    apps.up?.();
    expect(await first).toBe("opened");
    expect(await again).toBe("opened");
    expect(apps.opened).toEqual([doc("Reading List.pdf")]);
  });

  it("shares three documents in one sheet, and one document through the same sheet (A1-3)", async () => {
    const three = [doc("Reading List.pdf"), doc("Course Outline.pdf"), doc("Notizen.xyz")];
    expect(await shareDocuments(three)).toBe(3);
    expect(await shareDocuments([doc("Reading List.pdf")])).toBe(1);
    expect(apps.shared).toEqual([three, [doc("Reading List.pdf")]]);
    expect(await shareDocuments([])).toBe(0);
    expect(apps.shared).toHaveLength(2);
  });
});
