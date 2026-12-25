import { describe, expect, it } from "vitest";
import { textWidth } from "../../../../ui/text";
import { contrast, MODULE_COLOURS, themeFor, type Look } from "../../../../ui/tokens";
import type { Block } from "../dayTypes";
import { dayStates } from "../testing/dayStates";
import { dayRows, placeLabels, weekRows, type CalendarLabel } from "./calendar";
import { LINE, nameLines, setLines, type WeekDay } from "./cells";
import { slateOf } from "./slate";
import { layWeek, type WeekLayout } from "./weekLayout";

const states = dayStates();
const tuesday = states["a class runs, everything is new"];
const christmas = states["the Christmas break"];
const summer = states["between two semesters"];
if (!tuesday || !christmas || !summer) throw new Error("states missing");

const LOOKS: Look[] = ["light", "dark", "obsidianLight", "obsidianDark"];

describe("the slate", () => {
  it.each(LOOKS)("carries every word 4.5:1 and stands off the page (%s)", (look) => {
    const theme = themeFor(look);
    const slate = slateOf(theme);
    const chalks = [...MODULE_COLOURS[look], theme.colors.muted, theme.colors.bad].map(slate.chalk);
    for (const ground of [slate.board, slate.open])
      for (const word of [slate.ink, slate.soft, slate.amber, slate.exam, ...chalks])
        expect(contrast(word, ground)).toBeGreaterThanOrEqual(4.5);
    for (const fill of [slate.amber, slate.paper, ...chalks])
      expect(contrast(slate.print, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(slate.board, theme.colors.bg)).toBeGreaterThan(1.2);
  });
});

describe("names in a narrow day", () => {
  const width = 56;
  it("breaks a long word at a syllable, never inside one", () => {
    expect(nameLines("Jahresabschluss", 64, 2, "fold")).toEqual(["Jahres-", "abschluss"]);
  });
  it("shortens to a word, never to a code, where one line is all there is", () => {
    expect(nameLines("Quant. Methoden", width, 1, "fold")).toEqual(["Quant."]);
    expect(nameLines("Jahresabschluss", width, 1, "fold")[0]).toMatch(/^Jahres/);
  });
  it("breaks the first word where the whole name has no room", () => {
    expect(nameLines("Ringvorlesung Nachhaltigkeit", 64, 2, "fold")).toEqual(["Ring-", "vorlesung"]);
  });
  it("gives no lines for a word wider than the column in two parts", () => {
    expect(setLines("Wahrscheinlichkeitsrechnung", 30, "fold")).toBeNull();
  });
});

const days: WeekDay[] = ["16", "17", "18", "19", "20"].map((day) => ({
  date: `2026-11-${day}`,
  blocks:
    day === "17" ? tuesday.blocks : day === "19" ? tuesday.blocks.map((block) => ({ ...block, unsure: true })) : [],
  free: day === "20" ? "frei" : null,
}));
const lay = (open: string, over: { width?: number; scale?: number; dense?: boolean; lit?: string[] } = {}) =>
  layWeek(
    days,
    open,
    { width: over.width ?? 378, scale: over.scale ?? 1, dense: over.dense ?? false, lit: new Set(over.lit) },
    (_, block: Block) => block.end <= 600,
  );
const words = (layout: WeekLayout | null, at: number) =>
  (layout?.columns[at]?.cells ?? []).flat().map(({ lines }) => lines.map((line) => line.text).join(" "));

describe("the week on the board", () => {
  it("opens one day wide and keeps the four others beside it in the same width", () => {
    for (const width of [296, 351, 378]) {
      const layout = lay("2026-11-17", { width });
      const widths = layout?.columns.map((column) => column.width) ?? [];
      expect(widths.reduce((sum, one) => sum + one, layout?.gutter ?? 0)).toBeLessThanOrEqual(width);
      expect(Math.min(...widths)).toBeGreaterThanOrEqual(43);
      expect(widths[1]).toBeGreaterThanOrEqual(112);
    }
  });

  it("gives every class its room in the day a tap opens", () => {
    expect(words(lay("2026-11-17"), 1).join("|")).toMatch(/Mikro II 12:15–13:45 Raum 037/);
    expect(words(lay("2026-11-19"), 3).join("|")).toMatch(/Raum 037/);
    expect(words(lay("2026-11-16"), 1).join("|")).not.toMatch(/Raum 037/);
  });

  it("writes a change where it happens: what falls out struck, a new room before the old one struck", () => {
    const entries = lay("2026-11-16")?.columns[1]?.cells.flat() ?? [];
    const law = entries.find(({ block }) => block?.off);
    expect(law?.lines.filter((line) => line.strike).length).toBeGreaterThan(0);
    const math = entries.find(({ block }) => block?.before);
    expect(math?.lines.map(({ text, strike }) => [text, strike ?? false])).toEqual([
      ["Mathe", false],
      ["HS 25", false],
      ["HS 10", true],
    ]);
  });

  it("says 'je nach Gruppe' in an open day on each class, cancelled or not, and once per hours in a folded one", () => {
    const open = words(lay("2026-11-19"), 3);
    expect(open.every((entry) => entry.endsWith("je nach Gruppe"))).toBe(true);
    const folded = lay("2026-11-17")?.columns[3]?.cells[3] ?? [];
    expect(folded.filter(({ block }) => block === null)).toHaveLength(1);
  });

  it("writes shorter on a low phone and leaves the facts at the top to the top", () => {
    const sum = (layout: WeekLayout | null) => (layout?.heights ?? []).reduce((a, b) => a + b, 0);
    expect(sum(lay("2026-11-17", { dense: true }))).toBeLessThan(sum(lay("2026-11-17")));
    const math = (lit: string[]) => words(lay("2026-11-17", { lit }), 1).find((entry) => entry.startsWith("Mathe 10"));
    expect(math([])).toContain("HS 25, Kupferbau");
    expect(math([tuesday.lead?.key ?? ""])).toBe("Mathe 10:00–12:00 HS 25 Neue Aula, HS 10");
  });

  it("keeps a short name and 'fällt aus' whole on the narrowest phone", () => {
    const law = lay("2026-11-16", { width: 296 })?.columns[1]?.cells.flat() ?? [];
    expect(law.find(({ block }) => block?.off)?.lines.map((line) => line.text)).toContain("fällt aus");
    expect(law.map(({ lines }) => lines[0]?.text)).toContain("Mikro II");
  });

  it("names a free day and gives up the columns for text too large for them", () => {
    expect(words(lay("2026-11-17"), 4)).toEqual(["frei"]);
    expect(lay("2026-11-17", { scale: 1.35 })).toBeNull();
  });
});

describe("the calendar until it goes on", () => {
  it("counts a break by its days and names today, the deadline's day and the day it goes on", () => {
    const rows = dayRows(christmas);
    const cells = rows.flatMap((row) => row.cells);
    expect(cells.filter((cell) => cell.today).map((cell) => cell.key)).toEqual(["2026-12-24"]);
    expect(cells.filter((cell) => cell.back).map((cell) => cell.key)).toEqual(["2027-01-07"]);
    const labels = rows.flatMap((row) => row.labels);
    expect(labels.find((label) => label.key.startsWith("2027-01-07"))?.text).toBe("08:00 Mathe, Kupferbau, HS 21");
  });

  it("says what a deadline is for where there is room, and only that it is one where there isn't", () => {
    const due = { ...christmas.dayOf("2026-12-29"), due: true, dueFor: "Quant. Methoden" };
    const day = { ...christmas, dayOf: (date: string) => (date === due.date ? due : christmas.dayOf(date)) };
    const labels = dayRows(day)[1]?.labels ?? [];
    expect(labels.map(({ text, short }) => [text, short])).toEqual([["Frist Quant.", "Frist"]]);
    expect(placeLabels(labels, 54, 378, 1)?.[0]?.lines.join(" ")).toBe("Frist Quant.");
    const close = [1, 2, 3].map((column) => ({ ...(labels[0] as CalendarLabel), column }));
    expect(placeLabels(close, 40, 280, 1)?.map(({ lines }) => lines.join(" "))).toEqual(["Frist", "Frist", "Frist"]);
  });

  it("goes on to the week of the next exam where that is near, and no further", () => {
    const exam = christmas.exam;
    if (!exam) throw new Error("the break has no exam");
    const near = dayRows({ ...christmas, exam: { ...exam, date: "2027-01-14" } });
    expect(near).toHaveLength(4);
    expect(near[3]?.labels.map((label) => label.text)).toContain(exam.title);
    expect(dayRows({ ...christmas, exam: { ...exam, date: "2027-02-20" } })).toHaveLength(3);
  });

  it("counts the time between two semesters by its weeks, a row per month", () => {
    expect(summer.weeks.length).toBeGreaterThan(5);
    const rows = weekRows(summer);
    expect(rows[0]?.head).toBe("August");
    expect(rows.flatMap((row) => row.cells)).toHaveLength(summer.weeks.length);
    expect(rows.flatMap((row) => row.cells).filter((cell) => cell.back)).toHaveLength(1);
  });

  it("puts labels under their days without touching each other, or in a list where they can't stand", () => {
    const label = (column: number, text: string): CalendarLabel => ({
      key: `${column}${text}`,
      column,
      day: "",
      text,
      tone: "ink",
    });
    const three = [label(1, "Frist"), label(3, "08:00 Quant. Methoden, Kupferbau, HS 21"), label(6, "Dreikönig")];
    const placed = placeLabels(three, 54, 378, 1) ?? [];
    expect(placed).toHaveLength(3);
    placed.forEach((one, i) => {
      const next = placed[i + 1];
      expect(one.left).toBeGreaterThanOrEqual(0);
      expect(one.left + one.width).toBeLessThanOrEqual(next ? next.left : 378);
      for (const line of one.lines) expect(textWidth(line, "semibold", LINE.fold.size)).toBeLessThanOrEqual(one.width);
    });
    const [first, second] =
      placeLabels([label(1, "Hausaufgabe 2"), label(3, "08:00 Jahresabschluss, Kupferbau, HS 21")], 54, 378, 1) ?? [];
    expect(second?.left).toBeGreaterThanOrEqual((first?.left ?? 0) + (first?.width ?? 378));
    expect(placeLabels([label(2, "Frist"), label(2, "Prüfung")], 54, 378, 1)).toBeNull();
    expect(placeLabels(three, 42, 296, 1.6)).toBeNull();
  });
});
