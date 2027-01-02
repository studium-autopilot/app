import { describe, expect, it } from "vitest";
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { correctedKey, courseGroups, NO_GROUP, withMyGroups, type IliasGroupText } from "./myGroups";

const SEMESTER = "WS 2026/27";
const series = (id: string, kind: CourseSeries["kind"], extra: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source: "central",
  moduleCode: "X100",
  kind,
  title: "Übung",
  semester: SEMESTER,
  ...extra,
});
const session = (
  seriesId: string,
  date: string,
  start: number,
  end: number,
  extra: Partial<Session> = {},
): Session => ({
  seriesId,
  date,
  startMinute: start,
  endMinute: end,
  online: false,
  status: "normal",
  ...extra,
});
const CENTRAL: Timetable = {
  series: [
    series("central:x100-v", "lecture"),
    series("central:x100-t4", "tutorial", { group: "4" }),
    series("central:x100-t5", "tutorial", { group: "5" }),
    series("central:y200-u1", "exercise", { moduleCode: "Y200", group: "1" }),
    series("central:y200-u2", "exercise", { moduleCode: "Y200", group: "2" }),
    series("central:y200-u3", "exercise", { moduleCode: "Y200", group: "3", cancelled: true }),
  ],
  sessions: [
    session("central:x100-v", "2026-10-19", 615, 705),
    session("central:x100-t4", "2026-10-20", 495, 585),
    session("central:x100-t5", "2026-10-27", 615, 705, { room: "Hörsaal 11 (Beispielbau)" }),
    session("central:y200-u1", "2026-10-21", 495, 585, { room: "Raum 1" }),
    session("central:y200-u2", "2026-10-21", 495, 585, { room: "Raum 2" }),
    session("central:y200-u3", "2026-10-22", 615, 705, { status: "cancelled", cancelledBy: "source", room: "Raum 3" }),
  ],
};
const NO_ALMA: Timetable = { series: [], sessions: [] };
const X100 = `${SEMESTER}|X100|tutorial`;
const Y200 = `${SEMESTER}|Y200|exercise`;
const ilias = (title: string, moduleCode = "X100"): IliasGroupText => ({
  title,
  description: "",
  moduleCode,
  semester: null,
});

describe("courseGroups and withMyGroups", () => {
  it("prioritises Alma > ILIAS > student choice, handles declined courses, and lists ambiguous candidates", () => {
    const alma: Timetable = {
      series: [series("alma:x100-tut", "tutorial", { source: "alma", group: "Gruppe 6" })],
      sessions: [],
    };
    expect(
      courseGroups(
        CENTRAL,
        alma,
        [ilias("Gruppe 4: Dienstag 10 - 12")],
        new Map([[X100, "central:x100-t4"]]),
        SEMESTER,
      )[0]?.mine,
    ).toEqual({ seriesId: "alma:x100-tut", via: "alma", label: "Gruppe 6" });

    const [x100, y200] = courseGroups(
      CENTRAL,
      NO_ALMA,
      [ilias("Gruppe 4: Dienstag 10 - 12")],
      new Map([
        [X100, "central:x100-t4"],
        [Y200, NO_GROUP],
      ]),
      SEMESTER,
    );
    expect(x100?.mine).toEqual({ seriesId: "central:x100-t5", via: "ilias", label: "Gruppe 4" });
    expect(y200).toMatchObject({ mine: null, declined: true });

    const [, ambig] = courseGroups(CENTRAL, NO_ALMA, [ilias("Übung 1: Mittwoch 8 - 10", "Y200")], new Map(), SEMESTER);
    expect(ambig).toMatchObject({ mine: null, candidates: ["central:y200-u1", "central:y200-u2"] });
  });

  it("finds a group named by its number alone through the dated sessions inside it", () => {
    const at = (date: string) => ({ date, startMinute: 615, endMinute: 705 });
    const group = { ...ilias("Gruppe 1"), dates: [at("2026-10-27"), at("2026-11-03"), at("2026-11-10")] };
    const [x100] = courseGroups(CENTRAL, NO_ALMA, [group], new Map(), SEMESTER);
    expect(x100?.mine).toEqual({ seriesId: "central:x100-t5", via: "ilias", label: "Gruppe 1" });
    expect(courseGroups(CENTRAL, NO_ALMA, [ilias("Gruppe 1")], new Map(), SEMESTER)[0]?.mine).toBeNull();
  });

  it("keeps the student's choice and the group's own sessions against a time its description names for something else", () => {
    const at = (date: string) => ({ date, startMinute: 495, endMinute: 585 });
    const deadline = { ...ilias("Gruppe 3"), description: "Abgabe der Übungsblätter bis Dienstag 10 Uhr" };
    const mine = (group: IliasGroupText, chosen: [string, string][] = []) =>
      courseGroups(CENTRAL, NO_ALMA, [group], new Map(chosen), SEMESTER)[0];
    expect(mine(deadline)).toMatchObject({ mine: null, candidates: [] });
    expect(mine(deadline, [[X100, "central:x100-t4"]])?.mine).toEqual({ seriesId: "central:x100-t4", via: "choice" });
    const dated = { ...deadline, dates: [at("2026-10-20"), at("2026-10-27"), at("2026-11-03")] };
    expect(mine(dated)?.mine).toMatchObject({ seriesId: "central:x100-t4", via: "ilias" });
  });

  it("keeps the student's correction of ILIAS until ILIAS names another group", () => {
    const named = (title: string, chosen: string, against: string) =>
      courseGroups(
        CENTRAL,
        NO_ALMA,
        [ilias(title)],
        new Map([
          [X100, chosen],
          [correctedKey(X100), against],
        ]),
        SEMESTER,
      )[0];
    const fifth = "Gruppe 1: Dienstag 10 - 12";
    expect(named(fifth, "central:x100-t4", "central:x100-t5")).toMatchObject({
      mine: { seriesId: "central:x100-t4", via: "choice" },
      ilias: "central:x100-t5",
    });
    expect(named(fifth, NO_GROUP, "central:x100-t5")).toMatchObject({ mine: null, declined: true });
    const fourth = "Gruppe 2: Dienstag 8 - 10";
    expect(named(fourth, "central:x100-t5", "central:x100-t5")?.mine).toMatchObject({
      seriesId: "central:x100-t4",
      via: "ilias",
    });
  });

  it("only marks a group its description names in passing, and never one Alma cancelled", () => {
    const guess = { ...ilias("Gruppe 3"), description: "Wir treffen uns dienstags 10 - 12 Uhr." };
    const [x100] = courseGroups(CENTRAL, NO_ALMA, [guess], new Map(), SEMESTER);
    expect(x100).toMatchObject({ mine: null, candidates: ["central:x100-t5"] });
    const gone = { ...ilias("Gruppe 3", "Y200"), description: "Wir treffen uns donnerstags 10 - 12 Uhr." };
    const second = series("central:y200-u4", "exercise", { moduleCode: "Y200", group: "4", cancelled: true });
    const twice: Timetable = {
      series: [...CENTRAL.series, second],
      sessions: [...CENTRAL.sessions, session(second.id, "2026-10-22", 615, 705, { status: "cancelled" })],
    };
    for (const central of [CENTRAL, twice]) {
      const [, y200] = courseGroups(central, NO_ALMA, [gone], new Map(), SEMESTER);
      expect(y200).toMatchObject({ mine: null, candidates: [] });
    }
  });

  it("doesn't take an earlier semester's sessions for this one's", () => {
    const at = (date: string) => ({ date, startMinute: 615, endMinute: 705 });
    const old = { ...ilias("Gruppe 1"), dates: [at("2025-10-28"), at("2025-11-04"), at("2025-11-11")] };
    expect(courseGroups(CENTRAL, NO_ALMA, [old], new Map(), SEMESTER)[0]?.mine).toBeNull();
  });

  it("keeps a cancelled ILIAS group visible while yielding to a student pick of a running group, and filters withMyGroups", () => {
    const cancelledIlias = [ilias("Übung 3: Donnerstag 10 - 12", "Y200")];
    const picked = courseGroups(CENTRAL, NO_ALMA, cancelledIlias, new Map([[Y200, "central:y200-u1"]]), SEMESTER);
    expect(picked.find((c) => c.key === Y200)).toMatchObject({
      mine: { seriesId: "central:y200-u1", via: "choice" },
      iliasCancelled: { seriesId: "central:y200-u3", via: "ilias", cancelled: true },
    });
    const mine = withMyGroups(CENTRAL, picked);
    expect(
      mine.sessions.filter((s) => s.seriesId.startsWith("central:y200")).map((s) => [s.seriesId, s.status]),
    ).toEqual([
      ["central:y200-u1", "normal"],
      ["central:y200-u3", "cancelled"],
    ]);
  });
});
