import { describe, expect, it } from "vitest";
import { webChromeCss } from "./webChromeCss";

const css = webChromeCss({ thumb: "#999999", focus: "#223344", gap: "#ffffff" });

describe("webChromeCss", () => {
  it("rings a search field round its rounded edge, not round the square text box inside it", () => {
    // The text box's own ring is off; the field (`role="search"`) takes the ring while its text box has the keyboard's focus.
    expect(css).toContain('[role="search"] input:focus-visible { outline: none; box-shadow: none; }');
    expect(css).toMatch(
      /\[role="search"\]:has\(input:focus-visible\) \{ outline: 2px solid #223344; outline-offset: -2px; box-shadow: inset 0 0 0 4px #ffffff; \}/,
    );
  });

  it("keeps the ring of every other control where the keyboard put it", () => {
    expect(css).toContain(":focus-visible { outline: 2px solid #223344;");
  });

  it("draws a slider's ring over the picture that fills it", () => {
    expect(css).toMatch(
      /\[role="slider"\]:focus-visible::after \{ content: ""; position: absolute; .*outline: 2px solid #223344;/,
    );
  });
});
