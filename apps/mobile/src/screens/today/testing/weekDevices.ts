/**
 * Heute's week grid on the devices it is judged on, for the tests of what its boxes say (`weekNames`, `weekHours`,
 * `weekBoxDetails`, and `shortNames`, which fits its names to them): the devices, a session to place, the shapes a session
 * takes, and each device's grid and scale.
 */
import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { nameForms } from "../../../ui/boxLines";
import { layoutFor } from "../../../ui/layout";
import { SPACE } from "../../../ui/theme";
import { boxNeed, gridBoxContent, roomStyleFor } from "../../../ui/weekBoxes";
import { crowdedScale, drawnBox, filledScale, hourAtSize, hourAxis, place, ROOM_GROWTH, type HourScale } from "../../../ui/weekPlacement";
import { sideBySide, weekGridWidth } from "../todayLayout";

/**
 * Philip, 16.11.: "I dont like the legend. There is enough space even on iPhone you just have to use the space well." The week
 * has no legend of its modules, so every box must name its module: at every width Heute's grid gives a box on the devices it
 * is judged on, for every module of every programme, the box as tall as the app's one scale makes it (`crowdedScale`; in
 * landscape the share of the card each hour gets, `filledScale`: the card down to the bottom margin, 58 pt an hour on the web's
 * 1376×1032 and 56 on its 1366×1024 on 17.11., less a 13" iPad's status bar and home indicator: 53 and 52). An iPad Air's
 * 820 pt card is too short to fill (`WeekCard`): its week takes its own scale and the page scrolls.
 */
export const DEVICES = [
  { name: "iPhone 18 Pro", width: 402, hour: 38 },
  { name: "iPhone SE", width: 375, hour: 38 },
  { name: "iPhone 16", width: 393, hour: 38 },
  { name: "iPad Air 11\" portrait", width: 820, hour: 44 },
  { name: "iPad Pro 13\" portrait", width: 1032, hour: 44 },
  { name: "iPad Air 11\" landscape", width: 1180, hour: 44 },
  { name: "iPad Pro 13\" landscape", width: 1376, hour: 44, fill: 53 },
  { name: "iPad Pro 12.9\" landscape", width: 1366, hour: 44, fill: 52 },
] as const;
export type Device = (typeof DEVICES)[number];
/** The iPhones and the iPads of the table. */
export const PHONES = DEVICES.filter((device) => device.width < 700);
export const IPADS = DEVICES.filter((device) => device.width >= 700);

export const session = (over: Partial<GridItem>): GridItem =>
  ({
    seriesId: "s",
    moduleCode: "B180",
    kind: "lecture",
    title: "x",
    date: "2026-11-16",
    column: 0,
    lane: 0,
    lanes: 1,
    aside: false,
    leaveRoom: false,
    startMinute: 615,
    endMinute: 705,
    blockStart: 600,
    blockEnd: 720,
    room: "Kupferbau, Hörsaal 25",
    online: false,
    status: "scheduled",
    cancelReason: null,
    exception: false,
    colour: 1,
    placeholder: false,
    today: false,
    now: false,
    ...over,
  }) as GridItem;

/** The shapes a session takes in the grid: alone (2 h, 90 min, 45 min), two side by side, three at once, a later course beside an Übung. */
export const SHAPES: ReadonlyArray<{ name: string; items: (code: string) => GridItem[] }> = [
  { name: "lecture", items: (code) => [session({ moduleCode: code })] },
  { name: "exercise 90 min", items: (code) => [session({ moduleCode: code, kind: "exercise", blockStart: 855, blockEnd: 945 })] },
  { name: "tutorial 45 min", items: (code) => [session({ moduleCode: code, kind: "tutorial", blockStart: 735, blockEnd: 780 })] },
  { name: "two side by side", items: (code) => [0, 1].map((lane) => session({ moduleCode: lane ? "S100" : code, seriesId: `s${lane}`, lane, lanes: 2 })) },
  { name: "three at once", items: (code) => [0, 1, 2].map((lane) => session({ moduleCode: lane ? `S10${lane}` : code, seriesId: `s${lane}`, lane, lanes: 3 })) },
  {
    name: "later course beside an Übung",
    items: (code) => [
      session({ moduleCode: "S100", kind: "exercise", blockStart: 855, blockEnd: 945, leaveRoom: true }),
      session({ moduleCode: code, kind: "tutorial", seriesId: "later", blockStart: 855, blockEnd: 945, placeholder: true, aside: true, startsOn: "2027-01-13", room: undefined }),
    ],
  },
];

/**
 * The scale Heute's grid takes on `device` for `week` (`WeekGridView`): grown as the boxes need, or the card's share where each
 * hour keeps its height at the text size (`weekFill`); the boxes' text `textScale` times 12 pt, the hours grown with it
 * (`hourAtSize`).
 */
export function scaleOf(device: { width: number; hour: number; fill?: number }, week: WeekGrid, nameOf: (item: GridItem) => string, twins: ReadonlySet<GridItem> = new Set(), textScale = 1): HourScale {
  const { named, axis, column } = gridOf(device, textScale);
  const hour = hourAtSize(device.hour, textScale);
  if (device.fill !== undefined && device.fill >= hour) return filledScale(week, device.fill * Math.ceil((week.endMinute - week.startMinute) / 60), hour);
  const needed = (items: readonly GridItem[], width: number) => boxNeed(items, width, nameOf, named, twins, roomStyleFor(column), textScale);
  return crowdedScale(week, column, hour, axis, needed, named ? 1 : ROOM_GROWTH, textScale);
}

/**
 * What a box shows of `name` reads as one of its forms: its letters in order, whatever the line breaks and syllable hyphens
 * ("Informations- und" has a hyphen of its own).
 */
export function whole(lines: readonly string[], name: string): boolean {
  return shownForm(lines, name) !== undefined;
}

/** The form of `name` a box's `lines` show ("Organisation" for B340A's title cut at its dash); `undefined` where none is whole. */
export function shownForm(lines: readonly string[], name: string): string | undefined {
  const letters = (text: string) => text.replace(/[-\s]/g, "");
  return nameForms(name).find((form) => letters(form) === letters(lines.join("")));
}

/**
 * The hour the short names are made for: the demo's week (45 pt, for Thursday's three names), whose 45-minute box holds two
 * lines of 14 pt. At the iPhone's own 38 pt it holds one, which names a module whole only in a word ("Mathe", "Mikro II").
 */
export const SHORT_NAME_HOUR = 45;

/** What a 45-minute tutorial box of `SHORT_NAME_HOUR` on `device` shows of `name`, its lines. */
export function tutorialLines(device: Device, name: string): string[] {
  const { named, axis, column } = gridOf(device);
  const tutorial = SHAPES.find((shape) => shape.name === "tutorial 45 min")?.items("X1") ?? [];
  const drawn = place({ startMinute: 480, endMinute: 1080, items: tutorial } as unknown as WeekGrid, column, SHORT_NAME_HOUR, axis)[0];
  if (drawn?.kind !== "one") return [];
  const { width, height } = drawnBox(drawn);
  const content = gridBoxContent(drawn.box.item, name, null, width, height, named, roomStyleFor(column));
  return [...(content.head ? [content.head] : []), ...content.name];
}

/**
 * Every break at a syllable leaves four letters at least on both sides ("Jahres- / abschluss"). Beside a hyphen of the name's
 * own the line breaker counts the whole as one piece and left two letters: "Wirt.-Ge- / schichte", "DS-Pro- / jekt".
 */
export function cleanBreaks(lines: readonly string[], name: string): boolean {
  const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "").length;
  return lines.every((line, i) => {
    const next = lines[i + 1];
    if (!line.endsWith("-") || next === undefined) return true;
    const before = line.slice(0, -1).split(/[\s-]/).at(-1) ?? "";
    const after = next.split(/[\s-]/)[0] ?? "";
    return name.includes(`${before}-${after}`) || (letters(before) >= 4 && letters(after) >= 4);
  });
}

/**
 * `name` stands whole in that box on every iPhone, broken only into pieces of four letters: what the short names are measured
 * against (`shortNames`).
 */
export const fitsEveryPhone = (name: string): boolean =>
  PHONES.every((device) => {
    const lines = tutorialLines(device, name);
    return whole(lines, name) && cleanBreaks(lines, name);
  });

/** Heute's grid on `device`: its axis (wider for larger hour numbers, `textScale`), column width and whether boxes carry names. */
export function gridOf(device: { width: number }, textScale = 1) {
  const layout = layoutFor(device.width, 1);
  const named = !layout.regular;
  const grid = weekGridWidth({ width: device.width, margin: layout.margin, pad: layout.pad, gap: SPACE.m, landscape: sideBySide(device.width) });
  const axis = hourAxis(17, named, textScale).width;
  return { named, axis, column: (grid - axis) / 5 };
}
