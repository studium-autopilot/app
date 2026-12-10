import { describe, expect, it } from "vitest";
import { endNoteForm } from "./fitEndNote";
import { textWidth } from "./textWidth";

const FORMS = ["Keine weiteren Fristen in den nächsten 60 Tagen", "Keine weiteren Fristen"] as const;
const at = (size: number) => (form: string) => textWidth(form, "regular", size);

describe("the line under a list that says nothing follows", () => {
  it("takes the longest form that fits one line at the size it is drawn at", () => {
    const available = textWidth(FORMS[0], "regular", 13) + 20;
    const base = { forms: FORMS, last: 200, room: 400, rowHeight: 48, noteHeight: null, available };
    expect(endNoteForm({ ...base, widthOf: at(13) })).toBe(FORMS[0]);
    // Review U8-V3: at 1.35 times the size the long form was chosen by its default width and stood cut on the iPad.
    expect(endNoteForm({ ...base, widthOf: at(13 * 1.35) })).toBe(FORMS[1]);
  });

  it("stands only where its own height fits under the last row", () => {
    const base = { forms: FORMS, last: 340, rowHeight: 48, widthOf: at(13), available: 1000 };
    expect(endNoteForm({ ...base, room: 400, noteHeight: null })).toBe(FORMS[0]);
    // Review U8-V3: measured against the "more" row's guessed 48 pt, a note 66 pt tall stood cut at the list's foot.
    expect(endNoteForm({ ...base, room: 400, noteHeight: 66 })).toBeNull();
    expect(endNoteForm({ ...base, room: 406, noteHeight: 66 })).toBe(FORMS[0]);
    expect(endNoteForm({ ...base, room: 380, noteHeight: 30 })).toBeNull();
  });

  it("says nothing without a form", () => {
    expect(endNoteForm({ forms: [], last: 0, room: 400, rowHeight: 48, noteHeight: null, widthOf: at(13), available: 400 })).toBeNull();
  });
});
