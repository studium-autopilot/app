import { describe, expect, it } from "vitest";
import { webChromeCss } from "./webChromeCss";

describe("webChromeCss", () => {
  const css = webChromeCss({ thumb: "#8a8f99", focus: "#2a5bd7", gap: "#fffdf8" });

  it("draws thin scroll bars with the theme's thumb on no track", () => {
    expect(css).toContain("scrollbar-width: thin; scrollbar-color: #8a8f99 transparent;");
  });

  it("rings only what the keyboard focused, in the accent with the card's colour inside it (it shows on an accent fill), inside the edge", () => {
    expect(css).toContain(":focus { outline: none; }");
    expect(css).toContain(":focus-visible { outline: 2px solid #2a5bd7; outline-offset: -2px; box-shadow: inset 0 0 0 4px #fffdf8; }");
  });

  it("draws no ring round a container the app focuses itself", () => {
    // The ring's inner gap is a box-shadow: without clearing it a focused panel kept a coloured frame (review).
    expect(css).toContain('[tabindex="-1"]:focus-visible { outline: none; box-shadow: none; }');
  });
});
