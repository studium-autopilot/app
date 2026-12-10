import { createRequire } from "node:module";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const root = dirname(fileURLToPath(import.meta.url));
// The resolver Expo's CLI uses for the bundle's entry (`expo export`, the release build's embedded bundle, updates), as expo has it.
const paths = require.resolve("@expo/config/paths", { paths: [dirname(require.resolve("expo/package.json"))] });
const { resolveEntryPoint } = require(paths) as {
  resolveEntryPoint: (projectRoot: string, options: { platform: string }) => string;
};

const loaded = vi.hoisted(() => [] as string[]);
vi.mock("expo-router/entry", () => (loaded.push("expo-router"), {}));
vi.mock("./src/state/current", () => (loaded.push("store"), {}));

describe("the app's entry", () => {
  it("is Android's own on Android, expo-router's on iOS and the web", () => {
    expect(basename(resolveEntryPoint(root, { platform: "android" }))).toBe("index.android.ts");
    expect(basename(resolveEntryPoint(root, { platform: "ios" }))).toBe("index.ts");
    expect(basename(resolveEntryPoint(root, { platform: "web" }))).toBe("index.ts");
  });

  // WorkManager's run in a process without a screen evaluates only the entry: the background task must be defined there.
  it("loads the store, which defines the background task, on Android without a screen", async () => {
    await import("./index.android");
    expect(loaded).toEqual(["expo-router", "store"]);
  });
});
