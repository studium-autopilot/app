import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  bundleDir,
  checkExport,
  checkPlatforms,
  DEBUG_MARKERS,
  exportEnv,
  markersIn,
  PLATFORMS,
} from "./release-bundle.mjs";

const checks = readFileSync(fileURLToPath(new URL("../.github/workflows/checks.yml", import.meta.url)), "utf8");

describe("exportEnv", () => {
  it("drops the debug switch and reads no .env file for a release, and keeps the rest", () => {
    const env = exportEnv({ PATH: "/bin", EXPO_PUBLIC_SA_DEBUG: "1" });
    expect(env).toEqual({ PATH: "/bin", EXPO_NO_DOTENV: "1", EXPO_NO_TELEMETRY: "1" });
  });

  it("sets the debug switch for --debug", () => {
    expect(exportEnv({}, { debug: true })).toEqual({
      EXPO_NO_DOTENV: "1",
      EXPO_NO_TELEMETRY: "1",
      EXPO_PUBLIC_SA_DEBUG: "1",
    });
  });
});

describe("markersIn", () => {
  it("finds the debug deep link and the iOS markers between Hermes' other bytes", () => {
    const text =
      "studiumautopilot://sa-debug?demo=1\0saRoute\0WidgetPreviewScreen\0MailCheckScreen\0ComponentGalleryScreen";
    const bytes = Buffer.concat([Buffer.from([0xc6, 0x1f, 0xbc, 0x03]), Buffer.from(text)]);
    expect(markersIn(bytes)).toEqual(["WidgetPreview", "MailCheck", "ComponentGallery", "saRoute", "sa-debug"]);
  });

  it("finds the screenshot build's demo switch and ready file in a native bundle, not in the web one", () => {
    const bytes = Buffer.from("x\0saDemo\0Library/Caches/sa-ready\0WidgetPreviewScreen\0ComponentGallery");
    expect(markersIn(bytes, "android")).toEqual(["WidgetPreview", "ComponentGallery", "saDemo", "sa-ready"]);
    expect(markersIn(bytes, "web")).toEqual(["WidgetPreview", "ComponentGallery"]);
  });

  it("finds nothing in a bundle without them", () => {
    expect(markersIn(Buffer.from("studiumautopilot://termine\0route\0Widget\0Mail\0debug"))).toEqual([]);
  });
});

describe("checkExport", () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const bundle = (platform, name, text) => {
    mkdirSync(bundleDir(dir, platform), { recursive: true });
    writeFileSync(join(bundleDir(dir, platform), name), text);
  };

  it("checks every platform's bundle, Android's too, and passes clean ones", () => {
    dir = mkdtempSync(join(tmpdir(), "sa-release-bundle-"));
    bundle("ios", "entry-1.hbc", "clean");
    bundle("android", "entry-2.hbc", "clean");
    bundle("android", "entry-2.hbc.map", "sa-debug");
    expect(checkExport(dir)).toEqual({ missing: [], found: [] });
    bundle("android", "entry-3.hbc", "x sa-debug x");
    expect(checkExport(dir)).toEqual({
      missing: [],
      found: [{ file: join(bundleDir(dir, "android"), "entry-3.hbc"), markers: ["sa-debug"] }],
    });
  });

  it("checks a web export's JavaScript with the web's markers, and one platform alone when asked", () => {
    dir = mkdtempSync(join(tmpdir(), "sa-release-bundle-"));
    bundle("web", "entry-1.js", "?saDemo=1 data-sa-ready");
    expect(checkExport(dir, ["web"])).toEqual({ missing: [], found: [] });
    bundle("web", "entry-2.js", "MailCheckScreen");
    expect(checkExport(dir, ["web"]).found).toEqual([
      { file: join(bundleDir(dir, "web"), "entry-2.js"), markers: ["MailCheck"] },
    ]);
    bundle("ios", "entry-3.hbc", "clean");
    expect(checkExport(dir, ["ios"])).toEqual({ missing: [], found: [] });
  });

  it("reads --platform pairs and refuses anything else", () => {
    expect(checkPlatforms([])).toEqual(["ios", "android"]);
    expect(checkPlatforms(["--platform", "android"])).toEqual(["android"]);
    expect(checkPlatforms(["--platform", "web", "--platform", "ios"])).toEqual(["web", "ios"]);
    expect(checkPlatforms(["--platform"])).toBeNull();
    expect(checkPlatforms(["--platform", "windows"])).toBeNull();
    expect(checkPlatforms(["web"])).toBeNull();
  });

  it("names a platform without a bundle, so an export that left one out can't pass", () => {
    dir = mkdtempSync(join(tmpdir(), "sa-release-bundle-"));
    bundle("ios", "entry-1.hbc", "clean");
    expect(checkExport(dir).missing).toEqual(["android"]);
  });
});

describe("DEBUG_MARKERS", () => {
  it("holds the emulators' relay wiring's log prefix, so the wiring can't reach a release bundle unseen", () => {
    const wiring = readFileSync(
      fileURLToPath(new URL("../apps/mobile/src/debug/emulatorRelay.ts", import.meta.url)),
      "utf8",
    );
    const marker = /const MARKER = "([^"]+)";/.exec(wiring)?.[1];
    expect(marker).toBe("sa-emulator-relay");
    expect(DEBUG_MARKERS.map(([m]) => m)).toContain(marker);
  });
});

describe("Checks", () => {
  it("exports both platforms with the release env, then checks them and the licence list", () => {
    expect(PLATFORMS).toEqual(["ios", "android"]);
    expect(DEBUG_MARKERS.map(([marker]) => marker)).toContain("sa-debug");
    expect(checks).toContain('run: node scripts/release-bundle.mjs export "$RUNNER_TEMP/export"\n');
    expect(checks).toContain('node scripts/licenses.mjs --export "$RUNNER_TEMP/export" --offline\n');
    expect(checks).toContain('run: node scripts/release-bundle.mjs check "$RUNNER_TEMP/export"\n');
    expect(checks).not.toContain("EXPO_PUBLIC_SA_DEBUG:");
  });
});
