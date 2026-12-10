import { describe, expect, it } from "vitest";
import type { Timetable } from "../study/timetable/sessions";
import { iliasDateEvents, timetableSessions, type IliasCalendarEntry } from "./iliasDates";

const URL = "https://ovidius.uni-tuebingen.de/goto.php/grp/7301";

describe("ILIAS group sign-up windows", () => {
  it("become a registered window, a quiet date of the student's own group, with its module and without a password", () => {
    const [event] = iliasDateEvents(
      [{ ref: "7301", title: "Tutorium 4 (Passwort: Igel42)", from: "2026-10-15", fromMinute: 1080, until: "2027-04-30", untilMinute: 0, url: URL }],
      [],
      { moduleCodeOf: (ref) => (ref === "7301" ? "S100" : null) },
    );
    expect(event).toMatchObject({
      id: "ilias:grp/7301/registration",
      source: "ilias",
      title: "Tutorium 4",
      category: "ilias",
      topic: "ilias",
      start: "2026-10-15",
      startMinute: 1080,
      end: "2027-04-30",
      endMinute: 0,
      moduleCode: "S100",
      registration: { kind: "course", from: "2026-10-15", fromMinute: 1080, until: "2027-04-30", untilMinute: 0, registered: true },
      sourceUrl: URL,
    });
  });

  it("keep a window with only its end, on that day", () => {
    const [event] = iliasDateEvents([{ ref: "7301", title: "Gruppe 2", until: "2026-10-26", untilMinute: 0, url: URL }], []);
    expect(event).toMatchObject({ start: "2026-10-26", startMinute: 0, registration: { until: "2026-10-26", registered: true } });
    expect(event?.end).toBeUndefined();
  });
});

const GOTO = "https://ovidius.uni-tuebingen.de/goto.php";
const entry = (fields: Partial<IliasCalendarEntry> & Pick<IliasCalendarEntry, "type" | "ref" | "title" | "date">): IliasCalendarEntry => ({
  startMinute: null,
  endDate: fields.date,
  endMinute: null,
  location: "",
  url: fields.type && fields.ref ? `${GOTO}/${fields.type}/${fields.ref}` : null,
  cancelled: false,
  ...fields,
});
const TIMETABLE: Timetable = {
  series: [{ id: "alma:b110-v", source: "alma", moduleCode: "B110", kind: "lecture", title: "B110", semester: "WS 2026/27" }],
  sessions: [{ seriesId: "alma:b110-v", date: "2026-12-14", startMinute: 615, endMinute: 705, online: false, status: "normal" }],
};

describe("the ILIAS calendar's other entries", () => {
  const events = iliasDateEvents(
    [],
    [
      entry({ type: "sess", ref: "8005", title: "Vorlesung 10", date: "2026-12-14", startMinute: 615, endMinute: 705 }),
      entry({ type: "sess", ref: "8315", title: "Klausur Haupttermin", date: "2027-02-06", startMinute: 600, endMinute: 690 }),
      entry({ type: "sess", ref: "8006", title: "Vorlesung 11", date: "2026-12-21", startMinute: 615, endMinute: 705 }),
      entry({ type: "crs", ref: "8006000", title: "S110 Datenanalyse Password: Igel42 im ILIAS-Kurs", date: "2026-10-12" }),
      entry({ type: "grp", ref: "8095", title: "Tutorium 5 (Gruppe startet)", date: "2026-11-04" }),
    ],
    { moduleCodeOf: (ref) => (ref.startsWith("80") ? "B110" : null), isTimetabled: timetableSessions([TIMETABLE]) },
  );
  const byTitle = (title: string) => events.find((e) => e.title === title);

  it("let a session the timetable has only name it: module teaching, which the calendar leaves to the week grid", () => {
    expect(byTitle("Vorlesung 10")).toMatchObject({ category: "teaching", moduleCode: "B110", startMinute: 615, sourceUrl: `${GOTO}/sess/8005` });
    expect(byTitle("Vorlesung 10")?.topic).toBeUndefined();
  });

  it("make every other entry a quiet date the student can hide: an exam session, a session on another day, course and group dates", () => {
    expect(byTitle("Klausur Haupttermin")).toMatchObject({ category: "ilias", topic: "ilias", start: "2027-02-06", startMinute: 600 });
    expect(byTitle("Vorlesung 11")).toMatchObject({ category: "ilias", topic: "ilias" });
    expect(byTitle("Tutorium 5 (Gruppe startet)")).toMatchObject({ category: "ilias", start: "2026-11-04" });
    expect(byTitle("Tutorium 5 (Gruppe startet)")?.startMinute).toBeUndefined();
  });

  it("never keep a course's join password", () => {
    expect(events.map((e) => e.title)).toContain("S110 Datenanalyse");
    expect(JSON.stringify(events)).not.toMatch(/Igel42/);
  });

  it("key an entry by its object, title and date, never a number", () => {
    expect(byTitle("Klausur Haupttermin")?.id).toMatch(/^ilias:sess\/8315\/[0-9a-z]+\/2027-02-06T1000$/);
  });
});
