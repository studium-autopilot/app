/** The model's rules one by one, each on the least data that shows it: `day.test.ts` holds the moments. */
import type { IsoDate, Session, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examOn, registrationStudy, running } from "../../dates/testing/registrationStudy";
import { hours, shortSpan, span } from "./blocks";
import { dayOf, type DayInput } from "./day";
import type { Day } from "./dayTypes";
import { doorOf } from "./door";
import { nameForms } from "./nameForms";
import { CHANGES, EXAM, GUESSED, inputAt, lesson, SERIES, SHEET, TEST } from "./testing/dayStates";

const TUESDAY = "2026-11-17";
const MORNING = 7 * 60;
const on = (sessions: Session[], today: IsoDate = TUESDAY, minute = MORNING, over: Partial<DayInput> = {}): Day =>
  dayOf(inputAt(today, minute, { timetable: { series: SERIES, sessions }, ...over }));
const events = (today: IsoDate, ...list: StudyEvent[]) =>
  dayOf(inputAt(today, MORNING, { study: registrationStudy([running("B180"), running("S100")], list) }));

describe("when a day is far away", () => {
  const classOn = (date: IsoDate) => [lesson("math", date, 480, 600)];

  it("counts the days from a week on while lectures run", () => {
    expect(on(classOn("2026-11-24")).moment).toBe("far");
    expect(on(classOn("2026-11-23")).moment).toBe("soon");
  });

  it("counts them from four days on in a break", () => {
    expect(on(classOn("2027-01-07"), "2027-01-03").moment).toBe("far");
    expect(on(classOn("2027-01-07"), "2027-01-04").moment).toBe("soon");
  });
});

describe("a class", () => {
  const usual = { room: "Neue Aula, Hörsaal 10", startMinute: 600, endMinute: 720 };
  const only = (over: Partial<Session>, input: Partial<DayInput> = {}) =>
    on([lesson("math", TUESDAY, 480, 600, over)], TUESDAY, MORNING, input).blocks[0];

  it("names the old room only where it is another one, and the usual time only where that changed", () => {
    const moved = only({ status: "changed", room: "Kupferbau, Hörsaal 25", usual });
    expect(moved).toMatchObject({ before: { building: "Neue Aula", number: "10" }, was: "statt 10:00–12:00" });
    const later = only({ status: "changed", room: usual.room, usual });
    expect(later).toMatchObject({ before: null, was: "statt 10:00–12:00" });
    const other = only({ status: "changed", usual: { ...usual, startMinute: 480, endMinute: 600 } });
    expect(other?.was).toBeNull();
  });

  it("says nothing of room, time or chat once it falls out", () => {
    const off = on([
      lesson("law", TUESDAY, 480, 600, {
        status: "cancelled",
        cancelledBy: "source",
        usual,
        unofficial: { room: "Hörsaal 3" },
      }),
      lesson("math", TUESDAY, 600, 720),
    ]).blocks[0];
    expect(off).toMatchObject({ off: true, door: null, before: null, place: null, was: null, chat: null });
  });

  it("carries the chat's word", () => {
    expect(only({ unofficial: { room: "Hörsaal 3" } })?.chat).toContain("Hörsaal 3");
  });

  it("has the student's own group, and neither a group nor a room while several could be theirs", () => {
    const own = on([lesson("mathGroup", TUESDAY, 480, 600)]).blocks[0];
    expect(own).toMatchObject({ kind: "Tutorium", group: "Gruppe 4", unsure: false, door: { number: "21" } });
    const both = on(
      [lesson("mathGroup", TUESDAY, 480, 600), lesson("otherGroup", TUESDAY, 480, 600, { room: "Hörsaal 3" })],
      TUESDAY,
      MORNING,
      {
        timetable: {
          series: [...SERIES, { ...SERIES[3], id: "otherGroup", group: "5" } as (typeof SERIES)[number]],
          sessions: [lesson("mathGroup", TUESDAY, 480, 600), lesson("otherGroup", TUESDAY, 480, 600)],
        },
        unsure: new Map([
          ["mathGroup", "math"],
          ["otherGroup", "math"],
        ]),
      },
    ).blocks[0];
    expect(both).toMatchObject({ group: null, door: null, place: "2 Gruppen", unsure: true });
  });

  it("that falls out before the next one stays in what is still ahead", () => {
    const day = on([
      lesson("law", TUESDAY, 480, 600, { status: "cancelled", cancelledBy: "source" }),
      lesson("math", TUESDAY, 600, 720),
    ]);
    expect(day.lead?.name).toBe("Mathe");
    expect(day.later).toMatchObject([{ name: "Jahresabschluss", off: true }]);
  });
});

describe("an exam", () => {
  const exam = (over: Partial<StudyEvent>) => examOn("B180", TUESDAY, over);

  it("without a time stands by its day, without a clock time of its own", () => {
    const day = on([], TUESDAY, MORNING, { study: registrationStudy([running("B180")], [exam({})]) });
    expect(day.lead).toMatchObject({ timed: false, exam: true });
    expect(day.big).toMatchObject({ before: "", value: "heute" });
  });

  it("without a published end names none, and counts from its beginning", () => {
    const at = (minute: number) =>
      on([], TUESDAY, minute, { study: registrationStudy([running("B180")], [exam({ startMinute: 600 })]) });
    expect(at(MORNING).lead).toMatchObject({ ends: false });
    expect(at(630).big).toEqual({ before: "seit", value: "10:00", unit: "Uhr", after: "" });
    const [block] = at(MORNING).blocks;
    expect(block && [span(block), shortSpan(block)]).toEqual(["10:00", "10:00"]);
  });

  it("says that its date is a guess", () => {
    expect(events(TUESDAY, { ...EXAM, estimated: true }).exam).toMatchObject({ guess: "geschätzt" });
    expect(events(TUESDAY, EXAM).exam?.guess).toBeNull();
  });
});

describe("a deadline", () => {
  it("known from the chat only says so, in its line too", () => {
    const { deadline } = events(TUESDAY, GUESSED);
    expect(deadline?.guess).toBe("inoffiziell");
    expect(deadline?.when).toContain("inoffiziell");
    expect(events(TUESDAY, SHEET).deadline?.guess).toBeNull();
  });
});

describe("an interim test", () => {
  it("stands with the next dates from a week before, and never as the next exam", () => {
    const { test, exam } = events(TUESDAY, TEST, EXAM);
    expect(test).toMatchObject({ date: "2026-11-18", at: "17:00", distance: "morgen" });
    expect(exam?.date).toBe("2027-01-30");
    expect(events("2026-11-11", TEST).test).not.toBeNull();
    expect(events("2026-11-10", TEST).test).toBeNull();
    expect(events("2027-01-25", EXAM).test).toBeNull();
  });

  it("goes once it is over, and with a module that is passed", () => {
    const at = (minute: number) =>
      dayOf(
        inputAt("2026-11-18", minute, {
          study: registrationStudy([running("S100")], [TEST]),
          timetable: { series: SERIES, sessions: [lesson("law", "2026-11-19", 480, 600)] },
        }),
      );
    expect(at(18 * 60 + 5).test).toBeNull();
    // The student's own entry stays among the dates when its module is done.
    const own: StudyEvent = { ...TEST, id: "own:test", source: "own" };
    const listed = (status: "running" | "passed") =>
      dayOf(inputAt(TUESDAY, MORNING, { study: registrationStudy([{ code: "S100", status }], [own]) })).test;
    expect(listed("running")).not.toBeNull();
    expect(listed("passed")).toBeNull();
  });

  it("isn't said twice where the drawn day has it", () => {
    const day = events("2026-11-18", TEST);
    expect(day.blocks.map((block) => block.key)).toContain(TEST.id);
    expect(day.test).toBeNull();
  });
});

describe("the days to come", () => {
  const deadline = (id: string, start: IsoDate, over: Partial<StudyEvent> = {}) => ({ ...SHEET, id, start, ...over });

  it("mark each other deadline by its module, the next one apart, and none that costs nothing to miss", () => {
    const day = events(
      TUESDAY,
      SHEET,
      deadline("b", "2026-11-20"),
      deadline("c", "2026-11-23", { source: "central", optional: true }),
      deadline("d", "2026-11-24", { moduleCode: undefined as never }),
    );
    expect(day.dayOf("2026-11-18")).toMatchObject({ deadline: true, due: false, dueFor: null });
    expect(day.dayOf("2026-11-20")).toMatchObject({ deadline: false, due: true, dueFor: "Mathe" });
    expect(day.dayOf("2026-11-23")).toMatchObject({ due: false });
    expect(day.dayOf("2026-11-24")).toMatchObject({ due: true, dueFor: null });
  });

  it("have a colour for each class that takes place and is the student's for sure", () => {
    const day = on(
      [
        lesson("math", TUESDAY, 480, 600),
        lesson("law", TUESDAY, 600, 720, { status: "cancelled", cancelledBy: "source" }),
        lesson("mathGroup", TUESDAY, 720, 840),
      ],
      TUESDAY,
      MORNING,
      { unsure: new Map([["mathGroup", "math"]]) },
    );
    expect(day.dayOf(TUESDAY).classes).toHaveLength(1);
  });

  it("name a day off, and call a week free only when all of its days are", () => {
    const day = on([lesson("math", "2026-11-17", 480, 600)], "2026-05-11");
    expect(day.dayOf("2026-05-14").holiday).toBe("Christi Himmelfahrt");
    expect(day.weeks.find((week) => week.monday === "2026-05-11")?.free).toBe(false);
    expect(day.weeks.find((week) => week.monday === "2026-08-17")?.free).toBe(true);
  });
});

describe("the changes", () => {
  it("stand by their first day still to come, the soonest first", () => {
    const news = dayOf(inputAt("2026-11-19", MORNING, { changes: [...CHANGES].reverse() })).news;
    expect(news.map(({ name, date }) => [name, date])).toEqual([
      ["Jahresabschluss", "2026-11-17"],
      ["Mathe", "2026-11-25"],
      ["Mikro II", "2027-01-07"],
    ]);
  });
});

describe("rooms, names and hours", () => {
  it("reads a room outside the lecture halls as its door says it", () => {
    expect(doorOf("Hörsaal 0.02 (Altes Lager - AL (Haus am Tor))")).toEqual({
      building: "Altes Lager - AL (Haus am Tor)",
      label: "Hörsaal",
      number: "0.02",
    });
    expect(doorOf("Hörsaal Torstr. 001 (AL-Torstr.)")).toMatchObject({ number: "Torstr. 001" });
  });

  it("keeps at least four letters of a shortened name", () => {
    expect(nameForms("Organisation")).not.toContain("Or.");
    expect(nameForms("Organisation").every((form) => form.length > 4)).toBe(true);
  });

  it("writes minutes as hours", () => expect([hours(155), hours(65)]).toEqual(["2:35", "1:05"]));
});
