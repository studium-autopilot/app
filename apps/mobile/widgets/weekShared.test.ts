import { berlinToUtc, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { whole } from "../src/screens/today/testing/weekDevices";
import { widgetColours } from "./colours";
import type { WeekGroup } from "./props";
import { largeWidgetSize, SMALLEST_LARGE, type WidgetSize } from "./size";
import { weekProps } from "./week";
import { textWidth } from "../src/ui/textWidth";
import { boxSpace, toMeasured } from "./weekBox";
import { sharedSpace, sharedText } from "./weekShared";

const session = (moduleCode: string | undefined, moduleName: string | undefined, extra: Partial<WidgetSession> = {}): WidgetSession => ({
  date: "2026-11-19",
  startMinute: 615,
  endMinute: 705,
  ...(moduleCode ? { moduleCode } : {}),
  ...(moduleName ? { moduleName } : {}),
  kind: "lecture",
  colour: 1,
  online: false,
  cancelReason: null,
  exception: false,
  placeholder: false,
  ...extra,
});

/** The demo's shared slots, as Heute's week shows them: Monday 10–12 and Thursday 10–12. */
const MATHE = session("S100", "Mathe", { room: "Hörsaal 21", colour: 2 });
const MIKRO = session("E210", "Mikro II", { room: "Hörsaal 24", colour: 3 });
const JAHRESABSCHLUSS = session("B180", "Jahresabschluss", { room: "Hörsaal 22", colour: 4 });
const STRATEGY = session("B321", "Global Strategy", { room: "Brechtbau 037", colour: 5, kind: "exercise" });

const SIZES: Record<string, WidgetSize> = {
  "iPhone SE": SMALLEST_LARGE,
  "iPhone 18 Pro": largeWidgetSize({ width: 402, height: 874 }),
  "iPhone Pro Max": largeWidgetSize({ width: 430, height: 932 }),
  "iPad mini": largeWidgetSize({ width: 744, height: 1133 }),
  "iPad Pro 13-inch": largeWidgetSize({ width: 1032, height: 1376 }),
};

const nameLines = (group: WeekGroup) => group.lines.filter((line) => line.tone === "name").map((line) => line.text);
const allText = (groups: readonly WeekGroup[]) => groups.flatMap((group) => group.lines.map((line) => line.text + line.after));
const CODES = /\b[A-Z]{1,4}\d{2,4}[a-z]?\b/;

describe("a shared box of the large widget", () => {
  for (const [device, size] of Object.entries(SIZES)) {
    it(`names each module whole and by no code, in its colour, on ${device}`, () => {
      const { column, row } = boxSpace(size, 5);
      const { groups, more } = sharedText([MATHE, MIKRO], column, row);
      expect(more).toBe("");
      expect(groups.map((group) => group.swatch)).toEqual(["m2", "m3"]);
      expect(whole(nameLines(groups[0]!), "Mathe")).toBe(true);
      expect(whole(nameLines(groups[1]!), "Mikro II")).toBe(true);
      expect(allText(groups).join(" ")).not.toMatch(CODES);
    });
  }

  it("says the sessions it doesn't name as \"+n weitere\" where its line holds that, else \"+n\", and in words for VoiceOver (review 18.11.)", () => {
    const crowded = [JAHRESABSCHLUSS, STRATEGY, MATHE, MIKRO];
    const said: Record<string, string> = {};
    for (const [device, size] of Object.entries(SIZES)) {
      const { column, row } = boxSpace(size, 7);
      const { groups, more, moreLabel } = sharedText(crowded, column, row);
      const hidden = crowded.length - groups.length;
      expect(more, device).toMatch(new RegExp(`^[+]${hidden}( weitere)?$`));
      expect(moreLabel, device).toBe(`${hidden} weitere Termine`);
      if (more.includes(" ")) expect(textWidth(more, "semibold"), device).toBeLessThanOrEqual(toMeasured(sharedSpace(column, row).more));
      said[device] = more.replace(/\d+/, "n");
    }
    // An iPhone SE's column (49 pt inside) holds the number alone, an iPhone 18 Pro's (53 pt) the word too.
    expect(said).toMatchObject({ "iPhone SE": "+n", "iPhone 18 Pro": "+n weitere" });
  });

  it("gives the names that fit and \"+n\" for the others, never a code", () => {
    const { column, row } = boxSpace(SMALLEST_LARGE, 5);
    // Three lines on an iPhone SE: "Jahres-", "abschluss", then "+3" for the rest of the slot.
    expect(sharedSpace(column, row).lines).toBe(3);
    const crowded = [JAHRESABSCHLUSS, STRATEGY, MATHE, MIKRO];
    const { groups, more } = sharedText(crowded, column, row);
    expect(groups.length).toBeGreaterThan(0);
    expect(more).toBe(`+${crowded.length - groups.length}`);
    expect(whole(nameLines(groups[0]!), "Jahresabschluss")).toBe(true);
    const lines = groups.reduce((sum, group) => sum + group.lines.length, 0);
    expect(lines).toBeLessThanOrEqual(sharedSpace(column, row).lines - 1);
    expect(allText(groups).join(" ")).not.toMatch(CODES);
  });

  it("keeps a cancelled session's strike-through and \"Fällt aus\" under its name, in the change's colour", () => {
    const { column, row } = boxSpace(largeWidgetSize({ width: 402, height: 874 }), 5);
    const cancelled = { ...MIKRO, cancelReason: "cancelled" as const, exception: true };
    const { groups } = sharedText([MATHE, cancelled], column, row);
    expect(groups[1]).toMatchObject({ swatch: "exception", flagged: true, struck: true });
    expect(groups[1]?.lines).toEqual([
      { text: "Mikro II", tone: "name", after: "" },
      { text: "Fällt aus", tone: "note", after: "" },
    ]);
    expect(groups[0]).toMatchObject({ swatch: "m2", flagged: false, struck: false });
  });

  it("says the cohort's word in words, and names a session without a module by its kind", () => {
    const { column, row } = boxSpace(largeWidgetSize({ width: 402, height: 874 }), 5);
    const moved = { ...MATHE, unofficial: { room: "Hörsaal 9" } };
    const own = session(undefined, undefined, { kind: "tutorial", colour: 0 });
    const { groups } = sharedText([moved, own], column, row);
    expect(allText(groups)).toEqual(expect.arrayContaining(["Mathe", "Tutorium"]));
    expect(allText(groups).join(" ")).toContain("inoffiziell:");
    expect(allText(groups).join(" ")).not.toContain("ⓘ");
  });
});

describe("the large widget's week with a shared slot", () => {
  const snapshot = (sessions: WidgetSession[]): WidgetSnapshot => ({
    generatedAt: berlinToUtc("2026-11-16", 9 * 60),
    today: "2026-11-16",
    weeks: [{ monday: "2026-11-16", isoWeek: 47, empty: null, sessions }],
    due: [],
  });
  const colours = widgetColours();

  it("draws one framed box on the neutral fill per shared block, its continuation empty, and keeps the fields an older layout draws", () => {
    const long = { ...MIKRO, endMinute: 13 * 60 };
    const props = weekProps(snapshot([MATHE, long, { ...JAHRESABSCHLUSS, date: "2026-11-20" }]), { date: "2026-11-16", minute: 9 * 60 }, colours);
    const thursday = props.days[3]!;
    const [box] = thursday.blocks[1]!;
    expect(thursday.blocks[1]).toHaveLength(1);
    expect(box).toMatchObject({ shared: true, swatch: "quiet", outlined: true, title: "Mathe / Mikro II", more: "" });
    expect(box?.groups.map((group) => group.swatch)).toEqual(["m2", "m3"]);
    // A layout before 18.11. draws the box's lines: every group's, in order.
    expect(box?.lines).toEqual(box?.groups.flatMap((group) => group.lines));
    // 12–14: Mikro II alone runs on, as the shared box it started in (Heute's week draws one box for the span).
    expect(thursday.blocks[2]).toEqual([expect.objectContaining({ shared: true, swatch: "quiet", groups: [], lines: [] })]);
    // A block with a session of its own keeps its box, and so does its continuation.
    expect(props.days[4]?.blocks[1]).toEqual([expect.objectContaining({ shared: false, groups: [], more: "" })]);
    const alone = weekProps(snapshot([{ ...MIKRO, endMinute: 13 * 60 }]), { date: "2026-11-16", minute: 9 * 60 }, colours);
    expect(alone.days[3]?.blocks[2]).toEqual([expect.objectContaining({ shared: false, swatch: "m3", lines: [] })]);
  });

  it("continues a shared box whose sessions all run on as an empty shared box", () => {
    const props = weekProps(snapshot([{ ...MATHE, endMinute: 13 * 60 }, { ...MIKRO, endMinute: 13 * 60 }]), { date: "2026-11-16", minute: 9 * 60 }, colours);
    expect(props.days[3]?.blocks[2]).toEqual([expect.objectContaining({ shared: true, groups: [], lines: [], more: "" })]);
  });
});
