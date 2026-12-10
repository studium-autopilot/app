import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { BoxContent } from "../../ui/boxContent";
import { moreLine, PARALLEL_LINE, parallelFrame, parallelLayout } from "../../ui/parallelLines";
import { SHRINK, textWidth, type Face } from "../../ui/textWidth";
import { boxFrame, frameLines, frameText, gridBoxContent, parallelEntries, roomStyleFor, twinsOf } from "../../ui/weekBoxes";
import { drawnBox, hourAtSize, place } from "../../ui/weekPlacement";
import { DEVICES, gridOf, scaleOf, session, SHAPES } from "./testing/weekDevices";

/**
 * F2's fit sweep (`scripts/fit-baseline.json`, its `"#ios"` note): the week's boxes measured their lines at 12 pt whatever the text
 * size, while `Txt` draws them up to 1.6 times larger and iOS shrinks a line to 0.88 at most. From ×1.35 on names, rooms and
 * changes ran past their boxes on iOS too ("Raum 037" 1.44 times an iPhone's box, "Jahresab-" 1.82 times a narrow iPad window's).
 * Here every line a box says is measured at the size it is drawn, against its box as the app's one hour scale makes it.
 */

/**
 * The text sizes the boxes draw at: the default, the largest normal one, the accessibility sizes, where `small` and `label` stop
 * at 1.6 (`Text.tsx`'s `MAX_SCALE`, which this test can't import: it imports React Native).
 */
const SIZES = [1, 1.35, 1.6];
/** The devices, and a narrow iPad window (Slide Over, 320 pt), whose boxes carry names as an iPhone's. */
const WINDOWS = [...DEVICES, { name: "iPad window 320", width: 320, hour: 38 }, { name: "iPad window 507", width: 507, hour: 38 }] as const;
type Window = (typeof WINDOWS)[number];

/** The demo week's names, the longest of the short names among them. */
const NAMES = ["Jahresabschluss", "Mathe", "Mikro II", "Global Strategy", "Quant. Methoden", "Ringvorlesung Nachhaltigkeit", "Makro II"];
const ROOMS = ["Kupferbau, Hörsaal 25", "Brechtbau, Raum 037", "Seminarraum E 02 (Mohlstraße 36)", "Neue Aula, Hörsaal 9"];

/** A session in each state a box draws: as planned, cancelled, in another room, at another time, online. */
const STATES: ReadonlyArray<{ name: string; over: Partial<GridItem>; usual?: { room?: string; startMinute: number } }> = [
  { name: "planned", over: {} },
  { name: "cancelled", over: { cancelReason: "cancelled", exception: true, status: "cancelled" } as Partial<GridItem> },
  { name: "other room", over: { exception: true, status: "changed" } as Partial<GridItem>, usual: { room: "Neue Aula, Hörsaal 10", startMinute: 615 } },
  { name: "other time", over: { exception: true, status: "changed", startMinute: 960 } as Partial<GridItem>, usual: { room: "Kupferbau, Hörsaal 24", startMinute: 615 } },
  { name: "online", over: { online: true, room: undefined } },
  { name: "chat's room", over: { unofficial: { room: "Kupferbau, Hörsaal 21" } } as Partial<GridItem> },
];

interface Line {
  text: string;
  face: Face;
  /** The kind's pill on this line: beside the code, or on a line of its own. */
  pill?: string;
}

/** A line's width at `size` times 12 pt: the pill's word is 10 pt (`KindLabel`), its frame, padding and gap 12 pt that don't grow. */
const lineWidth = (line: Line, size: number) => (line.text ? textWidth(line.text, line.face) * size : 0) + (line.pill ? textWidth(line.pill, "regular", 10) * size + 12 : 0);

/**
 * A box's lines as `GridBox` draws them (`Lines`): the code's line (the pill beside it), the pill's own line, the name, the change
 * (bold; a later start regular, `noteFace`), the room.
 */
function lines(content: BoxContent, code: string | null, noteFace: Face = "bold"): Line[] {
  const beside = content.kind && !content.kind.ownLine ? content.kind.label : undefined;
  const head: Line[] = content.code ? [{ text: `${content.shortCode ?? code ?? ""}${content.head ? ` ${content.head}` : ""}${content.head && content.roomInline ? content.roomInline : ""}`, face: "semibold", pill: beside }] : [];
  const pill: Line[] = content.kind?.ownLine ? [{ text: "", face: "regular", pill: content.kind.label }] : [];
  const name: Line[] = content.name.map((text, i) => ({ text: `${text}${!content.head && i === content.name.length - 1 ? (content.roomInline ?? "") : ""}`, face: "semibold" }));
  const note: Line[] = (content.note ?? []).map((text) => ({ text, face: noteFace }));
  const room: Line[] = (content.room ?? []).map((text) => ({ text, face: "regular" }));
  return [...head, ...pill, ...name, ...note, ...room];
}

/** What fails in one drawn box at `scale`: a line wider than iOS can shrink it into, more lines than the box holds, no name. */
function boxFailures(item: GridItem, name: string, usual: (typeof STATES)[number]["usual"], width: number, height: number, named: boolean, column: number, twin: boolean, scale: number): string[] {
  const content = gridBoxContent(item, name, usual ?? null, width, height, named, roomStyleFor(column), twin, scale);
  const size = scale * (content.size ?? 1);
  const frame = boxFrame(item, width, named, height, size);
  const text = frameText(frame, width);
  const failures: string[] = [];
  for (const line of lines(content, item.moduleCode ?? null, item.placeholder ? "regular" : "bold")) {
    const drawn = lineWidth(line, size);
    if (drawn * SHRINK > text) failures.push(`"${line.text}" ${(drawn / text).toFixed(2)} of ${text.toFixed(1)} pt`);
  }
  const used = content.used;
  const tall = 2 * frame.padY + 2 * frame.edgeY + used * (frame.line * size + frame.gap) - frame.gap;
  if (used > 0 && tall > height + 0.5) failures.push(`${used} lines need ${tall.toFixed(1)} pt of ${height.toFixed(1)}`);
  if (!content.code && content.head === null && !content.name.length) failures.push("names nothing");
  if (content.size !== undefined && content.size * scale < 1 - 1e-9) failures.push(`set under the default size (${content.size * scale})`);
  return failures;
}

/** What fails in one shared box at `scale`: a line wider than its column, more lines than the box holds, nothing named. */
function sharedFailures(items: readonly GridItem[], nameOf: (item: GridItem) => string, width: number, height: number, named: boolean, column: number, scale: number): string[] {
  const entries = parallelEntries(items, nameOf, named, roomStyleFor(column));
  const { groups } = parallelLayout(entries, width, height, roomStyleFor(column), scale);
  const frame = parallelFrame(width);
  const text = width - frame.inset;
  const failures: string[] = [];
  let used = 0;
  for (const group of groups) {
    const first = entries[group.members[0] ?? 0];
    const all = [...lines(group.content, first?.code ?? null, first?.note?.face ?? "bold"), ...group.details.flat().map((line) => ({ text: line, face: "regular" as const }))];
    used += all.length;
    for (const line of all) if (lineWidth(line, scale) * SHRINK > text) failures.push(`"${line.text}" ${(lineWidth(line, scale) / text).toFixed(2)} of ${text.toFixed(1)} pt`);
  }
  const more = moreLine(groups, items.length, (width - 2 * frame.pad - 2) / scale);
  if (more) used += 1;
  if (more && textWidth(more.text, "semibold") * scale * SHRINK > width - 2 * frame.pad - 2) failures.push(`"${more.text}" too wide`);
  if (8 + used * PARALLEL_LINE * scale > height + 0.5) failures.push(`${used} lines need ${(8 + used * PARALLEL_LINE * scale).toFixed(1)} pt of ${height.toFixed(1)}`);
  if (!groups.length && !more) failures.push("names nothing");
  return failures;
}

/** Every box of every shape and state on `window` at `scale`, the hours as the app grows them at that size. */
function failuresOn(window: Window, scale: number): string[] {
  const { named, axis, column } = gridOf(window, scale);
  const failures: string[] = [];
  for (const shape of SHAPES) {
    for (const name of NAMES) {
      for (const state of STATES) {
        for (const room of ROOMS) {
          const items = shape.items("B180").map((item, i) => (i === 0 ? { ...item, ...state.over, room: "room" in state.over ? state.over.room : room } : item));
          const week = { startMinute: 480, endMinute: 1080, items } as unknown as WeekGrid;
          const nameOf = (item: GridItem) => (item.moduleCode === "B180" ? name : "Mathe");
          const twins = twinsOf(items);
          const hours = scaleOf(window, week, nameOf, twins, scale);
          for (const drawn of place(week, column, hours, axis, scale)) {
            const box = drawnBox(drawn);
            const found =
              drawn.kind === "one"
                ? boxFailures(drawn.box.item, nameOf(drawn.box.item), drawn.box.item === items[0] ? state.usual : undefined, box.width, box.height, named, column, twins.has(drawn.box.item), scale)
                : sharedFailures(box.items, nameOf, box.width, box.height, named, column, scale);
            for (const failure of found) failures.push(`${window.name} ×${scale} ${shape.name}, ${state.name}, ${name}, ${room}: ${failure}`);
          }
        }
      }
    }
  }
  return failures;
}

describe("week boxes at every text size (F2's ×1.35+ cuts)", () => {
  it("draws every line whole inside its box, at the size it is drawn, on every device and narrow iPad window", () => {
    const failures = WINDOWS.flatMap((window) => SIZES.flatMap((scale) => failuresOn(window, scale)));
    expect(failures.slice(0, 20), `${failures.length} failures`).toEqual([]);
  });

  it("grows the hours with the boxes' text, so an iPhone's hour holds two lines at every size", () => {
    for (const scale of SIZES) {
      const hour = hourAtSize(38, scale);
      const lecture = session({ blockStart: 480, blockEnd: 540 });
      const frame = boxFrame(lecture, 64, true, hour - 2, scale);
      expect(Math.floor((hour - 2 - 2 * frame.padY) / (frame.line * scale)), `×${scale}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("follows smaller text with smaller hours, every line whole and a 45-minute box holding its lines (×0.82, ×0.88)", () => {
    // The smallest Dynamic Type sizes: an iPhone's 38 pt hour is 32 and 34 pt there, as the text needs less room.
    expect(hourAtSize(38, 0.82)).toBe(32);
    expect(hourAtSize(38, 0.88)).toBe(34);
    const failures = WINDOWS.flatMap((window) => [0.82, 0.88].flatMap((scale) => failuresOn(window, scale)));
    expect(failures.slice(0, 20), `${failures.length} failures`).toEqual([]);
    const tutorial = session({ kind: "tutorial", blockStart: 735, blockEnd: 780 });
    for (const window of WINDOWS) {
      const { named, column } = gridOf(window, 1);
      const holds = (scale: number) => {
        const height = (hourAtSize(window.hour, scale) * 45) / 60;
        return frameLines(boxFrame(tutorial, column, named, height, scale), height, scale);
      };
      expect(holds(0.82), window.name).toBeGreaterThanOrEqual(holds(1));
    }
  });

  /**
   * Where not even the module's code fits a line at the drawn size, the box sets its text at the largest size that names its module,
   * never under the default. These are examples, not the rule's reach: a five-letter code ("B340A") on an iPhone SE at the
   * accessibility sizes, a narrow iPad window from the larger normal sizes on.
   */
  const WHERE_CODE_ALONE_SHRINKS = [
    { name: "320 pt iPad window, lecture, B180", window: { width: 320, hour: 38 }, scale: 1.6, code: "B180", item: { blockStart: 600, blockEnd: 720 }, fits: 1.35 },
    { name: "320 pt iPad window, lecture, B340A", window: { width: 320, hour: 38 }, scale: 1.35, code: "B340A", item: { blockStart: 600, blockEnd: 720 }, fits: 1.24 },
    { name: "iPhone SE, 90 min exercise, B340A", window: DEVICES[1], scale: 1.6, code: "B340A", item: { kind: "exercise", blockStart: 855, blockEnd: 945 }, fits: 1.35 },
  ] as const;

  it.each(WHERE_CODE_ALONE_SHRINKS)("sets a box's text smaller than drawn only where not even the code fits, never under the default size: $name", ({ window, scale, code, item, fits }) => {
    const { named, column, axis } = gridOf(window, scale);
    const box = session({ ...item, moduleCode: code } as Partial<GridItem>);
    const week = { startMinute: 480, endMinute: 1080, items: [box] } as unknown as WeekGrid;
    const drawn = place(week, column, scaleOf(window, week, () => "Jahresabschluss", new Set(), scale), axis, scale)[0]!;
    const { width, height } = drawnBox(drawn);
    const content = gridBoxContent(box, "Jahresabschluss", null, width, height, named, roomStyleFor(column), false, scale);
    expect(content.code).toBe(true);
    expect(content.size).toBeLessThan(1);
    expect(scale * (content.size ?? 1)).toBeGreaterThanOrEqual(1);
    // At a size where something of the module fits at the drawn size: no size of its own.
    expect(gridBoxContent(box, "Jahresabschluss", null, width, height, named, roomStyleFor(column), false, fits).size).toBeUndefined();
  });
});
