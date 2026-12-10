import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { materialSymbol } from "./materialSymbols.js";
import { parse, symbolNames } from "./symbolNames.mjs";

const mobile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The Material glyphs Android draws for the SF names a file passes (`symbolNames`). */
const androidGlyphs = (file) => [...symbolNames([parse(file, readFileSync(path.join(mobile, file), "utf8"))]).keys()].map((name) => materialSymbol(name, "android")?.glyph);

// The places reviews found drawing the wrong glyph or none on Android (S-2, S-3, A1-5); design.md › Symbols where SF Symbols aren't drawn.
describe("Android's own glyphs where it has one", () => {
  it.each(["src/ui/PageHead.tsx", "src/screens/settings/GuideHead.tsx", "src/screens/onboarding/OnboardingFrame.tsx"])("%s goes back with Android's ←, not a chevron (S-2)", (file) => {
    const glyphs = androidGlyphs(file);
    expect(glyphs).toContain("arrow_back");
    expect(glyphs).not.toContain("chevron_left");
  });
});

describe("the waiting step's glyph (S-3)", () => {
  it.each(["src/screens/settings/RelayCode.tsx", "src/screens/settings/AssistantCode.tsx"])("%s names it through waitingSymbol, never the menu's name", (file) => {
    expect(readFileSync(path.join(mobile, file), "utf8")).not.toMatch(/"ellipsis\.circle"/);
    expect(androidGlyphs(file)).not.toContain("more_vert");
  });

  it("is an hourglass on Android, not the overflow menu's ⋮, and ⋯ in a circle on iOS and the web", async () => {
    const { waitingSymbol } = await import("../src/ui/waitingSymbol.ts");
    expect(materialSymbol(waitingSymbol("android"), "android")?.glyph).toBe("hourglass");
    expect(["ios", "web"].map(waitingSymbol)).toEqual(["ellipsis.circle", "ellipsis.circle"]);
  });
});

describe("Android's stand-ins for the SwiftUI views draw iOS's glyphs (A1-5)", () => {
  it("≡ is the menu glyph, each page row its page's symbol, the Module row its chevron", () => {
    const file = "src/screens/shell/NavControls.android.tsx";
    expect(androidGlyphs(file)).toEqual(expect.arrayContaining(["menu", "chevron_right", "expand_more"]));
    expect(readFileSync(path.join(mobile, file), "utf8")).toMatch(/<Icon name=\{page\.symbol\}/);
  });

  it("a menu button is a faint clock while the usual choice is set (Lernplan › Wochen), else its words, each with the up-and-down chevron", () => {
    expect(androidGlyphs("src/ui/MenuButton.android.tsx")).toEqual(expect.arrayContaining(["schedule", "unfold_more"]));
  });

  it("a menu row's round symbol is drawn, not only its tint", () => {
    expect(readFileSync(path.join(mobile, "src/ui/MenuRow.android.tsx"), "utf8")).toMatch(/<Icon name=\{symbol\.name\}/);
  });
});
