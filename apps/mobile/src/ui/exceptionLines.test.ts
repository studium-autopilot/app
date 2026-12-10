import type { GridItem } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { boxLines } from "./boxLines";
import { exceptionForms, exceptionText, struckRuns, unofficialForms } from "./exceptionLines";

const moved = { status: "changed", cancelReason: null, startMinute: 600, room: "Beispielbau, Hörsaal 25" } as unknown as GridItem;
const usual = { room: "Neue Aula, Hörsaal 10", startMinute: 600 };
const plain = (lines: string[]) => struckRuns(lines).map((line) => line.map((part) => (part.struck ? `~${part.text}~` : part.text)).join(""));
const NBSP = String.fromCharCode(0xa0);

describe("an exception in a box", () => {
  it("never tears a room's number from its word, and strikes the old room (Mi 10–12, \"Hörsaal / 10\", review o2)", () => {
    // An iPad box of about 160 pt.
    expect(plain(boxLines(exceptionText(moved, usual)!, 150, "bold"))).toEqual([`Beispielbau, Hörsaal${NBSP}25`, `statt ~Neue${NBSP}Aula,~`, `~Hörsaal${NBSP}10~`]);
    expect(plain(boxLines(exceptionText(moved, usual)!, 179, "bold"))).toEqual([`Beispielbau, Hörsaal${NBSP}25 statt`, `~Neue${NBSP}Aula, Hörsaal${NBSP}10~`]);
  });

  it("strikes a time the same way", () => {
    const later = { ...moved, startMinute: 660 } as GridItem;
    expect(plain(boxLines(exceptionText(later, usual)!, 179, "bold"))).toEqual(["11:00 statt ~10:00~"]);
  });

  it("writes the rooms in the grid's one form, then the new room alone (\"neuer Raum\" said not where, 11.11.), then \"neuer Raum\"", () => {
    expect(exceptionForms(moved, usual, "short")).toEqual([`Beispielbau, HS${NBSP}25 statt Neue${NBSP}Aula, HS${NBSP}10`, `Beispielbau, HS${NBSP}25`, "neuer Raum"]);
    expect(exceptionForms(moved, usual, "number")).toEqual([`HS${NBSP}25 statt HS${NBSP}10`, `HS${NBSP}25`, "neuer Raum"]);
    // A new room the box can't write in any form: the amber box still says that it moved (it said nothing of the change).
    const far = { ...moved, room: "Seminarraum im Alten Physiologischen Institut" } as GridItem;
    expect(exceptionForms(far, usual, "number", 50).at(-1)).toBe("neuer Raum");
    expect(exceptionForms({ ...moved, startMinute: 660 } as GridItem, usual, "number")).toEqual(["11:00 statt 10:00", "ab 11:00"]);
    expect(exceptionForms({ ...moved, cancelReason: "cancelled" } as GridItem, usual, "number")).toEqual(["Fällt aus"]);
  });

  it("never calls a room \"Raum\" that isn't one numbered (\"Raum und 6 weitere Räume statt HS 25\", review 17.11.)", () => {
    // The central data's room, as the merge writes it: in an iPhone SE's column no word of it fits whole.
    const many = { ...moved, room: "Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume" } as GridItem;
    const forms = exceptionForms(many, { room: "Kupferbau, Hörsaal 25", startMinute: 600 }, "number", 54).map((form) => form.replace(new RegExp(NBSP, "g"), " "));
    expect(forms).toEqual(["Fakultätssitzungsraum und 6 weitere Räume statt HS 25", "Fakultätssitzungsraum und 6 weitere Räume", "neuer Raum"]);
    expect(forms.some((form) => form.startsWith("Raum"))).toBe(false);
  });
});

describe("the cohort's unofficial word in a box", () => {
  const MARK = `${NBSP}ⓘ`;
  it("ends every form in the ⓘ mark, the time and room together first, then the time alone", () => {
    expect(unofficialForms({ startMinute: 510, room: "Beispielbau, Hörsaal 21" }, "number")).toEqual([`ab 08:30, HS${NBSP}21${MARK}`, `ab 08:30${MARK}`, `HS${NBSP}21${MARK}`]);
    expect(unofficialForms({ startMinute: 510, endMinute: 600 }, "number")).toEqual([`08:30–10:00${MARK}`]);
    expect(unofficialForms({ endMinute: 600 }, "number")).toEqual([`bis 10:00${MARK}`]);
    expect(unofficialForms({ room: "Beispielbau, Hörsaal 21" }, "short")).toEqual([`Beispielbau, HS${NBSP}21${MARK}`]);
  });

  it("says a cancellation as the official one does, marked: the box keeps its colours and is never struck", () => {
    expect(unofficialForms({ cancelled: true, room: "Hörsaal 9" }, "number")).toEqual([`Fällt aus${MARK}`]);
  });

  it("keeps the mark with the last word when the line breaks", () => {
    const lines = boxLines(unofficialForms({ startMinute: 510 }, "number")[0]!, 40, "bold");
    expect(lines.at(-1)?.endsWith(MARK)).toBe(true);
  });
});
