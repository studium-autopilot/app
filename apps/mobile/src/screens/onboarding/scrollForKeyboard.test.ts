import { describe, expect, it, vi } from "vitest";

vi.mock("../../ui", () => ({ SPACE: { s: 8 } }));

const { scrollForKeyboard } = await import("./scrollForKeyboard");

const pageOf = () => ({ getInnerViewRef: () => "content", scrollTo: vi.fn(), scrollToEnd: vi.fn() });

describe("scrollForKeyboard", () => {
  it("brings a search field to the top, so its hits stay above the keyboard", () => {
    const page = pageOf();
    scrollForKeyboard(page, { measureLayout: (content, done) => done(0, content === "content" ? 300 : 0) });
    expect(page.scrollTo).toHaveBeenCalledWith({ y: 292, animated: true });
    expect(page.scrollToEnd).not.toHaveBeenCalled();
  });

  it("scrolls to the end for a step whose fields stand over its button", () => {
    const page = pageOf();
    scrollForKeyboard(page, null);
    expect(page.scrollToEnd).toHaveBeenCalled();
    expect(page.scrollTo).not.toHaveBeenCalled();
  });
});
