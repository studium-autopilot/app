import { describe, expect, it } from "vitest";
import { groupLabel, matchMyGroup, parseGroupSlot, roomKey, type GroupOffer } from "./myGroup";

/** Offers hold real times: the central timetable has already applied c.t. */
const offer = (seriesId: string, weekday: number, start: number, end: number, room: string, extra: Partial<GroupOffer> = {}): GroupOffer => ({
  seriesId,
  moduleCode: "X100",
  kind: "tutorial",
  semester: "WS 2026/27",
  weekday,
  startMinute: start,
  endMinute: end,
  room,
  ...extra,
});

const LIST = [
  offer("central:x100-t5", 2, 615, 705, "Hörsaal 11 (Beispielbau)", { group: "5" }),
  offer("central:x100-t4", 2, 495, 585, "Hörsaal 7 (Beispielhaus)", { group: "4" }),
  offer("central:x100-t8", 3, 855, 945, "Hörsaal 22 (Beispielbau)", { group: "8" }),
  offer("central:x100-t9", 3, 855, 945, "Seminarraum 0.02 (Beispielbau)", { group: "9" }),
  offer("central:y200-u2", 3, 495, 585, "Hörsaal Beispielstr. 001 (Haus)", { moduleCode: "Y200", kind: "exercise" }),
];

describe("parseGroupSlot", () => {
  it.each([
    ["Gruppe 4: Dienstag 10 - 12, Hörsaal 11 (Erika Beispiel)", { weekday: 2, startMinute: 600, endMinute: 720, room: "11" }],
    ["Gruppe 4 · Gruppe 4 - Mi. 8:00 - 10:00 - Hörsaal 1 (Beispielhaus 2)", { weekday: 3, startMinute: 480, endMinute: 600, room: "1" }],
    [
      "Tutorium 1 - Dienstag, 08:15 - 09: 45 Uhr · Termin: Dienstag, 08:15 - 09: 45 Uhr Tutor: Max Muster Ort: Hörsaal 0.02 (Bau)",
      { weekday: 2, startMinute: 495, endMinute: 585, room: "0.2" },
    ],
    ["Gruppe 2: Freitags 14-16 Uhr bei Erika Beispiel", { weekday: 5, startMinute: 840, endMinute: 960 }],
    ["Dienstag, 14.10 - 16.12, 10-12 Uhr", { weekday: 2, startMinute: 600, endMinute: 720 }],
    ["Gruppe 2 (Anna Montag) Dienstag 10-12", { weekday: 2, startMinute: 600, endMinute: 720 }],
    ["MO 10-12", { weekday: 1, startMinute: 600, endMinute: 720 }],
    ["di 10-12", { weekday: 2, startMinute: 600, endMinute: 720 }],
    ["Mittwoch 10.15 - 11.45, Raum 3", { weekday: 3, startMinute: 615, endMinute: 705, room: "3" }],
    ["Gruppe 7: Donnerstag 12-14, Seminarraum E 02", { weekday: 4, startMinute: 720, endMinute: 840, room: "E2" }],
  ])("%s", (text, slot) => {
    expect(parseGroupSlot(text)).toEqual(slot);
  });

  it.each([
    "Gruppe 4",
    "Do 8-10 und Fr 12-14",
    "Dienstag 8-10 oder 12-14",
    "Gruppe 4 - 10 - 12",
    "Gruppe 4 (Di 10-12)",
    "Dienstag 5-6",
    "Dienstag 8-14",
  ])("says nothing rather than guess: %s", (text) => {
    expect(parseGroupSlot(text)).toBeNull();
  });

  it("never carries a tutor's name into the result", () => {
    expect(JSON.stringify(parseGroupSlot("Gruppe 2: Freitags 14-16 Uhr bei Erika Beispiel"))).not.toMatch(/Erika|Beispiel/);
  });
});

describe("groupLabel and roomKey", () => {
  it.each([
    ["Gruppe 4: Dienstag 10 - 12 (Erika Beispiel)", "Gruppe 4"],
    ["TUTORIUM 1 - Dienstag", "Tutorium 1"],
    ["Übungsgruppe Nr. 3b", "Übungsgruppe 3b"],
    ["Mathe Gruppe 4", null],
  ])("label of %s", (title, label) => {
    expect(groupLabel(title)).toBe(label);
  });

  it.each([
    ["Hörsaal Beispielstr. 001 (Haus)", "1"],
    ["Hörsaal S320 (Bau)", "S320"],
    ["Seminarraum E 02 (WiWi Sem Mohl)", "E2"],
    ["Raum E02", "E2"],
    ["Hörsaal 0.02 (VG Wilhelmstraße)", "0.2"],
    ["Hörsaal 11 (Universitätskasse u.a.)", "11"],
    ["online per Zoom", ""],
  ])("room key of %s", (room, key) => {
    expect(roomKey(room)).toBe(key);
  });
});

describe("matchMyGroup", () => {
  const slot = (weekday: number, start: number, end?: number, room?: string) => ({
    weekday,
    startMinute: start,
    ...(end !== undefined ? { endMinute: end } : {}),
    ...(room ? { room } : {}),
  });
  const match = (s: ReturnType<typeof slot> | null, code: string | null = "X100", semester = "WS 2026/27", list = LIST) =>
    matchMyGroup(s, code, semester, list);

  it.each([
    ["the nominal hours, read as c.t.", slot(2, 600, 720), "central:x100-t5"],
    ["the real hours", slot(2, 615, 705), "central:x100-t5"],
    ["a start one minute late", slot(2, 616, 705), "central:x100-t5"],
    ["the room among two at the same time", slot(3, 840, 960, "0.2"), "central:x100-t9"],
    ["another module", slot(3, 480, 600, "1"), "central:y200-u2"],
  ])("matches %s", (_, s, id) => {
    const code = id.includes("y200") ? "Y200" : "X100";
    expect(match(s, code)).toEqual({ kind: "matched", seriesId: id });
  });

  it("start and end each within 15 minutes", () => {
    expect([720, 690, 721, 689].map((end) => match(slot(2, 615, end)).kind)).toEqual(["matched", "matched", "no-match", "no-match"]);
    expect(match(slot(2, 631, 705)).kind).toBe("no-match");
    expect(match(slot(2, 615)).kind).toBe("matched");
  });

  it("is ambiguous when neither room nor time decides", () => {
    expect(match(slot(3, 840, 960, "99"))).toEqual({ kind: "ambiguous", candidates: ["central:x100-t8", "central:x100-t9"] });
    expect(match(slot(3, 840, 960)).kind).toBe("ambiguous");
  });

  it("prefers the room over the closer time, and the closer time when no room fits", () => {
    const two = [offer("tut-1", 4, 600, 720, "Raum 1 (Beispielbau)"), offer("tut-2", 4, 615, 705, "Raum 2 (Beispielbau)")];
    const m = (s: ReturnType<typeof slot>) => matchMyGroup(s, "X100", "WS 2026/27", two);
    expect(m(slot(4, 615, 705))).toEqual({ kind: "matched", seriesId: "tut-2" });
    expect(m(slot(4, 605, 715))).toEqual({ kind: "matched", seriesId: "tut-1" });
    expect(m(slot(4, 607, 712))).toEqual({ kind: "ambiguous", candidates: ["tut-1", "tut-2"] });
    expect(m(slot(4, 615, 705, "9"))).toEqual({ kind: "matched", seriesId: "tut-2" });
    expect(m(slot(4, 615, 705, "1"))).toEqual({ kind: "matched", seriesId: "tut-1" });
    // "10 - 12" may mean 10:00 sharp or c.t.: both groups fit.
    expect(m(slot(4, 600, 720)).kind).toBe("ambiguous");
  });

  it("lets room and time decide among every group, a group Alma cancelled too; a running one only breaks a tie they leave", () => {
    // The verifier's probe (17.11.): tut-1 Thu 10–12 Raum 1 runs, tut-2 at the same time in Raum 2 is cancelled, tut-3 Fri runs.
    // Mondays: two cancelled groups at one time.
    const list = [
      offer("tut-1", 4, 600, 720, "Raum 1 (Beispielbau)"),
      offer("tut-2", 4, 600, 720, "Raum 2 (Beispielbau)", { cancelled: true }),
      offer("tut-3", 5, 600, 720, "Raum 3 (Beispielbau)"),
      offer("tut-4", 1, 615, 705, "Raum 4 (Beispielbau)", { cancelled: true }),
      offer("tut-5", 1, 615, 705, "Raum 5 (Beispielbau)", { cancelled: true }),
      offer("tut-6", 2, 615, 705, "Raum 6 (Beispielbau)"),
      offer("tut-7", 2, 615, 705, "Raum 7 (Beispielbau)"),
      offer("tut-8", 2, 615, 705, "Raum 8 (Beispielbau)", { cancelled: true }),
    ];
    const m = (s: ReturnType<typeof slot> | null) => matchMyGroup(s, "X100", "WS 2026/27", list);
    expect(m(parseGroupSlot("Gruppe 2: Donnerstag 10 - 12, Raum 2"))).toEqual({ kind: "matched", seriesId: "tut-2" });
    expect(m(slot(4, 600, 720, "1"))).toEqual({ kind: "matched", seriesId: "tut-1" });
    // Neither room nor time decides: the running group.
    expect(m(slot(4, 600, 720))).toEqual({ kind: "matched", seriesId: "tut-1" });
    expect(m(slot(4, 600, 720, "9"))).toEqual({ kind: "matched", seriesId: "tut-1" });
    // Several running ones fit: only they are the candidates.
    expect(m(slot(2, 600, 720))).toEqual({ kind: "ambiguous", candidates: ["tut-6", "tut-7"] });
    expect(m(slot(2, 600, 720, "8"))).toEqual({ kind: "matched", seriesId: "tut-8" });
    // Only cancelled groups fit: the student's group is cancelled either way.
    expect(m(slot(1, 600, 720))).toEqual({ kind: "ambiguous", candidates: ["tut-4", "tut-5"] });
    expect(m(slot(1, 600, 720, "5"))).toEqual({ kind: "matched", seriesId: "tut-5" });
  });

  it("reports why nothing matched", () => {
    expect(match(slot(2, 600, 720), null)).toEqual({ kind: "no-code" });
    expect(match(null)).toEqual({ kind: "no-time" });
    expect(match(slot(2, 600, 720), "X100", "SS 2027")).toEqual({ kind: "no-match" });
  });

  it("works end to end from an ILIAS title", () => {
    expect(match(parseGroupSlot("Gruppe 4: Dienstag 10 - 12, Hörsaal 11"))).toEqual({ kind: "matched", seriesId: "central:x100-t5" });
    expect(match(parseGroupSlot("Gruppe 8: Mittwoch 14 - 16")).kind).toBe("ambiguous");
  });
});
