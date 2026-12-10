import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { LOOKS, PALETTES } from "./palette";

// Imported in each test that calls it, so the check of its callers below stands without it.
const colours = async () => (await import("./selectionColours")).selectionColours;

describe("selected text", () => {
  it("reads on Android's opaque highlight in every look, the dark ones too (A1-9)", async () => {
    const selectionColours = await colours();
    for (const look of LOOKS) {
      const colors = PALETTES[look];
      const highlight = selectionColours(colors, "android").selectionColor as string;
      // The accent's text tone stood 1.26–2.47:1 under the text; `selection` stands 7.4–9.9:1, and muted text at least 4:1.
      expect(contrast(colors.text, highlight), look).toBeGreaterThanOrEqual(7);
      expect(contrast(colors.muted, highlight), look).toBeGreaterThanOrEqual(4);
    }
  });

  it("keeps Android's cursor and handles in the accent, and iOS's and the web's colour as before", async () => {
    const selectionColours = await colours();
    const colors = PALETTES.dark;
    expect(selectionColours(colors, "android")).toMatchObject({ cursorColor: colors.accentText, selectionHandleColor: colors.accentText });
    for (const os of ["ios", "web"]) expect(selectionColours(colors, os)).toEqual({ selectionColor: colors.accentText });
  });

  it("takes these colours in every text field, the search field and selectable text", () => {
    for (const file of ["./TextField.tsx", "./SearchField.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).toContain("{...selectionColours(colors, Platform.OS)}");
      expect(source, file).not.toMatch(/selectionColor=\{colors\./);
    }
    expect(readFileSync(new URL("./Text.tsx", import.meta.url), "utf8")).toMatch(/selectionColor=\{selectable && Platform\.OS === "android" \? selectionColours\(/);
  });
});
