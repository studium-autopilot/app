import { describe, expect, it } from "vitest";
import { withAlpha } from "../../ui/colour";
import { themeFor } from "../../ui/theme";
import { floatShadow, floatSurface } from "./floatLook";

describe("what floats beside ≡", () => {
  it("lies on the frontmost surface: a card in light, the slate above the cards in dark", () => {
    const light = themeFor("light");
    const dark = themeFor("dark");
    expect(floatSurface(light)).toBe(light.colors.card);
    expect(floatSurface(dark)).toBe(dark.colors.surface2);
    expect(floatSurface(themeFor("obsidianDark"))).toBe(themeFor("obsidianDark").colors.surface2);
  });

  it("casts ≡'s shadow: soft in the text's colour in light, a deeper black in dark", () => {
    const light = themeFor("light");
    expect(floatShadow(light)).toBe(`0 2px 10px ${withAlpha(light.colors.text, 0.2)}`);
    expect(floatShadow(themeFor("dark"))).toBe("0 2px 12px rgba(0, 0, 0, 0.55)");
  });
});
