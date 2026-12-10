import { describe, expect, it } from "vitest";
import { boxContent, type BoxInput, type BoxContent } from "./boxContent";
import { textWidth, UNSEEN } from "./textWidth";

const NBSP = String.fromCharCode(0xa0);
const ipad = (over: Partial<BoxInput>): BoxContent =>
  boxContent({ code: "B180", name: "Jahresabschluss", room: "Kupferbau, Hörsaal 25", style: "full", note: [], noteFace: "bold", kind: null, width: 130, lines: 5, ...over });
const phone = (over: Partial<BoxInput>): BoxContent => ipad({ code: null, style: "number", width: 55, lines: 4, ...over });
/** The box as it reads, line by line. */
const read = (content: BoxContent, code = "B180"): string[] => [
  ...(content.code ? [[code, content.head].filter(Boolean).join(" ") + (content.head && content.roomInline ? content.roomInline.replace(NBSP, " ") : "")] : []),
  ...(content.kind?.ownLine ? [`[${content.kind.label}]`] : []),
  ...content.name.map((line, i) => (!content.head && content.roomInline && i === content.name.length - 1 ? `${line}${content.roomInline.replace(NBSP, " ")}` : line)),
  ...(content.note ?? []),
  ...(content.room ?? []),
];

describe("a week box names its module first (Philip, 16.11.: no legend of the modules)", () => {
  it("puts the name beside the code where it fits whole, then the room (an iPad's wide box)", () => {
    expect(read(ipad({}))).toEqual(["B180 Jahresabschluss", "Kupferbau, Hörsaal 25"]);
  });

  it("gives the name its own lines under the code where it doesn't fit beside it, at German syllables", () => {
    // iPad Air 11", two sessions side by side: 69 pt wide, four lines. The name was left out here (\"B180 / HS 25\", 16.11.).
    expect(read(ipad({ width: 58, lines: 4, style: "number" }))).toEqual(["B180", "Jahres-", "abschluss", `HS${NBSP}25`]);
  });

  it("drops the code before the room, the room before the name", () => {
    expect(read(ipad({ width: 58, lines: 3, style: "number" }))).toEqual(["Jahres-", "abschluss", `HS${NBSP}25`]);
    expect(read(ipad({ width: 58, lines: 2, style: "number" }))).toEqual(["Jahres-", "abschluss"]);
  });

  it("puts the room after the name on its line where no line is left for it (a 45-minute box)", () => {
    expect(read(ipad({ lines: 1, style: "number", width: 170 }))).toEqual(["B180 Jahresabschluss · HS 25"]);
    expect(read(ipad({ name: "Mathe", code: "S100", lines: 1, width: 110, style: "number" }), "S100")).toEqual(["S100 Mathe · HS 25"]);
  });

  it("measures that line whole, code, name and a pill beside them, against the box (\"B999 BWL · Kupferbau, HS 25\" needed 74 %)", () => {
    // Measured by the name alone, the code's line "B999 BWL · Kupferbau, HS 25" (163 pt) went into a box of 128 pt, and
    // "S100 Mathe · HS 25" into 85 pt: iOS shrank them to 78 % and 73 %. The room keeps its place, the code goes first.
    // The name in semibold, the room after it in the regular face, as `GridBox` draws them.
    const width = (line: string) => textWidth(line.split(" · ")[0] ?? "", "semibold") + textWidth(` · ${line.split(" · ")[1] ?? ""}`, "regular");
    const bwl = read(ipad({ code: "B999", name: "BWL", style: "short", width: 128, lines: 1 }), "B999");
    expect(bwl).toEqual(["BWL · Kupferbau, HS 25"]);
    expect(width(bwl[0] ?? "")).toBeLessThanOrEqual(128 / UNSEEN);
    const mathe = read(ipad({ code: "S100", name: "Mathe", style: "number", width: 85, lines: 1 }), "S100");
    expect(mathe).toEqual(["Mathe · HS 25"]);
    expect(width(mathe[0] ?? "")).toBeLessThanOrEqual(85 / UNSEEN);
    // A pill beside the code takes its share of that line: in 140 pt the room stays and the pill goes, in 150 pt both fit.
    const narrow = ipad({ code: "S100", name: "Mathe", style: "number", kind: "Übung", width: 140, lines: 1 });
    expect([...read(narrow, "S100"), narrow.kind]).toEqual(["S100 Mathe · HS 25", null]);
    const wide = ipad({ code: "S100", name: "Mathe", style: "number", kind: "Übung", width: 150, lines: 1 });
    expect([...read(wide, "S100"), wide.kind]).toEqual(["S100 Mathe · HS 25", { label: "Übung", ownLine: false }]);
  });

  it("keeps the kind beside the code where it fits, else gives it up before the room (B180 Tutorium left out its name, 16.11.)", () => {
    const room = "Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))";
    expect(read(ipad({ kind: "Tutorium", room, style: "bare", width: 131, lines: 3 }))).toEqual(["B180", "Jahresabschluss", "Hörsaal 0.02"]);
    expect(ipad({ kind: "Tutorium", room, style: "bare", width: 131, lines: 3 }).kind).toEqual({ label: "Tutorium", ownLine: false });
    expect(read(ipad({ kind: "Tutorium", room, style: "number", width: 59, lines: 3 }))).toEqual(["Jahres-", "abschluss", `HS${NBSP}0.02`]);
  });

  it("beside a box of its own module, says its kind after the name, ahead of the room (review 17.11.)", () => {
    // iPad Pro 13" landscape, Wednesday 14:15: Mathe's Übung beside a Mathe course that begins in January, 105 pt, three lines.
    const ubung = { code: "S100", name: "Mathe", room: "Neue Aula, Hörsaal 9", style: "short", kind: "Übung", width: 105, lines: 3 } as const;
    const twin = ipad({ ...ubung, twin: true });
    expect(read(twin, "S100")).toEqual(["S100", "Mathe", `Neue Aula, HS${NBSP}9`]);
    expect(twin.kind).toEqual({ label: "Übung", ownLine: false });
    // The tutorial chosen beside the cancelled lecture: the kind's word, on a line of its own where it doesn't fit beside the
    // code, before the room where only one of them fits. It read "Tut" there and "Tutorium" on an iPad Air (review 17.11.).
    const tutorial = ipad({ kind: "Tutorium", room: "Hörsaal 0.02", style: "number", width: 72, lines: 3, twin: true });
    expect([...read(tutorial), tutorial.kind]).toEqual(["[Tutorium]", "Jahres-", "abschluss", { label: "Tutorium", ownLine: true }]);
    expect(read(ipad({ kind: "Tutorium", room: "Hörsaal 0.02", style: "number", width: 72, lines: 3 }))).toEqual(["Jahres-", "abschluss", `HS${NBSP}0.02`]);
  });

  it("says what changed in place of the room, the struck room whole or in its short form", () => {
    const moved = ["Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10", "HS 25"].map((form) => form.replace(/(Hörsaal|Aula) /g, `$1${NBSP}`));
    expect(read(ipad({ code: "E230", name: "Makro II", note: moved, width: 158 }), "E230")).toEqual(["E230 Makro II", `Kupferbau, Hörsaal${NBSP}25`, "statt Neue Aula,", `Hörsaal${NBSP}10`]);
    expect(read(ipad({ code: "E230", name: "Makro II", note: moved, width: 58, lines: 3 }), "E230")).toEqual(["E230", "Makro II", `HS${NBSP}25`]);
    // Without a form that fits whole, the box doesn't break the room: the amber fill says it changed, the sheet where to.
    expect(read(ipad({ code: "E230", name: "Makro II", note: [moved[0]!], width: 58, lines: 3 }), "E230")).toEqual(["E230", "Makro II"]);
    expect(read(phone({ note: ["Fällt aus"] }))).toEqual(["Jahres-", "abschluss", "Fällt aus"]);
  });

  it("after a session moved to another time, names its room where lines are left (E210 said only \"16:00 statt 14:00\")", () => {
    // iPad Pro 13" landscape: the edge case's E210 lecture moved from 14:00 to 16:00 and into another room.
    const moved = { code: "E210", name: "Mikro II", room: "Brechtbau, Raum 037", style: "number", note: ["16:00 statt 14:00", "ab 16:00"], roomAfterNote: true } as const;
    // The room's words held together as `keepRoom` holds them ("Brechtbau 037" never breaks).
    expect(read(ipad({ ...moved, width: 158 }), "E210").map((line) => line.replace(/\s/gu, " "))).toEqual(["E210 Mikro II", "16:00 statt 14:00", "Brechtbau 037"]);
    // The change comes first: where only one line is left, the time takes it and the room goes to the sheet.
    expect(read(ipad({ ...moved, width: 158, lines: 2 }), "E210")).toEqual(["E210 Mikro II", "16:00 statt 14:00"]);
    // A note that says the room (or "Fällt aus") stands in its place, as before.
    expect(read(ipad({ ...moved, roomAfterNote: false, width: 158 }), "E210")).toEqual(["E210 Mikro II", "16:00 statt 14:00"]);
  });

  it("says when a later course begins, also in a narrow strip, before its code", () => {
    // A course beside an Übung that begins in January, in the narrowest strip that keeps a box of its own (`laterWidth`: 54 pt).
    const later = { code: "S100", name: "Mathe", room: null, note: [`ab${NBSP}13.01.`], noteFace: "regular" } as const;
    expect(read(ipad({ ...later, width: 48, lines: 3 }), "S100")).toEqual(["S100", "Mathe", `ab${NBSP}13.01.`]);
    expect(read(ipad({ ...later, width: 48, lines: 2 }), "S100")).toEqual(["Mathe", `ab${NBSP}13.01.`]);
    // Narrower, "ab 13.01." (52 pt) is no line of it, not even shrunk: it is left to the sheet rather than set past the box.
    expect(read(ipad({ ...later, width: 34, lines: 3 }), "S100")).toEqual(["S100", "Mathe"]);
  });

  it("names a box no word of the name fits by its code, without the programme's prefix only where the whole is too wide", () => {
    const brief = (width: number) => phone({ lastCode: "QDS-EC1a", name: "Wahrscheinlichkeitsrechnung", room: null, width, lines: 1, brief: true });
    // "QDS-EC1a" is 63 pt wide in the estimate; a line may shrink to 88 %.
    expect(brief(56)).toMatchObject({ code: true, name: [] });
    expect(brief(56).shortCode).toBeUndefined();
    expect(brief(50)).toMatchObject({ code: true, name: [], shortCode: "EC1a" });
    // A code without a prefix has no shorter form: the box names nothing, and the sheet a tap opens names the module.
    expect(phone({ lastCode: "B180", name: "Wahrscheinlichkeitsrechnung", room: null, width: 20, lines: 1, brief: true })).toMatchObject({ code: false, name: [] });
  });

  it("heads a phone's box with the name, never the code", () => {
    expect(read(phone({ name: "Quant. Methoden", room: "Kupferbau, Hörsaal 21" }))).toEqual(["Quant.", "Methoden", `HS${NBSP}21`]);
    expect(read(phone({ name: "Makro II", room: "Kupferbau, Hörsaal 24", lines: 2 }))).toEqual(["Makro II", `HS${NBSP}24`]);
  });

  it("writes the room in the grid's form or not at all, never another form of its own (review 17.11.)", () => {
    // An iPad Pro's grid writes "Kupferbau, HS 25": a narrow box takes it on two lines, a box without them leaves it out.
    expect(read(ipad({ name: "Mathe", code: "S100", style: "short", width: 76, lines: 4 }), "S100")).toEqual(["S100 Mathe", "Kupferbau,", `HS${NBSP}25`]);
    expect(read(ipad({ name: "Mathe", code: "S100", style: "short", width: 76, lines: 2 }), "S100")).toEqual(["S100 Mathe"]);
  });

  it("takes a shorter form of a long title, and only where none fits its first words, never \"…\"", () => {
    const title = "Managerial Accounting: Control Systems, Top Executives, and Ethics";
    expect(read(phone({ name: title, room: null, lines: 4 }))).toEqual(["Manage-", "rial", "Accoun-", "ting"]);
    expect(read(ipad({ code: "B434", name: title, room: null, width: 131, lines: 3 }), "B434")).toEqual(["B434", "Managerial Accounting"]);
    expect(read(phone({ name: "Advanced Topics in Data Science in Business and Economics", room: null, lines: 2 }))).toEqual(["Advanced", "Topics"]);
  });
});
