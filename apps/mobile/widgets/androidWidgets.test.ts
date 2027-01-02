import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { berlinToUtc, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import config from "../app.config";
import { androidWidgets } from "./androidWidgets";
import { todayRows } from "./fit";
import { SMALLEST_SIZES, widgetSizes } from "./size";
import { widgetTimelines } from "./timeline";

const now = berlinToUtc("2026-11-09", 9 * 60 + 30);
const snapshot: WidgetSnapshot = {
  generatedAt: now,
  today: "2026-11-09",
  weeks: [],
  due: [
    {
      id: "central:steuern",
      kind: "deadline",
      start: "2026-11-11",
      end: "2026-11-11",
      startMinute: 720,
      title: "Anmeldefrist Steuern verstehen und gestalten",
      estimated: false,
      resit: false,
    },
  ],
};
const NONE = { next: [], today: [], week: [] };
const written = (placed: { width: number; height: number }[] = []) =>
  androidWidgets(snapshot, undefined, undefined, { ...NONE, next: placed });

describe("Android's widget entries", () => {
  it("are the iOS widgets' own, without the colours each of those carries", () => {
    const ios = widgetTimelines(snapshot).next;
    expect(written().next[1]?.entries).toEqual(
      ios.map(({ date, props: { items, empty } }) => ({ at: date.getTime(), props: { items, empty } })),
    );
  });

  it("have their texts set once per placed size, and always for the smallest widgets", () => {
    const large = { width: 180.6, height: 210.2 };
    const { next } = written([large, large, { width: 0, height: 0 }]);
    expect(next.map(({ width, height }) => [width, height])).toEqual([
      [130, 130],
      [SMALLEST_SIZES.small.width, SMALLEST_SIZES.small.height],
      [180, 210],
    ]);
    const size = (i: number) => next[i]?.entries[0]?.props.items[0]?.titleSize ?? 0;
    expect(size(2)).toBeGreaterThan(size(1));
  });

  it("set Heute's rows and the week's boxes for their own widget's size", () => {
    const today = { width: 340, height: 220 };
    const week = { width: 340, height: 420 };
    const sized = androidWidgets(snapshot, undefined, undefined, { next: [], today: [today], week: [week] });
    expect(sized.today.map(({ width }) => width)).toEqual([270, 321, 340]);
    const ios = widgetTimelines(snapshot, undefined, undefined, { ...SMALLEST_SIZES, medium: today, large: week });
    expect(ios.today[0]?.props).toMatchObject(sized.today.at(-1)?.entries[0]?.props ?? {});
    expect(ios.week[0]?.props).toMatchObject(sized.week.at(-1)?.entries[0]?.props ?? {});
  });

  it("let a taller Heute show more sessions, and an iPhone's and iPad's the three it had", () => {
    expect(todayRows({ width: 340, height: 380 }).rows).toBe(8);
    for (const screen of [
      { width: 375, height: 667 },
      { width: 430, height: 932 },
      { width: 1024, height: 1366 },
    ])
      expect(todayRows(widgetSizes(screen).medium).rows).toBe(3);
  });

  it("end after the week they cover, and where the list was cut", () => {
    expect(written().next[0]?.until).toBe(berlinToUtc("2026-11-16", 9 * 60 + 30));
    const cards = Array.from({ length: 101 }, (_, i) => ({ from: now + i * 3_600_000, count: i }));
    const { learn } = androidWidgets(snapshot, { plan: [], cards }, undefined, NONE);
    expect(learn[0]?.until).toBe(now + 59 * 3_600_000);
  });

  it("name the page a tap opens: the event's, the Lernplan, or Karteikarten when only cards wait", () => {
    expect(written().next[0]?.entries[0]?.props.items[0]?.route).toBe("/termine/central%3Asteuern");
    expect(written().learn[0]?.entries[0]?.props.route).toBe("/lernplan");
    const cards = [{ from: now, count: 3 }];
    const { learn } = androidWidgets(snapshot, { plan: [], cards }, undefined, NONE);
    expect(learn[0]?.entries[0]?.props.route).toBe("/karteikarten");
  });
});

describe("Android's lock-screen entries", () => {
  const session: WidgetSession = {
    date: "2026-11-09",
    startMinute: 615,
    endMinute: 705,
    moduleCode: "B110",
    moduleName: "Unternehmensführung",
    kind: "lecture",
    room: "Kupferbau HS 25",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: true,
    placeholder: false,
  };
  const exam = { id: "exam:b110", kind: "exam" as const, start: "2026-11-10", end: "2026-11-10", startMinute: 600 };
  const { lockNext, lockClass, learn } = androidWidgets(
    {
      ...snapshot,
      weeks: [{ monday: "2026-11-09", isoWeek: 46, empty: null, sessions: [session] }],
      due: [{ ...exam, moduleCode: "B110", moduleName: "Unternehmensführung", estimated: false, resit: false }],
    },
    undefined,
    undefined,
    NONE,
  );

  it("say what iPhone's lock screen says, and hold no module's name", () => {
    expect(lockNext[0]?.entries[0]?.props.items).toEqual([
      {
        head: "Prüfung B110",
        headLines: 1,
        countdown: "morgen, 10:00",
        stamp: "Di 10.11., 10:00",
        route: "/termine/exam%3Ab110",
      },
    ]);
    expect(lockClass[0]?.entries[0]?.props.items).toEqual([
      { title: "B110 · Vorlesung", when: "heute 10:15–11:45", room: "Kupferbau HS 25", changed: true },
    ]);
    expect(JSON.stringify([lockNext, lockClass, learn])).not.toContain("Unternehmensführung");
  });

  it("keep both lines of a longer central title, which tell two registrations apart", () => {
    const due = [{ ...snapshot.due[0]!, title: "Prüfungsanmeldung Haupttermin WS 2026/27" }];
    const lock = androidWidgets({ ...snapshot, due }, undefined, undefined, NONE).lockNext[0];
    const item = lock?.entries[0]?.props.items[0];
    expect(item).toMatchObject({ headLines: 2, head: expect.stringContaining("Haupttermin") });
    expect(item?.countdown).toContain("in 2 Tagen");
  });

  it("move on when a session starts and ends", () => {
    const { entries } = lockClass[0]!;
    const at = (minute: number) => entries.find((entry) => entry.at === berlinToUtc("2026-11-09", minute))?.props;
    expect(at(615)?.items[0]?.when).toBe("jetzt bis 11:45");
    expect(at(705)).toEqual({ items: [], empty: "Keine Lehrveranstaltungen" });
  });
});

interface IosWidget {
  name: string;
  displayName: string;
  description: string;
}

describe("Android's widget declarations", () => {
  const res = join(import.meta.dirname, "../modules/home-widgets/android/src/main/res");
  const strings = readFileSync(join(res, "values/home_widgets.xml"), "utf8");
  const providers = Object.fromEntries(
    readdirSync(join(res, "xml")).map((name) => [name, readFileSync(join(res, "xml", name), "utf8")]),
  );

  it("put on the lock screen only what names no module there, and keep the others off it (Android 16 and later)", () => {
    const category = (xml: string) => /android:widgetCategory="([^"]+)"/.exec(xml)?.[1];
    expect(Object.fromEntries(Object.entries(providers).map(([name, xml]) => [name, category(xml)]))).toEqual({
      "home_widget_next.xml": "home_screen|not_keyguard",
      "home_widget_today.xml": "home_screen|not_keyguard",
      "home_widget_week.xml": "home_screen|not_keyguard",
      "home_widget_learn.xml": "home_screen|keyguard",
      "lock_widget_next.xml": "home_screen|keyguard",
      "lock_widget_class.xml": "home_screen|keyguard",
    });
  });

  it("say their smallest size so that a launcher keeps to it: Android ignores one above the default size", () => {
    const size = (xml: string, name: string) => Number(new RegExp(`android:${name}="(\\d+)dp"`).exec(xml)?.[1]);
    for (const xml of Object.values(providers))
      for (const side of ["Width", "Height"])
        expect(size(xml, `minResize${side}`)).toBeLessThanOrEqual(size(xml, `min${side}`));
  });

  it("name and describe each widget as iOS does", () => {
    const text = (name: string) => new RegExp(`<string name="${name}">([^<]*)<`).exec(strings)?.[1];
    const ios = (config.plugins ?? [])
      .filter((entry) => Array.isArray(entry) && entry[0] === "expo-widgets")
      .flatMap((entry) => (entry[1] as { widgets: IosWidget[] }).widgets);
    expect(ios.length).toBeGreaterThan(0);
    for (const [id, name] of [
      ["next", "NextDateWidget"],
      ["learn", "LearnWidget"],
      ["today", "TodayWidget"],
      ["week", "WeekWidget"],
      ["class", "NextClassWidget"],
    ]) {
      const widget = ios.find((entry) => entry.name === name);
      expect([text(`home_widget_${id}`), text(`home_widget_${id}_description`)]).toEqual([
        widget?.displayName,
        widget?.description,
      ]);
    }
  });
});
