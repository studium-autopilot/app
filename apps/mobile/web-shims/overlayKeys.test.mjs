import { describe, expect, it } from "vitest";
import { overlayKey } from "./overlayKeys.js";

describe("Escape on an open overlay", () => {
  it("is kept from the page while pressed and closes the overlay when released", () => {
    expect(overlayKey({ key: "Escape", type: "keydown" }, 0)).toBe("swallow");
    expect(overlayKey({ key: "Escape", type: "keyup" }, 0)).toBe("close");
  });

  it("is left to a menu open inside the overlay, which closes first", () => {
    expect(overlayKey({ key: "Escape", type: "keyup" }, 1)).toBe("ignore");
    expect(overlayKey({ key: "Escape", type: "keydown" }, 1)).toBe("ignore");
  });

  it("ignores every other key", () => {
    expect(overlayKey({ key: "Enter", type: "keyup" }, 0)).toBe("ignore");
  });
});
