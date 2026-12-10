import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDocument } from "./openDocument";

// Node has no QuickLook: expo-file-system's File is a stand-in whose viewer comes up when the test says so.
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

describe("openDocument", () => {
  beforeEach(() => {
    viewer.exists = new Set(["file:///a.pdf", "file:///b.pdf"]);
    viewer.previewable = true;
    viewer.shown = [];
    viewer.up = null;
  });

  it("answers a second tap on another file while the viewer comes up as busy, not as opened (review r2)", async () => {
    const first = openDocument("file:///a.pdf");
    const again = openDocument("file:///a.pdf");
    const other = openDocument("file:///b.pdf");
    expect(await other).toBe("busy");
    await settle();
    viewer.up?.();
    expect(await first).toBe("opened");
    expect(await again).toBe("opened");
    expect(viewer.shown).toEqual(["file:///a.pdf"]);
    // Once the viewer is up, the next file opens.
    const later = openDocument("file:///b.pdf");
    await settle();
    viewer.up?.();
    expect(await later).toBe("opened");
  });

  it("says a file that isn't on the device is missing, and one nothing here can show unsupported", async () => {
    expect(await openDocument("file:///gone.pdf")).toBe("missing");
    viewer.previewable = false;
    expect(await openDocument("file:///a.pdf")).toBe("unsupported");
  });
});
