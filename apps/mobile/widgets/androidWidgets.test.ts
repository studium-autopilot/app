import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { berlinToUtc, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import config from "../app.config";
import { androidWidgets } from "./androidWidgets";
import { SMALLEST_SIZES } from "./size";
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
const written = (placed: { width: number; height: number }[] = []) =>
  androidWidgets(snapshot, undefined, undefined, { next: placed });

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

  it("end after the week they cover, and where the list was cut", () => {
    expect(written().next[0]?.until).toBe(berlinToUtc("2026-11-16", 9 * 60 + 30));
    const cards = Array.from({ length: 101 }, (_, i) => ({ from: now + i * 3_600_000, count: i }));
    const { learn } = androidWidgets(snapshot, { plan: [], cards }, undefined, { next: [] });
    expect(learn[0]?.until).toBe(now + 59 * 3_600_000);
  });

  it("name the page a tap opens: the event's, the Lernplan, or Karteikarten when only cards wait", () => {
    expect(written().next[0]?.entries[0]?.props.items[0]?.route).toBe("/termine/central%3Asteuern");
    expect(written().learn[0]?.entries[0]?.props.route).toBe("/lernplan");
    const cards = [{ from: now, count: 3 }];
    const { learn } = androidWidgets(snapshot, { plan: [], cards }, undefined, { next: [] });
    expect(learn[0]?.entries[0]?.props.route).toBe("/karteikarten");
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
  const providers = readdirSync(join(res, "xml")).map((name) => readFileSync(join(res, "xml", name), "utf8"));

  it("keep every home-screen widget off the lock screen, which never shows module names (Android 16 and later)", () => {
    expect(providers.length).toBeGreaterThan(0);
    for (const xml of providers) expect(xml).toContain('android:widgetCategory="home_screen|not_keyguard"');
  });

  it("say their smallest size so that a launcher keeps to it: Android ignores one above the default size", () => {
    const size = (xml: string, name: string) => Number(new RegExp(`android:${name}="(\\d+)dp"`).exec(xml)?.[1]);
    for (const xml of providers)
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
    ]) {
      const widget = ios.find((entry) => entry.name === name);
      expect([text(`home_widget_${id}`), text(`home_widget_${id}_description`)]).toEqual([
        widget?.displayName,
        widget?.description,
      ]);
    }
  });
});
