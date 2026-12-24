import { describe, expect, it } from "vitest";
import { chipLines, chipText, linesHold } from "./chipText";
import type { MonthEntry } from "./monthLanes";

const SOFT_HYPHEN = String.fromCharCode(0xad);

/** A chip's room for text in points, as the month gives it, at the default text size. */
const at = (width: number, size = 12) => ({ width, size });
const chip = (entry: Pick<MonthEntry, "label" | "short" | "kind">, width: number, size?: number) =>
  chipText(entry, null, (text) => linesHold(text, at(width, size), 2));

const homework = { label: "B180 Hausaufgabe 2: Buchungssätze", short: "B180 Hausaufgabe 2", kind: "deadline" } as const;
const group = { label: "B180 Lerngruppe Jahresabschluss", kind: "event" } as const;

describe("a month chip's text", () => {
  it("stands whole where it has the room", () => {
    expect(chip(homework, 125)).toBe(homework.label);
    expect(chip(group, 100)).toBe(group.label);
  });

  // An 11" iPad held upright, and a wide one at large text: the code is bound to its word, and the two together were cut.
  it("puts the module code on a line of its own where the name doesn't fit beside it", () => {
    expect(chip(homework, 90)).toBe("B180\nHausaufgabe 2");
    expect(chip(homework, 145, 19.2)).toBe("B180\nHausaufgabe 2");
    expect(chip(group, 78)).toBe("B180\nLerngruppe");
    expect(chip(homework, 82)).toBe("B180\nHausaufgabe");
  });

  it("leaves out what a deadline's frame says before it cuts a word", () => {
    expect(chip({ label: "Anmeldung B290", kind: "deadline" }, 70)).toBe("Anmeldung B290");
    expect(chip({ label: "Anmeldung B290", kind: "deadline" }, 50)).toBe("B290");
  });

  it("breaks a word alone too wide for the chip at its syllables", () => {
    const [first, ...rest] = chip({ label: "Rückmeldung", kind: "deadline" }, 55).split(SOFT_HYPHEN);
    expect([first, rest.join("")]).toEqual(["Rück", "meldung"]);
  });
});

describe("chipLines", () => {
  it("measures the letters instead of counting them", () => {
    expect(chipLines("Mimmi Wimmer", at(72))).toBe(2);
    expect(chipLines("Titel Little", at(72))).toBe(1);
  });

  it("counts a line set by hand, and breaks a long word at its hyphens", () => {
    expect(chipLines("B180\nLerngruppe", at(200))).toBe(2);
    expect(chipLines("Orientierungswoche", at(80))).toBe(2);
  });
});
