import { addDays, berlinToUtc, dashboardTiles, widgetSnapshot, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import {
  examOn,
  examWindow,
  GENERAL,
  REENROLMENT,
  registrationStudy,
  running,
} from "../src/screens/dates/testing/registrationStudy";
import { shortDate, textWidth } from "../src/ui/text";
import { widgetColours } from "./colours";
import { dueItems, type DueFit } from "./due";
import { widgetSizes } from "./size";
import { nextProps, todayProps } from "./today";

const colours = widgetColours();
const deadline = (id: string, title: string, start: string, patch: Partial<StudyEvent> = {}): StudyEvent => {
  const { registration: _, place: __, end: ___, ...event } = examWindow(id, start, undefined, { title });
  return { ...event, ...patch };
};
/** A week's sheets, a coming period, an optional offer that closes sooner, and an all-day deadline on a timed one's day. */
const EVENTS = [
  GENERAL,
  REENROLMENT,
  ...Array.from({ length: 6 }, (_, i) =>
    deadline(`blatt-${i}`, `Übungsblatt ${i}`, addDays("2026-12-05", 14 * i), { startMinute: 720 }),
  ),
  deadline("offer", "Mentoring", "2026-12-20", { end: "2027-01-15", optional: true }),
  deadline("career", "Karrieretag", "2027-02-03", { topic: "career" }),
  deadline("antrag", "Antrag", "2027-01-30"),
  deadline("belegung", "Belegung", "2027-02-20", { end: "2027-03-20", startMinute: 540, endMinute: 1439 }),
];
const study = registrationStudy([running("B180")], [...EVENTS, examOn("B180", "2027-01-30")]);
const snapshotOn = (day: string, data = study) =>
  widgetSnapshot(data, { series: [], sessions: [] }, { now: () => berlinToUtc(day, 0) });
/** Room for every title on one line, to read which deadline is named. */
const WIDE: DueFit = {
  title: () => ({ width: 9999, height: 99 }),
  sizes: [12],
  head: { width: 9999, height: 99 },
  headSizes: [12],
  inline: 9999,
};
/** The set title keeps its words together with no-break spaces. */
const plain = (title: string) => title.replaceAll("\u00a0", " ");
const named = (made: string, day: string) => {
  const [item] = dueItems(snapshotOn(made), { date: day, minute: 0 }, ["deadline"], 1, WIDE);
  return item ? [plain(item.title), item.day] : null;
};
const onHeute = (day: string) => {
  const next = dashboardTiles(study, day).nextDeadline;
  return next && [next.event.title, shortDate(next.keyDate, day)];
};

describe("the widgets' next deadline", () => {
  it("is the one due next, not a period that only opens sooner", () => {
    const at = { date: "2027-01-14", minute: 600 };
    const wide = dueItems(snapshotOn("2027-01-14"), at, ["deadline"], 9, WIDE).map((item) => plain(item.title));
    expect(wide.slice(0, 3)).toEqual(["Übungsblatt 3", GENERAL.title, "Antrag"]);
    expect(nextProps(snapshotOn("2027-01-14"), at, colours).items[0]).toMatchObject({ day: "Sa 16.01." });
    expect(todayProps(snapshotOn("2027-01-14"), at, colours).deadline[0]).toMatchObject({ day: "Sa 16.01." });
  });

  it("is Heute's on every day of the winter, also from a timeline made a week before", () => {
    const seen = new Set<string>();
    for (let day = "2026-12-01"; day <= "2027-02-28"; day = addDays(day, 1)) {
      const heute = onHeute(day);
      expect([day, named(day, day)]).toEqual([day, heute]);
      expect([day, named(addDays(day, -6), day)]).toEqual([day, heute]);
      if (heute) seen.add(String(heute[0]));
    }
    expect([...seen]).toEqual(expect.arrayContaining([GENERAL.title, REENROLMENT.title, "Antrag", "Belegung"]));
    expect(seen).not.toContain("Mentoring");
    expect(seen).not.toContain("Karrieretag");
  });

  it("counts a period still to open to its last day and says from when it runs", () => {
    const coming = registrationStudy([], [REENROLMENT]);
    const [item] = nextProps(snapshotOn("2027-01-14", coming), { date: "2027-01-14", minute: 600 }, colours).items;
    expect(item).toMatchObject({
      day: "Mo 15.02.",
      meta: "in 32 Tagen",
      note: "ab 15.01.",
      dialValue: "32",
      dialUnit: "Tage",
    });
    expect(item?.countdown).toContain("endet in 32 Tagen");
    expect(item?.inline).toMatch(/endet in 32 Tagen$/);
    const [opened] = nextProps(snapshotOn("2027-01-14", coming), { date: "2027-01-15", minute: 0 }, colours).items;
    expect(opened).toMatchObject({ day: "Mo 15.02.", meta: "in 31 Tagen", note: "läuft" });
  });

  it("fits a coming period's texts into every widget size, by title and by module", () => {
    const at = { date: "2026-11-16", minute: 600 };
    const screens = [
      [320, 568],
      [375, 667],
      [360, 780],
      [393, 852],
      [414, 736],
      [414, 896],
      [430, 932],
      [744, 1133],
      [810, 1080],
      [1024, 1366],
    ] as const;
    for (const code of [undefined, "B110"])
      for (const mark of [{ estimated: true }, { unofficial: {} } as Partial<StudyEvent>]) {
        const event = { ...GENERAL, ...mark, endMinute: 1439, ...(code ? { moduleCode: code, course: true } : {}) };
        const snapshot = snapshotOn(at.date, registrationStudy([running("B110")], [event as StudyEvent]));
        for (const [width, height] of screens) {
          const sizes = widgetSizes({ width, height });
          const [small] = nextProps(snapshot, at, colours, sizes).items;
          const [tile] = todayProps(snapshot, at, colours, sizes).deadline;
          if (!small || !tile) throw new Error("expected a deadline");
          expect(small.note).toMatch(/^ab 07\.12\. · (geschätzt|inoffiziell)$/);
          expect(small.inline.startsWith("Frist B110 in ")).toBe(code !== undefined);
          // As the layouts draw them: the small widget's and the tile's lines, the lock screen's, the line above the clock.
          expect(textWidth(small.note, "semibold", 12) * 0.8).toBeLessThanOrEqual(sizes.small.width - 32);
          expect(textWidth(small.meta, "regular", 13) * 0.8).toBeLessThanOrEqual(sizes.small.width - 32);
          expect(textWidth(tile.note, "semibold", 12) * 0.7).toBeLessThanOrEqual(108);
          expect(textWidth(small.countdown, "regular", 15) * 0.7).toBeLessThanOrEqual(sizes.lock.width);
          expect(textWidth(small.inline, "regular", 17)).toBeLessThanOrEqual(sizes.inline);
        }
      }
  });
});

describe("an exam on a deadline's day", () => {
  const REGISTRATION = ["Nächste Frist", "Mo 18.01."];
  const EXAM = ["Nächste Prüfung", "Mo 18.01."];
  const SHEET = deadline("blatt", "Übungsblatt", "2027-01-18", { startMinute: 720 });
  const exam = (patch: Partial<StudyEvent> = {}) => examOn("B441", "2027-01-18", patch);
  /** What the small widget and the lock screen name. */
  const first = (events: StudyEvent[], day: string, minute: number) => {
    const data = registrationStudy([running("B441")], events);
    const [item] = nextProps(snapshotOn(day, data), { date: day, minute }, colours).items;
    return item && [item.label, item.day];
  };

  it("comes first days before and until it begins, then the registration that closes that day", () => {
    const events = [GENERAL, exam({ startMinute: 630 })];
    expect(first(events, "2027-01-15", 600)).toEqual(EXAM);
    expect(first(events, "2027-01-18", 629)).toEqual(EXAM);
    expect(first(events, "2027-01-18", 630)).toEqual(REGISTRATION);
  });

  it("comes first without a time too", () => {
    expect(first([SHEET, exam()], "2027-01-18", 600)).toEqual(EXAM);
    expect(first([GENERAL, exam()], "2027-01-18", 600)).toEqual(EXAM);
  });

  it("comes first although a sheet is due earlier that day, an interim test as well", () => {
    expect(first([SHEET, exam({ startMinute: 840 })], "2027-01-18", 600)).toEqual(EXAM);
    const test = exam({ startMinute: 1020, interimTest: true });
    expect(first([SHEET, test], "2027-01-18", 600)).toEqual(["Zwischentest", "Mo 18.01."]);
  });
});
