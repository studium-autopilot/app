import { describe, expect, it } from "vitest";
import { RADIUS } from "../../ui/tokens";
import { noteAt, type NotePlace } from "./noteAt";

const at = (place: NotePlace) => noteAt(place, { edge: 16, width: 393, bottom: 34 });
const over = (form: "bar" | "narrow" | "tabs"): NotePlace => ({ kind: "pages", form, clear: 96, safeBottom: 34 });

describe("noteAt", () => {
  it("is a capsule wherever it floats, and a card in the sidebar's foot", () => {
    for (const place of [over("bar"), over("narrow"), over("tabs"), { kind: "sheet" } as const]) {
      expect(at(place).borderRadius).toBe(RADIUS.pill);
    }
    expect(at({ kind: "foot" }).borderRadius).toBe(RADIUS.card);
  });

  it("stands 8 pt over the bar, and at the page's foot where the bar isn't", () => {
    expect(at(over("bar")).bottom).toBe(96 - 16 + 8);
    expect(at(over("narrow")).bottom).toBe(34);
  });
});
