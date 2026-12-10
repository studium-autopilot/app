import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { berlinToUtc, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { widgetColours } from "./colours";
import type { OldWeekCell, WeekCell, WeekProps } from "./props";
import { weekProps } from "./week";

// The layout runs in the widget extension, where the @expo/ui views and modifiers are globals; here plain stand-ins, so the
// layout function itself can be called with props.
vi.mock("@expo/ui/swift-ui", () => ({ HStack: "HStack", Rectangle: "Rectangle", RoundedRectangle: "RoundedRectangle", Spacer: "Spacer", Text: "Text", VStack: "VStack" }));
vi.mock("@expo/ui/swift-ui/modifiers", () => {
  const modifier = (name: string) => (...args: unknown[]) => ({ modifier: name, args });
  const names = ["accessibilityLabel", "background", "border", "clipShape", "containerBackground", "font", "foregroundStyle", "frame", "lineLimit", "minimumScaleFactor", "monospacedDigit", "padding", "strikethrough"];
  return { ...Object.fromEntries(names.map((name) => [name, modifier(name)])), shapes: { roundedRectangle: modifier("roundedRectangle") } };
});
vi.mock("expo-widgets", () => ({ createWidget: (_name: string, layout: unknown) => layout }));

type Layout = (props: unknown, environment: { colorScheme: "light" | "dark" }) => ReactElement;
const { default: layout } = (await import("./WeekWidget")) as unknown as { default: Layout };
const { default: layoutBefore1117 } = (await import("./testing/weekWidgetBefore1117")) as unknown as { default: Layout };
const { default: layoutBefore1118 } = (await import("./testing/weekWidgetBefore1118")) as unknown as { default: Layout };

/** Every text the layout draws, in order; a Text's modifiers by name, and each one's arguments. */
function texts(node: ReactNode): { text: string; modifiers: string[]; args: Record<string, unknown[]> }[] {
  if (Array.isArray(node)) return node.flatMap(texts);
  if (!isValidElement(node)) return [];
  const props = node.props as { children?: ReactNode; modifiers?: { modifier: string; args: unknown[] }[] };
  const modifiers = props.modifiers ?? [];
  if (node.type === "Text") return [{ text: String(props.children), modifiers: modifiers.map((m) => m.modifier), args: Object.fromEntries(modifiers.map((m) => [m.modifier, m.args])) }];
  return texts(props.children);
}

const colours = widgetColours();
const day = <C>(cells: C[]) => ({ key: "2026-11-16", label: "Mo 16.", today: true, blocks: [cells, []] });
const base = { colours, heading: "Woche", weekLabel: "KW 47", hours: ["8", "10"], legend: [], empty: "" };

describe("WeekWidget's layout", () => {
  it("draws a box's lines as the app set them, the name struck where the session is cancelled, and no legend", () => {
    const cancelled: WeekCell = {
      key: "a",
      swatch: "exception",
      outlined: false,
      lines: [
        { text: "Global", tone: "name", after: "" },
        { text: "Strategy", tone: "name", after: " · HS 21" },
        { text: "Fällt aus", tone: "note", after: "" },
      ],
      // The old layout's fields: the current layout doesn't draw them.
      title: "B110",
      detail: "HS 21",
      flagged: true,
      struck: true,
      shared: false,
      groups: [],
      more: "",
      moreLabel: "",
    };
    const props: WeekProps = { ...base, days: [day([cancelled])] };
    const drawn = texts(layout(props, { colorScheme: "light" }));
    expect(drawn.map((t) => t.text)).toEqual(["Woche", "KW 47", "Mo 16.", "8", "10", "Global", "Strategy", " · HS 21", "Fällt aus"]);
    expect(drawn.find((t) => t.text === "Global")?.modifiers).toContain("strikethrough");
    expect(drawn.find((t) => t.text === "Fällt aus")?.modifiers).not.toContain("strikethrough");
  });

  it("draws a shared box: each module's lines under its bar, a cancelled name struck, then \"+n\" set as a name, said in words", () => {
    const shared: WeekCell = {
      key: "s",
      swatch: "quiet",
      outlined: true,
      lines: [],
      title: "",
      detail: "",
      flagged: false,
      struck: false,
      shared: true,
      groups: [
        { key: "a", swatch: "m2", lines: [{ text: "Mathe", tone: "name", after: "" }], flagged: false, struck: false },
        {
          key: "b",
          swatch: "exception",
          lines: [
            { text: "Mikro II", tone: "name", after: "" },
            { text: "Fällt aus", tone: "note", after: "" },
          ],
          flagged: true,
          struck: true,
        },
      ],
      more: "+1",
      moreLabel: "1 weiterer Termin",
    };
    const drawn = texts(layout({ ...base, days: [day([shared])] }, { colorScheme: "light" }));
    expect(drawn.map((t) => t.text)).toEqual(["Woche", "KW 47", "Mo 16.", "8", "10", "Mathe", "Mikro II", "Fällt aus", "+1"]);
    // In the names' weight and the text colour, not the room's grey: under "HS 22", "+2" read as two more rooms (review 18.11.).
    const more = drawn.find((t) => t.text === "+1");
    expect(more?.args.font).toEqual([{ size: 10, weight: "semibold" }]);
    expect(more?.args.foregroundStyle).toEqual([colours.light.text]);
    expect(more?.args.accessibilityLabel).toEqual(["1 weiterer Termin"]);
    // Props written for the first layout of 18.11. have no `moreLabel`: VoiceOver says the line as it reads.
    const before = texts(layout({ ...base, days: [day([{ ...shared, moreLabel: undefined }])] }, { colorScheme: "light" }));
    expect(before.find((t) => t.text === "+1")?.args.accessibilityLabel).toEqual(["+1"]);
    expect(drawn.find((t) => t.text === "Mathe")?.modifiers).not.toContain("strikethrough");
    expect(drawn.find((t) => t.text === "Mikro II")?.modifiers).toContain("strikethrough");
    expect(drawn.find((t) => t.text === "Fällt aus")?.modifiers).not.toContain("strikethrough");
  });

  it("draws the props an app wrote before it (code and detail per box, a legend) until the app's next timeline update", () => {
    // What the app wrote until 17.11.: an installed widget gets the new layout when the app starts and these props until the
    // app writes its next timeline.
    const old: OldWeekCell = { key: "a", swatch: "m1", outlined: false, title: "S100", detail: "HS 9", flagged: false, struck: false };
    const props = { ...base, days: [day([old, { ...old, key: "b", title: "", detail: "" }])], legend: [{ code: "S100", swatch: "m1" }] };
    const drawn = texts(layout(props, { colorScheme: "dark" }));
    expect(drawn.map((t) => t.text)).toEqual(["Woche", "KW 47", "Mo 16.", "8", "10", "S100", "HS 9"]);
  });

  describe("the layout before 17.11. (testing/weekWidgetBefore1117.tsx) run with the props the app writes now", () => {
    // An installed app that falls back to an older bundle (an emergency launch, an older update published again) runs that
    // bundle's layout against props written by this one until the old app writes its next timeline. The old layout reads
    // `props.legend.length`: a missing legend threw a TypeError, which the extension shows as a red "Error" box.
    const session = (date: string, start: number, end: number, extra: Partial<WidgetSession> = {}): WidgetSession => ({
      date,
      startMinute: start,
      endMinute: end,
      moduleCode: "B110",
      moduleName: "BWL",
      kind: "lecture",
      colour: 1,
      online: false,
      cancelReason: null,
      exception: false,
      placeholder: false,
      ...extra,
    });
    const snapshot = (sessions: WidgetSession[]): WidgetSnapshot => ({
      generatedAt: berlinToUtc("2026-11-16", 9 * 60),
      today: "2026-11-16",
      weeks: [{ monday: "2026-11-16", isoWeek: 47, empty: sessions.length ? null : { kind: "lectureFree" }, sessions }],
      due: [],
    });
    // The props as the widget extension gets them: through the App Group's JSON.
    const written = (sessions: WidgetSession[]) => JSON.parse(JSON.stringify(weekProps(snapshot(sessions), { date: "2026-11-16", minute: 9 * 60 }, colours))) as unknown;

    // A box of its own on Monday and Tuesday (cancelled), three modules sharing Wednesday 10–12, a tutorial without a module.
    const week = () =>
      written([
        session("2026-11-16", 615, 705, { room: "Kupferbau, Hörsaal 9" }),
        session("2026-11-16", 840, 930, { moduleCode: "S100", moduleName: "Mathe", kind: "exercise", colour: 2 }),
        session("2026-11-17", 495, 705, { moduleCode: "B180", moduleName: "Jahresabschluss", cancelReason: "cancelled", exception: true }),
        ...[
          ["B110", "BWL"],
          ["S100", "Mathe"],
          ["B321", "Global Strategy"],
        ].map(([moduleCode, moduleName]) => session("2026-11-18", 615, 705, { moduleCode, moduleName })),
        session("2026-11-19", 615, 705, { moduleCode: undefined, moduleName: undefined, kind: "tutorial", colour: 3 }),
      ]);

    it("doesn't throw, and draws the week with each box's code and room or \"Fällt aus\" as that layout did", () => {
      for (const colorScheme of ["light", "dark"] as const) {
        const drawn = texts(layoutBefore1117(week(), { colorScheme }));
        expect(drawn.length).toBeGreaterThan(0);
        expect(drawn.map((t) => t.text)).toEqual(expect.arrayContaining(["Woche", "KW 47", "B110", "S100", "Kupferbau, Hörsaal 9", "Fällt aus", "Tutorium"]));
        // The cancelled session's code is struck, as before; a shared box says the names it lists as its title (an iPhone SE's
        // three lines: two names and "+1").
        expect(drawn.find((t) => t.text === "B180")?.modifiers).toContain("strikethrough");
        expect(drawn.map((t) => t.text)).toContain("BWL / Mathe +1");
      }
    });

    it("the layout before 18.11. (testing/weekWidgetBefore1118.tsx) draws a shared box's names from its lines", () => {
      for (const colorScheme of ["light", "dark"] as const) {
        const drawn = texts(layoutBefore1118(week(), { colorScheme })).map((t) => t.text);
        expect(drawn).toEqual(expect.arrayContaining(["BWL", "Mathe", "+1", "Jahres-", "abschluss", "Fällt aus", "Tutorium"]));
        expect(drawn).not.toContain("S100");
      }
    });

    it("doesn't throw in a week without sessions either, and says why", () => {
      const drawn = texts(layoutBefore1117(written([]), { colorScheme: "light" }));
      expect(drawn.map((t) => t.text)).toEqual(expect.arrayContaining(["Woche", "KW 47", "vorlesungsfrei"]));
    });

    it("still draws the new props in the current layout, which ignores the old fields and the empty legend", () => {
      const props = written([session("2026-11-16", 615, 705, { room: "HS 9" })]);
      expect(props).toMatchObject({ legend: [] });
      const drawn = texts(layout(props, { colorScheme: "light" })).map((t) => t.text);
      expect(drawn).toContain("BWL");
      expect(drawn).not.toContain("B110");
    });
  });

  it("says \"Noch keine Termine\" before the app wrote anything", () => {
    expect(texts(layout(undefined, { colorScheme: "light" })).map((t) => t.text)).toEqual(["Noch keine Termine"]);
  });
});
