import { berlinToUtc, toBerlin, type WidgetDue, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { widgetColours } from "./colours";
import { widgetTimelines } from "./timeline";
import { nextProps, todayProps } from "./today";
import { weekProps } from "./week";

const colours = widgetColours();
const at = (date: string, clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return { date, minute: (h ?? 0) * 60 + (m ?? 0) };
};

function session(date: string, start: string, end: string, extra: Partial<WidgetSession> = {}): WidgetSession {
  return {
    date,
    startMinute: at(date, start).minute,
    endMinute: at(date, end).minute,
    moduleCode: "B110",
    moduleName: "BWL",
    kind: "lecture",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
    ...extra,
  };
}

const due = (kind: WidgetDue["kind"], start: string, end: string, extra: Partial<WidgetDue> = {}): WidgetDue => ({
  kind,
  start,
  end,
  estimated: false,
  resit: false,
  ...extra,
});

// Monday 9 November 2026.
const snapshot: WidgetSnapshot = {
  generatedAt: berlinToUtc("2026-11-09", 9 * 60 + 30),
  today: "2026-11-09",
  weeks: [
    {
      monday: "2026-11-09",
      isoWeek: 46,
      empty: null,
      sessions: [
        session("2026-11-09", "10:15", "11:45", { room: "HS 9" }),
        session("2026-11-09", "14:15", "15:45", { moduleCode: "S100", moduleName: "Mathe", kind: "exercise", colour: 2 }),
        session("2026-11-10", "08:15", "11:45"),
        session("2026-11-11", "16:15", "17:45", { cancelReason: "cancelled", exception: true }),
        session("2026-11-12", "10:15", "11:45", { cancelReason: "dayOff" }),
      ],
    },
    { monday: "2026-11-16", isoWeek: 47, empty: null, sessions: [session("2026-11-16", "10:15", "11:45")] },
    { monday: "2026-11-23", isoWeek: 48, empty: { kind: "lectureFree" }, sessions: [] },
  ],
  due: [
    // An ILIAS submission: no title on the lock screen.
    due("deadline", "2026-11-11", "2026-11-11", { startMinute: 720, moduleCode: "B110", moduleName: "BWL" }),
    due("deadline", "2026-11-02", "2026-11-20", { endMinute: 1439, title: "Belegung" }),
    due("exam", "2027-02-08", "2027-02-08", { startMinute: 540, moduleCode: "S100", moduleName: "Mathe", estimated: true, resit: true }),
  ],
};

describe("next deadline", () => {
  it("counts days from the moment; a row without a title the lock screen may show names its module, by its code on the lock screen", () => {
    const props = nextProps(snapshot, at("2026-11-09", "09:30"), colours);
    expect(props.items).toEqual([
      {
        swatch: "deadline",
        label: "Nächste Frist",
        title: "BWL",
        titleSize: 20,
        titleLines: 1,
        day: "Mi 11.11.",
        meta: "in 2 Tagen · 12:00",
        note: "",
        head: "Frist B110",
        headSize: 15,
        headLines: 1,
        countdown: "in 2 Tagen",
        stamp: "Mi 11.11., 12:00",
        code: "B110",
        dialValue: "2",
        dialUnit: "Tage",
        inline: "Frist B110 in 2 Tagen",
      },
    ]);
  });

  it("counts down on the lock screen: tomorrow and today with the time, a running period to its end", () => {
    expect(nextProps(snapshot, at("2026-11-10", "08:00"), colours).items[0]).toMatchObject({ countdown: "morgen, 12:00", dialValue: "1", dialUnit: "Tag" });
    expect(nextProps(snapshot, at("2026-11-11", "08:00"), colours).items[0]).toMatchObject({ countdown: "heute, 12:00", dialValue: "12:00", dialUnit: "heute" });
    const running = nextProps(snapshot, at("2026-11-11", "12:00"), colours).items[0];
    expect(running).toMatchObject({ head: "Belegung", countdown: "endet in 9 Tagen", code: "Frist", inline: "Belegung endet in 9 Tagen" });
    const exam = nextProps(snapshot, at("2026-11-20", "23:59"), colours).items[0];
    expect(exam).toMatchObject({ head: "Prüfung S100", stamp: "Mo 08.02., 09:00 · Nachholtermin · geschätzt" });
  });

  it("keeps the inline line short: a central title with a module code gives way to kind and code", () => {
    const test = due("interimTest", "2026-11-13", "2026-11-13", { startMinute: 1020, title: "Zwischentest 1 S100 Mathe", moduleCode: "S100" });
    const item = nextProps({ ...snapshot, due: [test] }, at("2026-11-12", "08:00"), colours).items[0];
    // The rectangular widget has the title on two lines, the number kept with what follows it.
    expect(item).toMatchObject({ head: "Zwischentest\n1 S100 Mathe", headLines: 2, inline: "Zwischentest S100 morgen, 17:00" });
  });

  it("moves on once the deadline's time passed, to a running period dated by its end and named by its title", () => {
    const item = nextProps(snapshot, at("2026-11-11", "12:00"), colours).items[0];
    expect(item).toMatchObject({ title: "Belegung", day: "Fr 20.11.", meta: "in 9 Tagen · 23:59", note: "läuft" });
  });

  it("drops a period once its end time passed, and names an exam without a title by its module", () => {
    const item = nextProps(snapshot, at("2026-11-20", "23:59"), colours).items[0];
    expect(item).toMatchObject({ label: "Nächste Prüfung", title: "Mathe", code: "S100", day: "Mo 08.02.", note: "Nachholtermin · geschätzt" });
  });
});

describe("today", () => {
  it("lists sessions that haven't ended, with the module's name, kind and room", () => {
    const props = todayProps(snapshot, at("2026-11-09", "12:00"), colours);
    expect(props.heading).toBe("Heute");
    expect(props.sessions.map((s) => [s.time, s.title, s.detail, s.swatch])).toEqual([["14:15–15:45", "Mathe · Übung", "", "o2"]]);
  });

  it("names a session without a module by its kind alone", () => {
    const course: WidgetSession = session("2026-11-09", "14:15", "15:45", { kind: "seminar" });
    delete course.moduleCode;
    delete course.moduleName;
    const week = { monday: "2026-11-09", isoWeek: 46, empty: null, sessions: [course] };
    expect(todayProps({ ...snapshot, weeks: [week] }, at("2026-11-09", "12:00"), colours).sessions[0]?.title).toBe("Seminar");
  });

  it("shows the next teaching day after the last session, skipping days with only break cancellations", () => {
    expect(todayProps(snapshot, at("2026-11-09", "16:00"), colours).heading).toBe("Morgen");
    const thursday = todayProps(snapshot, at("2026-11-12", "08:00"), colours);
    expect(thursday.heading).toBe("Mo 16.11.");
    const wednesday = todayProps(snapshot, at("2026-11-11", "08:00"), colours);
    expect(wednesday.sessions[0]).toMatchObject({ detail: "Fällt aus", flagged: true, struck: true, swatch: "exception" });
  });
});

describe("the cohort's unofficial word", () => {
  it("says \"inoffiziell\" in words where a widget can't show the ⓘ: a session's detail, the lock screen's line, a date's note", () => {
    const hinted: WidgetSnapshot = {
      ...snapshot,
      weeks: [{ monday: "2026-11-09", isoWeek: 46, empty: null, sessions: [session("2026-11-09", "14:15", "15:45", { room: "HS 9", unofficial: { startMinute: 870 } })] }],
      due: [due("exam", "2026-11-20", "2026-11-20", { moduleCode: "S100", estimated: true, unofficial: true })],
    };
    expect(todayProps(hinted, at("2026-11-09", "12:00"), colours).sessions[0]).toMatchObject({ detail: "inoffiziell: ab 14:30", struck: false });
    expect(nextProps(hinted, at("2026-11-09", "12:00"), colours).items[0]).toMatchObject({ note: "inoffiziell" });
  });
});

describe("week", () => {
  it("lays the plan week out in two-hour blocks from 8:00, a long session continuing in the next block", () => {
    const props = weekProps(snapshot, at("2026-11-10", "09:00"), colours);
    expect(props.weekLabel).toBe("KW 46");
    expect(props.hours).toEqual(["8", "10", "12", "14", "16"]);
    const tuesday = props.days[1];
    expect(tuesday?.today).toBe(true);
    // Named as the app's week names the module, not by its code; the continuation says nothing.
    expect(tuesday?.blocks.map((cells) => cells.map((c) => c.lines.map((line) => line.text)))).toEqual([[["BWL"]], [[]], [], [], []]);
    expect(props.days[0]?.blocks[1]?.[0]?.lines).toEqual([
      { text: "BWL", tone: "name", after: "" },
      // A no-break space keeps the number with its word, as in the app's boxes.
      { text: `HS${String.fromCharCode(0xa0)}9`, tone: "room", after: "" },
    ]);
    // No legend: every box names its module (Philip, 16.11.). The empty list stays for the layout before 17.11. (WeekWidget.test.ts),
    // with each box's old code and detail.
    expect(props.legend).toEqual([]);
    expect(props.days[0]?.blocks[1]?.[0]).toMatchObject({ title: "B110", detail: "HS 9" });
    expect(props.days[0]?.blocks[3]?.[0]).toMatchObject({ title: "S100", detail: "" });
    expect(tuesday?.blocks[1]?.[0]).toMatchObject({ title: "", detail: "" });
  });

  it("strikes a cancelled session's name and says \"Fällt aus\" where its room stood", () => {
    const wednesday = weekProps(snapshot, at("2026-11-10", "09:00"), colours).days[2];
    expect(wednesday?.blocks[4]?.[0]).toMatchObject({
      swatch: "exception",
      struck: true,
      lines: [
        { text: "BWL", tone: "name", after: "" },
        { text: "Fällt aus", tone: "note", after: "" },
      ],
    });
  });

  it("lists sessions sharing a block in one box by their names, as Heute's week, never by a code", () => {
    const busy: WidgetSnapshot = {
      ...snapshot,
      weeks: [
        {
          monday: "2026-11-09",
          isoWeek: 46,
          empty: null,
          sessions: [
            ["B110", "BWL"],
            ["S100", "Mathe"],
            ["E101", "Mikro I"],
          ].map(([code, name], i) => session("2026-11-13", "10:15", "11:45", { moduleCode: code, moduleName: name, colour: i + 1 })),
        },
      ],
    };
    const friday = weekProps(busy, at("2026-11-09", "09:00"), colours).days[4];
    expect(friday?.blocks[1]).toHaveLength(1);
    expect(friday?.blocks[1]?.[0]?.groups.map((group) => group.lines.map((line) => line.text))).toEqual([["BWL"], ["Mathe"], ["Mikro I"]]);
  });

  it("shows the coming week on the weekend and says why a week is empty", () => {
    expect(weekProps(snapshot, at("2026-11-14", "10:00"), colours)).toMatchObject({ heading: "Nächste Woche", weekLabel: "KW 47" });
    expect(weekProps(snapshot, at("2026-11-23", "10:00"), colours)).toMatchObject({ hours: [], empty: "vorlesungsfrei" });
  });
});

describe("timeline", () => {
  it("adds entries at session ends, passing deadlines and midnights, and drops entries that look the same", () => {
    const { today, week } = widgetTimelines(snapshot);
    const times = today.map((entry) => toBerlin(entry.date.getTime()));
    expect(times.slice(0, 4)).toEqual([at("2026-11-09", "09:30"), at("2026-11-09", "11:45"), at("2026-11-09", "15:45"), at("2026-11-10", "00:00")]);
    // Saturday and Sunday show the same coming week.
    expect(week.map((entry) => toBerlin(entry.date.getTime()).date)).not.toContain("2026-11-15");
  });

  it("covers a week of Berlin wall time across the clock change in October, not 7 × 24 hours", () => {
    // Monday 19 October 2026, 10:00 summer time; the clocks go back on Sunday the 25th.
    const sessions = [session("2026-10-26", "08:00", "09:30")];
    const autumn: WidgetSnapshot = {
      generatedAt: berlinToUtc("2026-10-19", 10 * 60),
      today: "2026-10-19",
      weeks: [
        { monday: "2026-10-19", isoWeek: 43, empty: null, sessions: [] },
        { monday: "2026-10-26", isoWeek: 44, empty: null, sessions },
      ],
      due: [],
    };
    const times = widgetTimelines(autumn).today.map((entry) => toBerlin(entry.date.getTime()));
    expect(times).toContainEqual(at("2026-10-26", "09:30"));
  });

  it("gives two rows of one module at one time keys of their own, and each week box a key of its own", () => {
    const twin = session("2026-11-09", "14:15", "15:45", { room: "HS 21" });
    const busy: WidgetSnapshot = { ...snapshot, weeks: [{ monday: "2026-11-09", isoWeek: 46, empty: null, sessions: [twin, { ...twin, room: "HS 22" }] }] };
    const keys = todayProps(busy, at("2026-11-09", "09:30"), colours).sessions.map((row) => row.key);
    expect(new Set(keys).size).toBe(2);
    const long = session("2026-11-09", "08:15", "13:45");
    const week = weekProps({ ...snapshot, weeks: [{ monday: "2026-11-09", isoWeek: 46, empty: null, sessions: [long, { ...long, date: "2026-11-10" }] }] }, at("2026-11-09", "09:30"), colours);
    const cellKeys = week.days.flatMap((day) => day.blocks.flat().map((cell) => cell.key));
    expect(cellKeys.length).toBeGreaterThan(2);
    expect(new Set(cellKeys).size).toBe(cellKeys.length);
  });

  it("carries the student's colour set in every entry, the default (the Obsidian set) unless told otherwise", () => {
    const app = widgetColours("app");
    const { next, today, week, learn } = widgetTimelines(snapshot, undefined, "app");
    for (const entry of [...next, ...today, ...week, ...learn]) expect(entry.props.colours).toEqual(app);
    expect(app).not.toEqual(colours);
    expect(widgetTimelines(snapshot).today[0]?.props.colours).toEqual(widgetColours("obsidian"));
  });

  it("keeps the first 60 entries of a busier week, in time order", () => {
    // A new card count every hour for 100 hours: 101 different entries, the midnights between them look like the hour before.
    const hour = 3_600_000;
    const start = snapshot.generatedAt;
    const cards = Array.from({ length: 101 }, (_, i) => ({ from: start + i * hour, count: i }));
    const { learn } = widgetTimelines(snapshot, { plan: [], cards });
    expect(learn).toHaveLength(60);
    expect(learn.map((entry) => entry.date.getTime())).toEqual(Array.from({ length: 60 }, (_, i) => start + i * hour));
    expect(learn.at(-1)?.props.count).toBe("59");
  });

  it("stores only property-list values (no null or undefined)", () => {
    const leaves = (value: unknown): unknown[] =>
      value !== null && typeof value === "object" ? Object.values(value).flatMap(leaves) : [value];
    const learning = { plan: [{ date: "2026-11-09", today: [{ minutes: 25 }], spent: 0 }], cards: [{ from: snapshot.generatedAt, count: 16 }] };
    const { next, today, week, nextClass, learn } = widgetTimelines(snapshot, learning);
    for (const entry of [...next, ...today, ...week, ...nextClass, ...learn]) {
      expect(leaves(entry.props).filter((value) => value === null || value === undefined)).toEqual([]);
    }
  });
});
