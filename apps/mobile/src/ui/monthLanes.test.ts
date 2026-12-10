import { describe, expect, it } from "vitest";
import { chipLines, chipText, kindsBetween, kindsOn, laneCount, monthWeeks, unbreakablePieces, weekHeight, weekLanes, type LanePiece, type MonthEntry } from "./monthLanes";

// The week of Mo 05.10.2026 to So 11.10.
const MONDAY = "2026-10-05";
const entry = (id: string, first: string, last = first, kind: MonthEntry["kind"] = "uni"): MonthEntry => ({ id, kind, label: id, first, last });
const drawn = (row: LanePiece[] | undefined) =>
  (row ?? []).map((p) => (p.kind === "entry" ? `${p.entry.id}@${p.from}+${p.span}` : p.kind === "more" ? `+${p.count}@${p.from}` : `_${p.span}`));

describe("weekLanes", () => {
  it("draws a period as one bar across its days, and singles beside it in their days", () => {
    const week = weekLanes(MONDAY, [entry("Orientierung", "2026-10-05", "2026-10-16"), entry("Party", "2026-10-08", "2026-10-08", "event")], 3);
    expect(drawn(week.rows[0])).toEqual(["Orientierung@0+7"]);
    expect(drawn(week.rows[1])).toEqual(["_3", "Party@3+1", "_3"]);
  });

  it("says where a bar goes on beyond the week, so the edge is drawn open", () => {
    const [piece] = weekLanes(MONDAY, [entry("Vorkurs", "2026-09-28", "2026-10-07")], 3).rows[0] ?? [];
    expect(piece).toMatchObject({ kind: "entry", from: 0, span: 3, continuesLeft: true, continuesRight: false });
  });

  it("puts periods first, so a single never breaks a bar", () => {
    const week = weekLanes(MONDAY, [entry("Prüfung", "2026-10-06", "2026-10-06", "exam"), entry("Woche", "2026-10-05", "2026-10-09", "event")], 3);
    expect(drawn(week.rows[0])).toEqual(["Woche@0+5", "_2"]);
    expect(drawn(week.rows[1])).toEqual(["_1", "Prüfung@1+1", "_5"]);
  });

  it("orders a day's singles by kind, exams first", () => {
    const week = weekLanes(MONDAY, [entry("Talk", MONDAY, MONDAY, "event"), entry("Klausur", MONDAY, MONDAY, "exam"), entry("Frist", MONDAY, MONDAY, "deadline")], 3);
    expect(week.rows.map((row) => drawn(row)[0])).toEqual(["Klausur@0+1", "Frist@0+1", "Talk@0+1"]);
  });

  it("shows '+n' in the last lane of a full day, counting what it covers, and cuts a bar there", () => {
    const entries = [
      entry("A", "2026-10-05", "2026-10-07"),
      entry("B", "2026-10-05", "2026-10-07"),
      entry("C", "2026-10-05", "2026-10-07"),
      entry("D", "2026-10-06", "2026-10-06", "event"),
    ];
    const week = weekLanes(MONDAY, entries, 3);
    expect(drawn(week.rows[2])).toEqual(["C@0+1", "+2@1", "C@2+1", "_4"]);
    const pieces = week.rows[2]?.filter((p) => p.kind === "entry");
    expect(pieces?.map((p) => p.kind === "entry" && [p.continuesLeft, p.continuesRight])).toEqual([
      [false, true],
      [true, false],
    ]);
  });

  it("leaves out entries of other weeks", () => {
    const week = weekLanes(MONDAY, [entry("Früher", "2026-10-01"), entry("Später", "2026-10-12")], 3);
    expect(week.rows.every((row) => drawn(row).join() === "_7")).toBe(true);
  });
});

// Orchestrator, 12.11.: two lines at most per chip, so the day's list stays on an iPad's first screen; never "…".
describe("chipText", () => {
  // Two lines of 27 letters, as a 186 pt cell holds them.
  const fits = (text: string) => {
    let lines = 1;
    let line = 0;
    for (const word of text.split(" ")) {
      if (line && line + 1 + word.length > 27) {
        lines++;
        line = word.length;
      } else line += (line ? 1 : 0) + word.length;
    }
    return lines <= 2;
  };

  it("keeps the whole label and its time where they fit, else the short name with its time", () => {
    expect(chipText({ kind: "deadline", label: "S100 Abgabe Übungsblatt 4" }, "12:00", fits)).toBe("12:00 S100 Abgabe Übungsblatt 4");
    expect(chipText({ kind: "event", label: "Steuern verstehen – clever fürs Studium sparen mit RWT", short: "Steuern verstehen" }, "16:15", fits)).toBe("16:15 Steuern verstehen");
  });

  it("drops the time before the title's words: the day's list has it", () => {
    expect(chipText({ kind: "event", label: "Vortrag „Promovieren als First-Generation-Academic“" }, "12:00", fits)).toBe("Vortrag „Promovieren als First-Generation-Academic“");
  });

  it("leaves a deadline's 'Anmeldefrist' to its frame before it drops a name's last word", () => {
    expect(chipText({ kind: "deadline", label: "Anmeldefrist Unternehmensbesichtigung TRIQBRIQ" }, null, fits)).toBe("Unternehmensbesichtigung TRIQBRIQ");
    expect(chipText({ kind: "event", label: "Anmeldefrist Unternehmensbesichtigung TRIQBRIQ" }, null, fits)).toBe("Anmeldefrist Unternehmensbesichtigung");
  });

  it("takes the name before a quoted title, or the quoted title after a single word", () => {
    expect(chipText({ kind: "event", label: "Vortrag des College of Fellows „Algorithmen als soziale Akteure und juristische Personen?“" }, "18:00", fits)).toBe("18:00 Vortrag des College of Fellows");
    expect(chipText({ kind: "event", label: "Buchvorstellung „Frauen an der Universität Tübingen“: Uni-Jubiläum" }, "18:00", fits)).toBe("18:00 „Frauen an der Universität Tübingen“");
  });

  it("cuts to leading whole words last, never ending on an open quote or a word like 'und'", () => {
    const cut = chipText({ kind: "event", label: "Career-Service-Workshop: Souveränitätstraining und Selbstmarketing für Studentinnen" }, "10:00", fits);
    expect(cut).toBe("Career-Service-Workshop: Souveränitätstraining");
    expect(fits(cut)).toBe(true);
    expect(cut).not.toContain("…");
    // Never a number cut from its word, nor a cut ending on one.
    expect(chipText({ kind: "deadline", label: "TCP-Kurse: Abmeldezeitraum nach dem 2. Belegungszeitraum" }, "18:00", fits)).toBe("TCP-Kurse: Abmeldezeitraum");
    expect(chipText({ kind: "deadline", label: "TCP-Kurse: Anmeldeschluss Studienleistungen WS 2026/27" }, "18:00", fits)).toBe("TCP-Kurse: Anmeldeschluss Studienleistungen");
  });
});

// Shots of 12.11.: the plain word count left "Vortrag" alone where iOS fits the quoted title in two lines.
describe("chipLines", () => {
  it("breaks between words, after a hyphen and at a long word's soft hyphens, as iOS does", () => {
    expect(chipLines("20:15 Fachschaftssitzung", 26)).toBe(1);
    expect(chipLines("Vortrag „Promovieren als First-Generation-Academic“", 26)).toBe(2);
    expect(chipLines("18:00 Infoveranstaltung Außereuropäischer Austausch", 27)).toBe(2);
    expect(chipLines("18:00 Vortrag des College of Fellows „Algorithmen als soziale Akteure und juristische Personen?“", 26)).toBe(4);
  });
});

describe("unbreakablePieces", () => {
  it("cuts each word after a hyphen and at its soft hyphens, keeps a module code with its word, and breaks at a line break", () => {
    expect(unbreakablePieces("Tag der  Arbeit")).toEqual(["Tag", "der", "Arbeit"]);
    expect(unbreakablePieces("First-Generation-Academic")).toEqual(["First-", "Generation-", "Academic"]);
    expect(unbreakablePieces("Datenanalyse")).toEqual(["Da-", "ten-", "ana-", "ly-", "se"]);
    expect(unbreakablePieces("B180 Buchhaltung")).toEqual(["B180 Buchhaltung"]);
    expect(unbreakablePieces("Tag der\nArbeit")).toEqual(["Tag", "der", "Arbeit"]);
  });
});

// Orchestrator, 12.11.: three lanes as in Obsidian where the month leaves the day's list on the first screen, else two.
describe("weekHeight and laneCount", () => {
  const sizes = { top: 30, line: 16, chipPad: 4, gap: 2, bottom: 4, minHeight: 78 };
  const busy = [entry("A", MONDAY), entry("B", MONDAY), entry("C", MONDAY), entry("D", MONDAY)];
  const twoLines = () => 2;

  it("measures each lane by its tallest chip, '+n' as one line, a quiet week at its minimum", () => {
    // Three lanes: two chips of two lines, then "+2".
    expect(weekHeight(weekLanes(MONDAY, busy, 3).rows, twoLines, sizes)).toBe(30 + 4 + 38 + 38 + 22);
    // Two lanes: one chip, then "+3".
    expect(weekHeight(weekLanes(MONDAY, busy, 2).rows, twoLines, sizes)).toBe(30 + 4 + 38 + 22);
    expect(weekHeight(weekLanes(MONDAY, [], 3).rows, twoLines, sizes)).toBe(78);
  });

  it("keeps three lanes where the month fits the first screen with them, else two", () => {
    const month = (lanes: number) => 6 * weekHeight(weekLanes(MONDAY, busy, lanes).rows, twoLines, sizes);
    expect(laneCount(month, 6 * 132)).toBe(3);
    expect(laneCount(month, 6 * 132 - 1)).toBe(2);
    expect(laneCount(month, Infinity)).toBe(3);
  });
});

describe("monthWeeks and kindsBetween", () => {
  it("lays a month out from the week of its 1st, four to six weeks", () => {
    expect(monthWeeks(2026, 11)).toEqual(["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(monthWeeks(2027, 2)).toEqual(["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]);
  });

  // Review o1 (12.11.), gap 7: the iPad's legend moves into the month's head line and names what the month holds.
  it("names the kinds on the month's days, a period reaching in counted, exams first", () => {
    const entries = [entry("Talk", "2026-10-05", "2026-10-05", "event"), entry("Pause", "2026-09-28", "2026-10-06"), entry("Klausur", "2026-10-20", "2026-10-20", "exam"), entry("Frist", "2026-11-20", "2026-11-20", "deadline")];
    expect(kindsBetween("2026-10-05", "2026-11-08", entries)).toEqual(["exam", "uni", "event"]);
  });
});

describe("kindsOn", () => {
  it("names each kind on a day once, exams first, periods on every day they cover", () => {
    const entries = [entry("Talk", "2026-10-07", "2026-10-07", "event"), entry("Talk 2", "2026-10-07", "2026-10-07", "event"), entry("Pause", "2026-10-05", "2026-10-09"), entry("Klausur", "2026-10-07", "2026-10-07", "exam")];
    expect(kindsOn("2026-10-07", entries)).toEqual(["exam", "uni", "event"]);
    expect(kindsOn("2026-10-09", entries)).toEqual(["uni"]);
    expect(kindsOn("2026-10-10", entries)).toEqual([]);
  });
});
