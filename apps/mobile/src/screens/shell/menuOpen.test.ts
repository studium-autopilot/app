import { describe, expect, it } from "vitest";
import { menuOpenIn, type MenuOpen } from "./menuOpen";

describe("the ≡ list's open state", () => {
  const opened: MenuOpen = { regular: true, open: true };

  it("stays open while the layout stays", () => {
    expect(menuOpenIn(opened, true)).toBe(opened);
  });

  it("closes when the window turns compact, and stays closed when it turns regular again", () => {
    // 18.11.: open at 1366 pt, resized to 400 and back, the panel was back without a tap.
    const compact = menuOpenIn(opened, false);
    expect(compact.open).toBe(false);
    expect(menuOpenIn(compact, true).open).toBe(false);
  });

  it("closes the sheet the same way when the window turns regular", () => {
    const sheet = menuOpenIn({ regular: false, open: true }, true);
    expect(sheet.open).toBe(false);
    expect(menuOpenIn(sheet, false).open).toBe(false);
  });
});
