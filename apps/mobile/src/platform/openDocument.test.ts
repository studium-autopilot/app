import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDocument } from "./openDocument";

const viewer = vi.hoisted(() => ({
  exists: new Set<string>(),
  previewable: true,
  shown: [] as string[],
  up: null as (() => void) | null,
}));
vi.mock("expo-file-system", () => ({
  File: class {
    static canPreview = async () => viewer.previewable;
    constructor(readonly uri: string) {}
    get exists() {
      return viewer.exists.has(this.uri);
    }
    preview() {
      viewer.shown.push(this.uri);
      return new Promise<void>((resolve) => {
        viewer.up = resolve;
      });
    }
  },
}));
vi.mock("expo-sharing", () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock("react-native", () => ({ Linking: { canOpenURL: async () => false, openURL: async () => undefined } }));
vi.mock("../native/documentFiles", () => ({ shareTogether: null }));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("openDocument (iOS)", () => {
  beforeEach(() => {
    viewer.exists = new Set(["file:///a.pdf", "file:///b.pdf"]);
    viewer.previewable = true;
    viewer.shown = [];
    viewer.up = null;
  });

  it("joins duplicate taps on the same file, answers busy for another while opening, and reports missing/unsupported", async () => {
    const first = openDocument("file:///a.pdf");
    const again = openDocument("file:///a.pdf");
    expect(await openDocument("file:///b.pdf")).toBe("busy");
    await settle();
    viewer.up?.();
    expect([await first, await again]).toEqual(["opened", "opened"]);
    expect(viewer.shown).toEqual(["file:///a.pdf"]);
    expect(await openDocument("file:///gone.pdf")).toBe("missing");
    viewer.previewable = false;
    expect(await openDocument("file:///a.pdf")).toBe("unsupported");
  });
});
