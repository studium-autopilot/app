import { expect, it } from "vitest";
import { textSizeOf } from "./textSize";
import { zoomStep } from "./zoom";

function pageAt(factor: number) {
  let now = factor;
  return { getZoomFactor: () => now, setZoomFactor: (next: number) => void (now = next) };
}

it("reads the text size Windows keeps, and 100 % when there is none", () => {
  const answer = (value: string) =>
    `\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Accessibility\r\n    TextScaleFactor    REG_DWORD    ${value}\r\n\r\n`;
  expect(textSizeOf(answer("0x96"))).toBe(1.5);
  expect(textSizeOf(answer("0xe1"))).toBe(2.25);
  expect(textSizeOf(answer("0x0"))).toBe(1);
  expect(textSizeOf("")).toBe(1);
});

it("goes back to the size set in Windows, not to 100 %", () => {
  const page = pageAt(1.75);
  expect(zoomStep(page, "reset", 1.5).percent).toBe(150);
  expect(zoomStep(page, "in", 1.5).percent).toBe(175);
});

it("keeps a size of 100 % the student chose where Windows' is another: Chromium would forget exactly 1", () => {
  const page = pageAt(1.1);
  expect(zoomStep(page, "out", 1.5).percent).toBe(100);
  expect(page.getZoomFactor()).not.toBe(1);
  expect(zoomStep(page, "in", 1.5).percent).toBe(110);
  zoomStep(page, "out", 1.5);
  expect(zoomStep(page, "out", 1.5).percent).toBe(90);
  const usual = pageAt(1.1);
  zoomStep(usual, "out", 1);
  expect(usual.getZoomFactor()).toBe(1);
});
