// Finding 6 (23.11.): a sheet both in the central data and in the student's ILIAS calendar rang twice ("Abgabe 4 in B110 morgen,
// 12:00" and "B110 BWL: Abgabe Teamblatt IV morgen, 12:00"). One submission rings once, under the central title.
import { describe, expect, it } from "vitest";
import { berlinToUtc, bundledCatalog, publishedCalendar, readCentralFile, type EventState, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import type { RemindedMark } from "../data/deviceRepo";
import { dateChanges } from "./dateChanges";
import { planNotifications, remindedDates, type Reminded } from "./notificationPlan";
import { notificationText } from "./notificationText";

const TODAY = "2026-11-22";
const NOW = berlinToUtc(TODAY, 600);

const base = { optional: false, estimated: false, resit: false, interimTest: false, cancelled: false } as const;
const central = (fields: Partial<StudyEvent> = {}): StudyEvent => ({
  ...base,
  id: "central:2026-11-29-b110-abgabe-teamblatt-iv",
  source: "central",
  topic: "required",
  title: "B110 BWL: Abgabe Teamblatt IV",
  category: "deadline",
  start: "2026-11-29",
  startMinute: 720,
  moduleCode: "B110",
  ...fields,
});
const ilias = (date = "2026-11-29", minute = 720): StudyEvent => ({
  ...base,
  id: `ilias:exc/9001/submission/abc/${date}`,
  source: "ilias",
  title: "Teamblatt 4 Passwort: geheim123",
  category: "deadline",
  start: date,
  startMinute: minute,
  moduleCode: "B110",
  sourceUrl: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
});

function data(events: StudyEvent[], eventStates: EventState[] = []): StudyData {
  return {
    catalog: bundledCatalog(),
    calendar: publishedCalendar(),
    profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
    modules: [],
    events,
    eventStates,
    courses: [],
  };
}

const texts = (events: StudyEvent[], states?: EventState[]) =>
  planNotifications(data(events, states), TODAY, NOW).map((p) => [p.kind, p.at, notificationText(p).body]);

describe("one submission from the central data and ILIAS", () => {
  it("rings once, by the central title, the evening before and that morning", () => {
    const once = [
      ["deadline-eve", berlinToUtc("2026-11-28", 18 * 60), "B110 BWL: Abgabe Teamblatt IV morgen, 12:00"],
      ["deadline-day", berlinToUtc("2026-11-29", 8 * 60), "B110 BWL: Abgabe Teamblatt IV heute, 12:00"],
    ];
    expect(texts([central(), ilias()])).toEqual(once);
    expect(texts([ilias(), central()])).toEqual(once);
    expect(JSON.stringify(texts([central(), ilias()]))).not.toMatch(/geheim|Teamblatt 4/);
  });

  it("rings a sheet's period by its end, once, and ILIAS's 24:00 with the central data's 23:59", () => {
    const period = central({ start: "2026-11-27", end: "2026-11-29", startMinute: undefined, endMinute: 720 });
    expect(texts([period, ilias()]).map(([kind]) => kind)).toEqual(["deadline-open", "deadline-eve", "deadline-day"]);
    expect(texts([central({ startMinute: 23 * 60 + 59 }), ilias("2026-11-29", 1440)])).toHaveLength(2);
  });

  it("rings each on its own when day or time differ: two deadlines, each the student must meet", () => {
    expect(texts([central(), ilias("2026-11-29", 600)])).toHaveLength(4);
    expect(texts([central(), ilias("2026-11-30")])).toHaveLength(4);
  });

  it("rings by ILIAS's half when the central one is only the cohort's word, without its title", () => {
    const rumour = central({ unofficial: true, estimated: true });
    expect(texts([rumour, ilias()]).map(([, , body]) => body)).toEqual(["Abgabe 4 in B110 morgen, 12:00", "Abgabe 4 in B110 heute, 12:00"]);
  });

  it("rings no more once either half is ticked off", () => {
    for (const id of [central().id, ilias().id]) {
      expect(texts([central(), ilias()], [{ eventId: id, done: true, hidden: false, updatedAt: 0 }])).toEqual([]);
    }
  });

  it("rings ILIAS's alone when the central half isn't the student's (another cohort's module)", () => {
    const passed = { ...data([central(), ilias()]), modules: [{ code: "B110", status: "passed" as const }] };
    expect(remindedDates(passed, TODAY).map((item) => [item.event.id, item.twin])).toEqual([[ilias().id, undefined]]);
  });

  // Review 23.11. (T1-1, T1-3): these paired, and the tick on the central date silenced the sheet still due.
  const done = (id: string): EventState => ({ eventId: id, done: true, hidden: false, updatedAt: 0 });
  const bodies = (events: StudyEvent[], states?: EventState[]) => texts(events, states).map(([, , body]) => body);

  it("keeps ringing an ILIAS sheet of another number once the central one is ticked", () => {
    const five = { ...ilias(), title: "Teamblatt 5" };
    expect(bodies([central(), five])).toHaveLength(4);
    expect(bodies([central(), five], [done(central().id)])).toEqual(["Abgabe 5 in B110 morgen, 12:00", "Abgabe 5 in B110 heute, 12:00"]);
  });

  it("keeps ringing an ILIAS sheet next to a central deadline that names no submission", () => {
    const abmeldung = central({ id: "central:abm", title: "B110 BWL: Abmeldung von der Klausur", startMinute: 23 * 60 + 59 });
    const sheet = { ...ilias("2026-11-29", 1440), title: "Übungsblatt 6" };
    expect(bodies([abmeldung, sheet], [done(abmeldung.id)])).toEqual(["Abgabe 6 in B110 morgen bis 24:00", "Abgabe 6 in B110 heute bis 24:00"]);
  });

  it("keeps ringing the mandatory ILIAS sheet once a voluntary central one is ticked", () => {
    expect(bodies([central({ optional: true }), ilias()], [done(central().id)])).toEqual(["Abgabe 4 in B110 morgen, 12:00", "Abgabe 4 in B110 heute, 12:00"]);
  });

  // Review 23.11. (round 3, B1): ILIAS's "Tutoriumsblatt IV" counted as no number and paired with the central sheet III.
  it("keeps ringing ILIAS's sheet IV once the central sheet III is ticked, whichever way ILIAS numbers it", () => {
    const third = central({ id: "central:iii", title: "B110 BWL: Abgabe Tutoriumsblatt III (Tutorium Do)", start: "2026-11-27", end: "2026-11-29", startMinute: undefined, endMinute: 720 });
    for (const title of ["Tutoriumsblatt IV", "Problem Set 4", "Quiz 4"]) {
      const fourth = { ...ilias(), title };
      expect(bodies([third, fourth]), title).toHaveLength(5);
      expect(bodies([third, fourth], [done(third.id)]), title).toEqual(["Abgabe in B110 morgen, 12:00", "Abgabe in B110 heute, 12:00"]);
    }
  });

  // Review 23.11. (round 3, S1): a to-do of the central data paired, and ILIAS's sheet rang as one "Erinnerung" when it was due.
  it("rings an ILIAS sheet as a deadline next to a central to-do of that day and time", () => {
    for (const [titel, sheet] of [
      ["B110 BWL: Korrektur Tutoriumsblatt II ansehen", "Tutoriumsblatt II"],
      ["B110 BWL: Abgabe Tutoriumsblatt III im ILIAS-Kurs prüfen", "Tutoriumsblatt 3"],
    ] as const) {
      const toDo = centralEntry(titel);
      expect(toDo.lookUp, titel).toBe(true);
      const kinds = texts([toDo, { ...ilias("2026-11-24"), title: sheet }]).map(([kind]) => kind);
      expect(kinds.sort(), titel).toEqual(["deadline-day", "deadline-eve", "look-up-day"]);
    }
  });
});

/** A central Frist as the reader makes it of `termine.json`: "bis 12:00" in `ort`, no `bis`. */
function centralEntry(titel: string): StudyEvent {
  const entry = { id: "2026-11-24-b110", titel, datum: "2026-11-24", bis: "", uhrzeit: "", ort: "bis 12:00 · ILIAS-Kurs B110", kategorie: "Frist", status: "offiziell", code: "B110", thema: "pflicht", quelle_url: "", quelle_text: "", info: "", geprueft: "" };
  const read = readCentralFile("termine.json", { schema: 1, termine: [entry] }, () => true);
  if (!read.ok || !read.data[0]) throw new Error(`unread: ${titel}`);
  return read.data[0];
}

describe("\"verschoben\" for a pair", () => {
  const marks = (items: Reminded[]) => dateChanges(null, items, TODAY).marks;
  const items = (events: StudyEvent[]) => remindedDates(data(events), TODAY);

  it("keeps a mark for each half and tells nothing when a pair forms (an ILIAS exercise next to the central date)", () => {
    const before = marks(items([ilias()]));
    const { changes, marks: after } = dateChanges(before, items([central(), ilias()]), TODAY);
    expect(changes).toEqual([]);
    expect(after.map((m: RemindedMark) => m.key).sort()).toEqual(["deadline|ilias:exc/9001/submission/abc","deadline|main|central|b110 bwl abgabe teamblatt iv"].sort());
  });

  it("tells a pair moved together once, under the central title", () => {
    const before = marks(items([central(), ilias()]));
    const { changes } = dateChanges(before, items([central({ start: "2026-11-30" }), ilias("2026-11-30")]), TODAY);
    expect(changes.map((c) => [c.what, c.item.event.id, c.item.from])).toEqual([["moved", central().id, "2026-11-30"]]);
  });

  it("tells the ILIAS half's move once the pair parts, and nothing of the central one that stayed", () => {
    const before = marks(items([central(), ilias()]));
    const { changes } = dateChanges(before, items([central(), ilias("2026-12-01")]), TODAY);
    expect(changes.map((c) => [c.item.event.id, c.item.from])).toEqual([[ilias("2026-12-01").id, "2026-12-01"]]);
  });

  it("tells ILIAS's move when the central half is an estimate the move doesn't count for", () => {
    const estimate = (start: string) => central({ start, estimated: true });
    const before = marks(items([estimate("2026-11-29"), ilias()]));
    const { changes } = dateChanges(before, items([estimate("2026-11-30"), ilias("2026-11-30")]), TODAY);
    expect(changes.map((c) => c.item.event.source)).toEqual(["ilias"]);
  });
});
