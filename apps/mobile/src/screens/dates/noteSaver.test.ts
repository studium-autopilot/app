import { describe, expect, it } from "vitest";
import { noteSaver } from "./noteSaver";

describe("a note field's saves", () => {
  it("saves a leave once, though blur and end-editing both say so", () => {
    const saver = noteSaver("");
    saver.type("Raum mitbringen ");
    expect(saver.flush()).toBe("Raum mitbringen");
    expect(saver.flush()).toBeUndefined();
  });

  it("saves nothing when the note didn't change", () => {
    const saver = noteSaver("alt");
    saver.type("alt  ");
    expect(saver.flush()).toBeUndefined();
  });

  it("clears with null and saves what was typed when the screen closes", () => {
    const saver = noteSaver("alt");
    saver.type("");
    expect(saver.flush()).toBeNull();
    saver.type("neu");
    expect(saver.flush()).toBe("neu");
  });
});
