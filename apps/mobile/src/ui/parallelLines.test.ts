import { describe, expect, it } from "vitest";
import type { RoomStyle } from "./boxLines";
import { moreLine, parallelFrame, parallelLayout, parallelNeed, type ParallelEntry, type ParallelGroup } from "./parallelLines";
import { textWidth } from "./textWidth";

const entry = (code: string, name: string, room: string | null, kind: string | null = null): ParallelEntry => ({ code, name, key: code, room, note: null, kind });
const B180 = entry("B180", "Jahresabschluss", "Kupferbau, Hörsaal 22");
const B290 = entry("B290", "Global Strategy", "Kupferbau, Hörsaal 24");
const S100 = entry("S100", "Mathe", "Kupferbau, Hörsaal 25");
const named = (e: ParallelEntry): ParallelEntry => ({ ...e, code: null, kind: null });
const NBSP = String.fromCharCode(0xa0);

/** A group as it reads, line by line. */
const read = (group: ParallelGroup, entries: readonly ParallelEntry[]): string[] => {
  const { content, details } = group;
  const code = entries[group.members[0] ?? 0]?.code;
  const inline = content.roomInline ? content.roomInline.replace(NBSP, " ") : "";
  return [
    ...(content.code ? [`${code}${content.head ? ` ${content.head}${inline}` : ""}`] : []),
    ...content.name.map((line, i) => (!content.head && i === content.name.length - 1 ? `${line}${inline}` : line)),
    ...(content.note ?? []),
    ...(content.room ?? []),
    ...details.flat(),
  ].map((line) => line.replace(new RegExp(NBSP, "g"), " "));
};
const layout = (entries: readonly ParallelEntry[], width: number, height: number, style: RoomStyle = "number") =>
  parallelLayout(entries, width, height, style).groups.map((group) => read(group, entries));

describe("a shared box names each module (Philip, 16.11.: no legend of the modules)", () => {
  it("on an iPhone: every name whole where the rooms would grow the hours too much, the rooms where there is room", () => {
    // iPhone 18 Pro, Thursday 10–12: three sessions in a day column of 64 pt. With their rooms they took eight lines and grew
    // the hours by 80 % (review 17.11.); the names take five.
    const entries = [B180, B290, S100].map(named);
    const need = parallelNeed(entries, 64, "number");
    expect(need).toEqual({ must: 8 + 5 * 16, want: 8 + 8 * 16 });
    expect(layout(entries, 64, need.must)).toEqual([["Jahres-", "abschluss"], ["Global", "Strategy"], ["Mathe"]]);
    expect(layout(entries, 64, need.want)).toEqual([
      ["Jahres-", "abschluss", "HS 22"],
      ["Global", "Strategy", "HS 24"],
      ["Mathe", "HS 25"],
    ]);
  });

  it("keeps its last line clear of the frame: padding and frame counted (Thursday's room sat on the frame, review 17.11.)", () => {
    // Six lines of 16 pt, 3 pt padding and a 1 pt frame above and below: 104 pt. At 102 pt the sixth line no longer fits, and
    // every room goes alike (the names stay).
    const entries = [B180, B290, S100];
    expect(parallelNeed(entries, 138, "number").want).toBe(104);
    expect(layout(entries, 138, 104).flat()).toHaveLength(6);
    expect(layout(entries, 138, 102).flat()).toEqual(["B180 Jahresabschluss", "B290 Global Strategy", "S100 Mathe"]);
  });

  it("on an iPad: code and name on a line, the kind ahead of the room where it fits, the codes for all or none", () => {
    // iPad Air 11", Thursday 10–12: 138 pt wide, six lines. Its neutral fill doesn't say lecture or exercise; the words do.
    const entries = [entry("B180", "Jahresabschluss", "Kupferbau, Hörsaal 22", "Übung"), entry("B290", "Global Strategy", "Kupferbau, Hörsaal 24", "Vorlesung"), entry("S100", "Mathe", "Kupferbau, Hörsaal 25", "Übung")];
    expect(layout(entries, 138, 104)).toEqual([
      ["B180 Jahresabschluss", "Übung · HS 22"],
      ["B290 Global Strategy", "Vorlesung · HS 24"],
      ["S100 Mathe", "Übung · HS 25"],
    ]);
    // iPad Pro 13" landscape: 169 pt wide, the grid's form with the building.
    expect(layout(entries, 169, 104, "short")).toEqual([
      ["B180 Jahresabschluss", "Übung · Kupferbau, HS 22"],
      ["B290 Global Strategy", "Vorlesung · Kupferbau, HS 24"],
      ["S100 Mathe", "Übung · Kupferbau, HS 25"],
    ]);
    // In a form too long for the kind on one line, every room without it, not one with it on two lines.
    expect(layout(entries, 138, 104, "short").map((lines) => lines[1])).toEqual(["Kupferbau, HS 22", "Kupferbau, HS 24", "Kupferbau, HS 25"]);
  });

  it("shortens every module alike where lines run short, never one built differently from the others (review 17.11.)", () => {
    // iPad Pro 13" landscape at 51 pt an hour, Thursday 10–12: five lines for three modules. It read "Jahresabschluss / Übung ·
    // Kupferbau, HS 22 / Global Strategy / Vorlesung · Kupferbau, HS 24 / Mathe · Kupferbau, HS 25": Mathe's room after its
    // name without its kind, the others' on lines of their own with theirs.
    const entries = [entry("B180", "Jahresabschluss", "Kupferbau, Hörsaal 22", "Übung"), entry("B290", "Global Strategy", "Kupferbau, Hörsaal 24", "Vorlesung"), entry("S100", "Mathe", "Kupferbau, Hörsaal 25", "Vorlesung")];
    expect(layout(entries, 170, 8 + 5 * 16, "short")).toEqual([["B180 Jahresabschluss"], ["B290 Global Strategy"], ["S100 Mathe"]]);
    // Six lines: every room on its line with its kind, every code.
    expect(layout(entries, 170, 8 + 6 * 16, "short")).toEqual([
      ["B180 Jahresabschluss", "Übung · Kupferbau, HS 22"],
      ["B290 Global Strategy", "Vorlesung · Kupferbau, HS 24"],
      ["S100 Mathe", "Vorlesung · Kupferbau, HS 25"],
    ]);
    // Where every room fits after its name, every one stands there.
    const short = [entry("E210", "Mikro II", "Kupferbau, Hörsaal 21"), entry("S100", "Mathe", "Kupferbau, Hörsaal 25")];
    expect(layout(short, 138, 8 + 3 * 16)).toEqual([["E210 Mikro II · HS 21"], ["S100 Mathe · HS 25"]]);
    // Any box, any height: the rooms all on lines of their own, all after the name or all left to the list; kinds and codes for
    // all or none.
    for (let lines = 1; lines <= 8; lines++) {
      for (const [width, style] of [[64, "number"], [138, "number"], [170, "short"]] as const) {
        const { groups } = parallelLayout(entries, width, 8 + lines * 16, style);
        const ways = new Set(groups.map(({ content }) => (content.room ? `lines${content.room[0]?.includes(" · ") ? " kind" : ""}` : content.roomInline ? "inline" : "none")));
        expect(ways.size, `${width} pt, ${lines} lines`).toBeLessThanOrEqual(1);
        expect(new Set(groups.map(({ content }) => content.code)).size, `${width} pt, ${lines} lines`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("asks at most three lines for a name, a longer title shows its first words (three titles grew an iPhone's hours 2.45 times)", () => {
    // iPhone 18 Pro, three long catalog titles at once: they asked 15 lines, the hours 93 pt each (review 17.11.).
    const titles = ["Grundlagen der Wirtschaftsinformatik und des Informationsmanagements", "Einführung in die Volkswirtschaftslehre und Wirtschaftspolitik", "Methoden der empirischen Wirtschafts- und Sozialforschung"];
    const entries = titles.map((name, i) => named(entry(`X${i}`, name, null)));
    expect(parallelNeed(entries, 64, "number").must).toBeLessThanOrEqual(8 + 3 * 3 * 16);
    const groups = layout(entries, 64, parallelNeed(entries, 64, "number").must);
    expect(groups).toHaveLength(3);
    for (const [i, lines] of groups.entries()) {
      expect(lines.length).toBeLessThanOrEqual(3);
      expect(titles[i]?.startsWith(lines.join(" ").replace(/- /g, "").replace(/-$/, ""))).toBe(true);
    }
  });

  it("names as many modules whole as fit and counts the rest into \"+n\", rather than cutting every name (\"Jahres- / ab-\")", () => {
    // iPhone SE, Thursday, if the hours could not grow: five lines for six lines of names.
    const entries = [B180, B290, S100].map(named);
    const { groups } = parallelLayout(entries, 59, 8 + 5 * 16, "number");
    expect(groups.map((group) => read(group, entries))).toEqual([["Jahres-", "ab-", "schluss", "HS 22"]]);
    expect(moreLine(groups, entries.length, 59)?.label).toBe("2 weitere Termine");
  });

  it("names a module with several sessions here once, then each session's room", () => {
    // Three groups of an Übung nobody chose yet, at the same time.
    const groups = ["Kupferbau, Hörsaal 22", "Kupferbau, Hörsaal 23", "Neue Aula, Hörsaal 9"].map((room) => named({ ...B180, room }));
    expect(layout(groups, 64, parallelNeed(groups, 64, "number").want)).toEqual([["Jahres-", "abschluss", "HS 22", "HS 23", "HS 9"]]);
    // Where only the name has lines, the name whole.
    expect(layout(groups, 64, parallelNeed(groups, 64, "number").must)).toEqual([["Jahres-", "abschluss"]]);
  });

  it("gives a course that begins later its own name and start, never a line under another session's room (review 17.11.)", () => {
    // iPhone, Wednesday 14:15: Mathe's Übung in Hörsaal 9 and a Mathe course from January. Under one name they read as one
    // session in Hörsaal 9 that begins on 13.01.
    const entries: ParallelEntry[] = [
      { ...named(S100), room: "Neue Aula, Hörsaal 9" },
      { ...named(S100), name: "Tutorium", key: "S100|ab 13.01.", room: null, note: { text: "ab 13.01.", face: "regular" }, later: true },
    ];
    const need = parallelNeed(entries, 65, "number");
    // It can't do without this week's name and the later course's start; its name and the room come where the lines are.
    expect(need).toEqual({ must: 8 + 2 * 16, want: 8 + 4 * 16 });
    const { groups } = parallelLayout(entries, 65, need.want, "number");
    expect(groups.map((group) => group.members)).toEqual([[0], [1]]);
    expect(groups.map((group) => read(group, entries))).toEqual([
      ["Mathe", "HS 9"],
      ["Tutorium", "ab 13.01."],
    ]);
  });

  it("shrinks a course that begins later to its start before this week's room goes (iPhone, review 17.11.)", () => {
    // iPhone 18 Pro, Wednesday 14:15 at 45 pt an hour: three lines. It read "Mathe / Tutorium / ab 13.01.", this week's
    // "HS 9" gone; the later course's own name is the first thing to go, its dashed bar and start stay.
    const entries: ParallelEntry[] = [
      { ...named(S100), room: "Neue Aula, Hörsaal 9" },
      { ...named(S100), name: "Tutorium", key: "S100|ab 13.01.", room: null, note: { text: "ab 13.01.", face: "regular" }, later: true },
    ];
    expect(layout(entries, 65, 8 + 3 * 16)).toEqual([["Mathe", "HS 9"], ["ab 13.01."]]);
    // Two lines: this week's name and the later course's start.
    expect(layout(entries, 65, 8 + 2 * 16)).toEqual([["Mathe"], ["ab 13.01."]]);
    // An iPad, three lines: the later course's code and kind go before the Übung's room or kind.
    const pad: ParallelEntry[] = [
      { ...S100, room: "Neue Aula, Hörsaal 9", kind: "Übung" },
      { ...S100, name: "Tutorium", key: "S100|ab 13.01.", room: null, note: { text: "ab 13.01.", face: "regular" }, kind: null, later: true },
    ];
    expect(layout(pad, 139, 8 + 3 * 16)).toEqual([["S100 Mathe", "Übung · HS 9"], ["ab 13.01."]]);
    expect(layout(pad, 139, 8 + 4 * 16)).toEqual([["S100 Mathe", "Übung · HS 9"], ["S100 Tutorium", "ab 13.01."]]);
  });

  it("gives a cancelled session its own name and \"Fällt aus\" beside a session of its module that takes place", () => {
    // iPhone, Tuesday 8–10 with the B180 tutorial group chosen: the lecture is cancelled, the tutorial takes place.
    const entries: ParallelEntry[] = [
      { ...named(B180), key: "B180|Fällt aus", room: null, note: { text: "Fällt aus", face: "bold" } },
      { ...named(B180), room: "Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))" },
    ];
    const need = parallelNeed(entries, 64, "number");
    expect(need.must).toBe(8 + 5 * 16);
    expect(layout(entries, 64, need.want)).toEqual([
      ["Jahres-", "abschluss", "Fällt aus"],
      ["Jahres-", "abschluss", "HS 0.02"],
    ]);
    expect(layout(entries, 64, need.must)).toEqual([["Jahres-", "abschluss", "Fällt aus"], ["Jahres-", "abschluss"]]);
  });

  it("keeps 1 pt beside the text and 2 after a bar in a phone's column, so its names keep pieces of four letters (review 17.11.)", () => {
    // A 393 pt iPhone's shared box, 62.4 pt: with 12 pt of padding, frame, bar and gap "Jahres-", "ab-", "schluss".
    expect([parallelFrame(62.4).inset, parallelFrame(138).inset]).toEqual([9, 12]);
    expect(layout([B180, B290, S100].map(named), 62.4, 8 + 5 * 16)).toEqual([["Jahres-", "abschluss"], ["Global", "Strategy"], ["Mathe"]]);
  });

  it("counts the modules beyond the box's lines into \"+n\"", () => {
    expect(moreLine(parallelLayout([B180, B290, S100], 64, 40, "number").groups, 3, 64)?.label).toBe("2 weitere Termine");
  });
});

describe("the line under a shared box's names for the sessions it doesn't name (review 18.11.: \"+2\" under \"HS 22\" read as two more rooms)", () => {
  /** A group naming the sessions `members`: only they count. */
  const shown = (...members: number[]): ParallelGroup => ({ members, content: parallelLayout([B180], 200, 200, "number").groups[0]!.content, details: [] });

  it("counts the sessions not named, says them in words for VoiceOver, and is no line where every one is named", () => {
    expect(moreLine([shown(0)], 3, 200)).toEqual({ text: "+2 weitere", label: "2 weitere Termine" });
    expect(moreLine([shown(0)], 2, 200)).toEqual({ text: "+1 weiterer", label: "1 weiterer Termin" });
    // A module named once for three groups of its Übung: its sessions are named, the one beside them is not.
    expect(moreLine([shown(0, 1, 2)], 4, 200)?.label).toBe("1 weiterer Termin");
    expect(moreLine([shown(0), shown(1)], 2, 200)).toBeNull();
  });

  it("has the word only where its line holds it at the names' weight, else \"+n\" alone", () => {
    const wide = textWidth("+3 weitere", "semibold");
    expect(moreLine([], 3, wide)?.text).toBe("+3 weitere");
    expect(moreLine([], 3, wide - 1)).toEqual({ text: "+3", label: "3 weitere Termine" });
  });
});

describe("a shared box's note", () => {
  // "ab 13.01." is one word (52 pt): in a phone's shared box, 40 pt for text, it ran past the box (fit baseline, ×1.35 and up).
  const later: ParallelEntry = { code: null, name: "Mathe", key: "S100|ab", room: null, note: { text: `ab${NBSP}13.01.`, face: "regular" }, kind: null };

  it("stands under its name where a line holds it", () => {
    expect(parallelLayout([later], 70, 200, "number").groups.map((group) => [...group.content.name, ...(group.content.note ?? [])])).toEqual([["Mathe", `ab${NBSP}13.01.`]]);
  });

  it("goes with its module into \"+n\" where no line holds it, never past the box nor dropped under the name alone", () => {
    const { groups } = parallelLayout([later], 49, 200, "number");
    expect(groups).toEqual([]);
    expect(moreLine(groups, 1, 49)?.text).toBe("+1");
  });
});
