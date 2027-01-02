import {
  berlinToUtc,
  toBerlin,
  type WidgetDue,
  type WidgetSession,
  type WidgetSnapshot,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { widgetColours } from "./colours";
import { widgetTimelines } from "./timeline";
import { nextProps } from "./today";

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
  id: `${kind}-${end}`,
  kind,
  start,
  end,
  estimated: false,
  resit: false,
  ...extra,
});

const snapshot: WidgetSnapshot = {
  generatedAt: berlinToUtc("2026-11-09", 9 * 60 + 30),
  today: "2026-11-09",
  weeks: [
    {
      monday: "2026-11-09",
      isoWeek: 46,
      empty: null,
      sessions: [session("2026-11-09", "10:15", "11:45", { room: "HS 9" })],
    },
  ],
  due: [
    due("deadline", "2026-11-11", "2026-11-11", { startMinute: 720, moduleCode: "B110", moduleName: "BWL" }),
    due("deadline", "2026-11-02", "2026-11-20", { endMinute: 1439, title: "Belegung" }),
  ],
};

describe("widget timeline invariants", () => {
  it("hides untitled ILIAS submissions behind module code on the lock screen and advances once passed (rule 10)", () => {
    expect(nextProps(snapshot, at("2026-11-09", "09:30"), colours).items[0]).toMatchObject({
      head: "Frist B110",
      code: "B110",
      title: "BWL",
    });
    expect(nextProps(snapshot, at("2026-11-11", "12:00"), colours).items[0]).toMatchObject({
      head: "Belegung",
      title: "Belegung",
      note: "läuft",
    });
  });

  it("covers a week of Berlin wall time across the October clock change", () => {
    const autumn: WidgetSnapshot = {
      generatedAt: berlinToUtc("2026-10-19", 10 * 60),
      today: "2026-10-19",
      weeks: [
        { monday: "2026-10-19", isoWeek: 43, empty: null, sessions: [] },
        { monday: "2026-10-26", isoWeek: 44, empty: null, sessions: [session("2026-10-26", "08:00", "09:30")] },
      ],
      due: [],
    };
    const times = widgetTimelines(autumn).today.map((entry) => toBerlin(entry.date.getTime()));
    expect(times).toContainEqual(at("2026-10-26", "09:30"));
  });

  it("caps timelines at 60 entries in time order", () => {
    const hour = 3_600_000;
    const cards = Array.from({ length: 101 }, (_, i) => ({ from: snapshot.generatedAt + i * hour, count: i }));
    const { learn } = widgetTimelines(snapshot, { plan: [], cards });
    expect(learn).toHaveLength(60);
    expect(learn.at(-1)?.props.count).toBe("59");
  });

  it("stores only property-list values (no null or undefined)", () => {
    const leaves = (value: unknown): unknown[] =>
      value !== null && typeof value === "object" ? Object.values(value).flatMap(leaves) : [value];
    const learning = {
      plan: [{ date: "2026-11-09", today: [{ minutes: 25 }], spent: 0 }],
      cards: [{ from: snapshot.generatedAt, count: 16 }],
    };
    const { next, today, week, nextClass, learn } = widgetTimelines(snapshot, learning);
    for (const entry of [...next, ...today, ...week, ...nextClass, ...learn]) {
      expect(leaves(entry.props).filter((value) => value === null || value === undefined)).toEqual([]);
    }
  });
});
