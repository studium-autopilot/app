import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { materialSymbol } from "./materialSymbols.js";
import { SF_NAMES, parse, symbolNames } from "./symbolNames.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.join(here, "..");
const symbolsBuild = path.dirname(createRequire(import.meta.url).resolve("expo-symbols"));
/** The glyphs (name → code point) of the Material Symbols fonts the web export and Android draw with. */
const GLYPHS = JSON.parse(readFileSync(path.join(symbolsBuild, "android", "symbols.json"), "utf8"));

/** The platforms that draw Material Symbols for the app's SF names (`Platform.OS`; the Windows app is the web export). */
const PLATFORMS = ["web", "android"];

/**
 * Names the scan can't see because the code builds them. None today: every name is a literal where the code chooses it. A name
 * put together from parts (`` `${kind}.fill` ``) or cast from a plain string goes here, with every value it can take.
 */
const BUILT_NAMES = [];

/** The app's code as it ships: `app` and `src`, without tests. */
const appSources = () =>
  ["app", "src"]
    .flatMap((dir) => readdirSync(path.join(mobile, dir), { recursive: true }).map((file) => path.join(dir, file)))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => parse(file, readFileSync(path.join(mobile, file), "utf8")));

describe("the Material symbols of the web export, the Windows app and Android (materialSymbols.js)", () => {
  const used = symbolNames(appSources());
  BUILT_NAMES.forEach((name) => used.set(name, "BUILT_NAMES"));

  it.each(PLATFORMS)("has a glyph on %s for every SF Symbol the app names", (platform) => {
    const missing = [...used]
      .filter(([name]) => materialSymbol(name, platform) === null)
      .map(([name, file]) => `${name} (${file})`)
      .sort();
    expect(missing, "each needs a Material glyph in web-shims/materialSymbols.js").toEqual([]);
  });

  it.each(PLATFORMS)("maps only to glyphs the bundled font has, on %s", (platform) => {
    const unknown = [...SF_NAMES]
      .map((name) => [name, materialSymbol(name, platform)?.glyph])
      .filter(([, glyph]) => glyph !== undefined && !(glyph in GLYPHS));
    expect(unknown).toEqual([]);
  });

  it("draws a .fill name in the filled style, every other name outlined", () => {
    expect(materialSymbol("checkmark.circle.fill", "web")).toEqual({ glyph: "check_circle", filled: true });
    expect(materialSymbol("checkmark.circle", "web")).toEqual({ glyph: "check_circle", filled: false });
    expect(materialSymbol("play.fill", "android")).toEqual({ glyph: "play_arrow", filled: true });
    expect(materialSymbol("circle.lefthalf.filled", "android")).toEqual({ glyph: "contrast", filled: false });
  });

  it("names Android's own glyph where it has one, the web's elsewhere", () => {
    expect(["web", "android"].map((platform) => materialSymbol("ellipsis.circle", platform)?.glyph)).toEqual([
      "more_horiz",
      "more_vert",
    ]);
    expect(["web", "android"].map((platform) => materialSymbol("square.and.arrow.up", platform)?.glyph)).toEqual([
      "ios_share",
      "share",
    ]);
    expect(["web", "android"].map((platform) => materialSymbol("chevron.backward", platform)?.glyph)).toEqual([
      "chevron_left",
      "arrow_back",
    ]);
    expect(materialSymbol("chevron.right", "android")).toEqual(materialSymbol("chevron.right", "web"));
    expect(materialSymbol("doc.badge.gearshape", "android")).toBeNull();
    expect(materialSymbol("constructor", "web")).toBeNull();
  });

  it("takes the filled font from the copy whose code points expo-symbols draws with", () => {
    const font = "@expo-google-fonts/material-symbols/400Regular_Filled";
    expect(createRequire(path.join(here, "expo-symbols.js")).resolve(font)).toBe(
      createRequire(`${symbolsBuild}/`).resolve(font),
    );
  });
});
