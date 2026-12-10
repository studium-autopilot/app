// Review 23.11. (T1-2): the detail screen's "Erledigt" read and wrote only its own event, while Termine struck both halves of
// one submission. Ticked on the ILIAS row, the central row said "offen", and on, then off, left the ILIAS tick in place.
import type { EventState, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { eventTick, tickDetail } from "./eventTick";

const base = { category: "deadline", start: "2026-11-29", startMinute: 720, moduleCode: "B110", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false } as const;
const central: StudyEvent = { ...base, id: "central:blatt-iv", source: "central", topic: "required", title: "B110 BWL: Abgabe Teamblatt IV" };
const ilias: StudyEvent = { ...base, id: "ilias:exc/9001/submission/abc/2026-11-29", source: "ilias", title: "Teamblatt 4" };
const other: StudyEvent = { ...base, id: "central:abm", source: "central", title: "B110 BWL: Abmeldung von der Klausur" };
const done = (...ids: string[]): EventState[] => ids.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 }));

describe("eventTick", () => {
  it("shows the twin's tick, says where it came from, and switching off clears both halves", () => {
    const tick = eventTick(central, [central, ilias], done(ilias.id));
    expect(tick).toEqual({ done: true, viaTwin: ilias, ticks: [central.id], clears: [central.id, ilias.id] });
    expect(tickDetail(tick, "iPhone")).toBe("mit der ILIAS-Abgabe abgehakt, nicht mehr in Heute, Erinnerungen und Widgets");
    expect(tickDetail(eventTick(ilias, [central, ilias], done(central.id)), "iPhone")).toBe("mit der Frist der zentralen Daten abgehakt, nicht mehr in Heute, Erinnerungen und Widgets");
  });

  it("clears both when both are ticked, and only its own when the twin is open", () => {
    expect(eventTick(central, [central, ilias], done(central.id, ilias.id))).toEqual({ done: true, ticks: [central.id], clears: [central.id, ilias.id] });
    const own = eventTick(central, [central, ilias], done(central.id));
    expect(own).toEqual({ done: true, ticks: [central.id], clears: [central.id] });
    expect(tickDetail(own, "iPhone")).toBe("abgehakt, nicht mehr in Heute, Erinnerungen und Widgets");
    expect(tickDetail(own, "iPad")).toBe("abgehakt, nicht mehr in Heute, Erinnerungen und Widgets");
    // The Windows app has no reminders and no widgets, Android no widgets.
    expect(tickDetail(own, "PC")).toBe("abgehakt, nicht mehr in Heute");
    expect(tickDetail(own, "Android")).toBe("abgehakt, nicht mehr in Heute und Erinnerungen");
  });

  it("reads only its own tick without a twin", () => {
    expect(eventTick(other, [other, ilias], done(ilias.id))).toEqual({ done: false, ticks: [other.id], clears: [other.id] });
    expect(tickDetail(eventTick(other, [other, ilias], done(ilias.id)), "iPhone")).toBe("offen");
  });
});

// Review 23.11. (S4): while the student's group isn't known, a sheet stands once per tutorial weekday ("je nach Gruppe"), and
// ticking one date left the others open: they rang next for a sheet already handed in.
describe("eventTick for a sheet's dates per tutorial weekday", () => {
  const day = (tag: string, weekday: number, start: string): StudyEvent => ({
    ...central, id: `central:${start}-blatt-iii-${tag}`, title: `B110 BWL: Abgabe Tutoriumsblatt III (Tutorium ${tag})`, start, forGroups: { kind: "tutorial", weekday, unsure: { week: "2026-11-24" } },
  });
  const [sunday, monday, tuesday] = [day("Di", 2, "2026-11-22"), day("Mi", 3, "2026-11-23"), day("Do", 4, "2026-11-24")];
  // ILIAS's exercise, due with the Thursday groups: Tuesday's date's twin.
  const sheet: StudyEvent = { ...ilias, title: "Tutoriumsblatt III", start: "2026-11-24" };
  const events = [sunday, monday, tuesday, sheet];

  it("ticks every weekday's date at once, so picking a group later keeps the tick", () => {
    expect(eventTick(monday, events, [])).toEqual({ done: false, ticks: [monday.id, sunday.id, tuesday.id], clears: [monday.id] });
    // ILIAS's row: its twin keeps its own tick through it, the other dates are ticked.
    expect(eventTick(sheet, events, []).ticks).toEqual([sheet.id, sunday.id, monday.id]);
  });

  it("is on when any of them is ticked, and switching it off clears every tick", () => {
    const tick = eventTick(tuesday, events, done(sunday.id, monday.id));
    expect(tick).toMatchObject({ done: true, clears: [tuesday.id, sunday.id, monday.id] });
    expect(tickDetail(tick, "iPhone")).toBe("abgehakt, nicht mehr in Heute, Erinnerungen und Widgets");
    expect(eventTick(sunday, events, done(sheet.id))).toMatchObject({ done: true, clears: [sunday.id, sheet.id] });
    expect(eventTick(tuesday, events, done(sheet.id)).viaTwin).toBe(sheet);
  });

  // Review round 2, 23.11. (2): after the student picked their group, switching off cleared only the date shown. The other
  // weekdays' dates stayed ticked out of view, and once the group changed (another pick, or Alma cancelling it) they silenced
  // the sheet the student had marked open.
  it("switching off after a pick clears the sheet's dates the list no longer shows, and ILIAS's twin of one", () => {
    // As the central data has them: the student's group not applied yet.
    const all = [sunday, monday, tuesday].map((date): StudyEvent => ({ ...date, forGroups: { kind: "tutorial", weekday: date.forGroups?.weekday ?? 0 } }));
    const [own] = all as [StudyEvent];
    // The Tuesday groups picked: the list keeps Sunday's date, and ILIAS's row, which pairs with none of what it shows.
    const listed = [own, sheet];
    const ticked = eventTick(monday, events, []).ticks;
    const off = eventTick(own, listed, done(...ticked), all);
    expect(off).toMatchObject({ done: true, clears: [sunday.id, monday.id, tuesday.id] });
    expect(ticked.filter((id) => !off.clears.includes(id))).toEqual([]);
    // Ticked on ILIAS's row while the group wasn't known: Sunday's, Monday's and the row itself, Tuesday's through the pair.
    const viaIlias = eventTick(sheet, events, []).ticks;
    expect(eventTick(own, listed, done(...viaIlias), all).clears).toEqual([sunday.id, monday.id, sheet.id]);
    // Without the sheet's other dates (another kind of entry), only what the list shows.
    expect(eventTick(own, listed, done(own.id, monday.id)).clears).toEqual([own.id]);
  });

  // Review round 3, 23.11. (3): switched off on ILIAS's row after a pick, it cleared only that row. Sunday's and Monday's dates
  // stayed ticked, so the sheet stayed silent, also after Alma cancelled the group the student had picked.
  it("switching off ILIAS's row after a pick clears the dates its tick reached while the group wasn't known", () => {
    const all = [sunday, monday, tuesday].map((date): StudyEvent => ({ ...date, forGroups: { kind: "tutorial", weekday: date.forGroups?.weekday ?? 0 } }));
    const ticked = eventTick(sheet, events, []).ticks;
    expect(ticked).toEqual([sheet.id, sunday.id, monday.id]);
    // The Tuesday groups picked: the list keeps Sunday's date and ILIAS's row.
    const off = eventTick(sheet, [all[0] as StudyEvent, sheet], done(...ticked), all);
    expect(off).toMatchObject({ done: true, clears: [sheet.id, sunday.id, monday.id] });
    expect(ticked.filter((id) => !off.clears.includes(id))).toEqual([]);
  });
});
