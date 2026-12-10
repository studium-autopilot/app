import { describe, expect, it } from "vitest";
import { ZOOM_STEPS, minimumWidth, zoomKey, zoomStep, zoomed, type KeyInput } from "./zoom";

const key = (key: string, more: Partial<KeyInput> = {}): KeyInput => ({ type: "keyDown", key, code: "", control: true, alt: false, meta: false, ...more });

describe("the window's size", () => {
  it("steps through a browser's sizes from 80 % to 200 % and stops at both ends", () => {
    expect(zoomed(1, "in")).toBe(1.1);
    expect(zoomed(1.1, "in")).toBe(1.25);
    expect(zoomed(1, "out")).toBe(0.9);
    expect(zoomed(2, "in")).toBe(2);
    expect(zoomed(0.8, "out")).toBe(0.8);
    expect(zoomed(1.75, "reset")).toBe(1);
    expect(ZOOM_STEPS[0]).toBe(0.8);
  });

  it("goes to the next step from a size between two (a factor Chromium rounded)", () => {
    expect(zoomed(1.2, "in")).toBe(1.25);
    expect(zoomed(1.2, "out")).toBe(1.1);
    expect(zoomed(1.0999999, "in")).toBe(1.25);
  });

  it("changes on Strg + Plus, Minus and 0, also on the number pad and as a US keyboard types Plus", () => {
    expect(zoomKey(key("+"))).toBe("in");
    expect(zoomKey(key("="))).toBe("in");
    expect(zoomKey(key("Add", { code: "NumpadAdd" }))).toBe("in");
    expect(zoomKey(key("-"))).toBe("out");
    expect(zoomKey(key("Subtract", { code: "NumpadSubtract" }))).toBe("out");
    expect(zoomKey(key("0"))).toBe("reset");
    expect(zoomKey(key("Insert", { code: "Numpad0" }))).toBe("reset");
  });

  it("leaves every other key to the page: without Strg, with AltGr (Strg + Alt), on release, other letters", () => {
    expect(zoomKey(key("+", { control: false }))).toBeNull();
    expect(zoomKey(key("0", { alt: true }))).toBeNull();
    expect(zoomKey(key("+", { type: "keyUp" }))).toBeNull();
    expect(zoomKey(key("r"))).toBeNull();
    expect(zoomKey(key("1"))).toBeNull();
  });

  it("sets the page's size and says it in whole percent with the steps left; a read changes nothing", () => {
    let factor = 1;
    const page = { getZoomFactor: () => factor, setZoomFactor: (next: number) => void (factor = next) };
    expect(zoomStep(page, "in")).toEqual({ percent: 110, smaller: true, larger: true });
    expect(zoomStep(page, "in").percent).toBe(125);
    expect(zoomStep(page, null).percent).toBe(125);
    expect(zoomStep(page, "reset").percent).toBe(100);
    expect(factor).toBe(1);
    factor = 2;
    expect(zoomStep(page, null)).toEqual({ percent: 200, smaller: true, larger: false });
    factor = 0.8;
    expect(zoomStep(page, null)).toEqual({ percent: 80, smaller: false, larger: true });
  });

  it("keeps the page at least as wide as at 100 %: the window's least width grows with the size", () => {
    expect(minimumWidth({ percent: 100, smaller: true, larger: true }, 380)).toBe(380);
    expect(minimumWidth({ percent: 200, smaller: true, larger: false }, 380)).toBe(760);
    expect(minimumWidth({ percent: 125, smaller: true, larger: true }, 380)).toBe(475);
    expect(minimumWidth({ percent: 80, smaller: false, larger: true }, 380)).toBe(304);
  });
});
