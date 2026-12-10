import { berlinToUtc, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import central from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json";
import { describe, expect, it } from "vitest";
import shortNames from "../../../packages/core/data/short-names.json";
import { roomForms } from "../src/ui/boxLines";
import { SHRINK, textWidth } from "../src/ui/textWidth";
import { widgetColours } from "./colours";
import { FIT_LAYOUT, rowWidth, timeWidth } from "./fit";
import { widgetSizes } from "./size";
import { todayProps } from "./today";

const MONDAY = { date: "2026-11-23", minute: 8 * 60 };
const SE = widgetSizes({ width: 375, height: 667 });
const IPAD_MINI = widgetSizes({ width: 744, height: 1133 });
/** Phones from 320 pt to the largest, Display Zoom, and every iPad's portrait screen. */
const SCREENS = [
  [320, 568], [375, 667], [360, 780], [375, 812], [390, 844], [402, 874], [414, 736], [414, 896], [428, 926], [430, 932], [440, 956],
  [744, 1133], [768, 1024], [810, 1080], [834, 1112], [820, 1180], [834, 1194], [954, 1373], [970, 1389], [1024, 1366], [1192, 1590],
].map(([width, height]) => ({ width: width!, height: height! }));
/** Every room of the central data's courses: "Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume", "online per Zoom". */
const ROOMS = [...new Set(central.veranstaltungen.map((course) => course.raum).filter((room): room is string => Boolean(room)))];

const row = (extra: Partial<WidgetSession>, sizes = SE) => {
  const session: WidgetSession = {
    date: MONDAY.date,
    startMinute: 540,
    endMinute: 1080,
    kind: "seminar",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
    ...extra,
  };
  const snapshot: WidgetSnapshot = { generatedAt: berlinToUtc(MONDAY.date, MONDAY.minute), today: MONDAY.date, weeks: [{ monday: MONDAY.date, isoWeek: 48, empty: null, sessions: [session] }], due: [] };
  return todayProps(snapshot, MONDAY, widgetColours(), sizes).sessions[0]!;
};
const width = (text: string) => textWidth(text, "regular", 12) * SHRINK;

describe("a Heute row with a room too long to lead the name's line", () => {
  const planspiel = { moduleCode: "B260", moduleName: "Planspiel GM", room: "Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume" };
  const mineralogie = { moduleCode: "E361", moduleName: "Wirtsch.-Gesch.", kind: "lecture", room: "Hörsaal Mineralogie/LMB H102 (Lothar-Meyer-Bau)" } as const;

  it("keeps the module's name and kind and sets the room beside the time (it stood alone, the module gone: review 23.11.)", () => {
    for (const sizes of [SE, IPAD_MINI]) {
      expect(row(planspiel, sizes)).toMatchObject({ title: "Planspiel GM · Seminar", detail: "Fakultätssitzungsraum und 6 weitere Räume" });
      // "Wirtsch.-Gesch. · Vorlesung" is wider than the row: the code, as for any name that doesn't fit.
      expect(row(mineralogie, sizes)).toMatchObject({ title: "E361 · Vorlesung", detail: "HS Mineralogie/LMB H102" });
    }
    // Where the name or its code still follows it, the room leads as before.
    expect(row({ ...planspiel, room: "Hörsaal Keplerstr. 001 (OSA-Keplerstr.)" }, widgetSizes({ width: 390, height: 844 }))).toMatchObject({ detail: "", title: "HS Keplerstr. 001 · B260" });
  });

  it("never loses the module, nor cuts a room where a shorter form of it exists: every central room on every screen", () => {
    const names = [...new Set(Object.values(shortNames as Record<string, string>))].sort((a, b) => width(a) - width(b));
    const modules = [...names.slice(0, 4), ...names.slice(-4), "Managerial Accounting: Control Systems and Incentives"];
    for (const screen of SCREENS) {
      const sizes = widgetSizes(screen);
      const line = rowWidth(sizes.medium);
      const space = line - timeWidth("09:00–18:00") - FIT_LAYOUT.row.detailGap;
      for (const room of ROOMS) {
        const forms = roomForms(room, "short");
        for (const moduleName of [...modules, undefined]) {
          const shown = row({ room, moduleName, moduleCode: moduleName ? "B999" : undefined }, sizes);
          const label = `${screen.width}×${screen.height} ${room} ${moduleName ?? "-"}: ${shown.detail} | ${shown.title}`;
          if (moduleName) expect(shown.title.includes(moduleName.split(" ")[0]!) || shown.title.includes("B999"), label).toBe(true);
          if (moduleName) expect(forms, label).not.toContain(shown.title);
          expect(width(shown.title), label).toBeLessThanOrEqual(line + 0.01);
          if (shown.detail) {
            expect(forms, label).toContain(shown.detail);
            if (width(shown.detail) > space) expect(forms.filter((form) => width(form) < width(shown.detail)), label).toEqual([]);
          } else {
            expect(forms.some((form) => shown.title === form || shown.title.startsWith(`${form} · `)), label).toBe(true);
          }
        }
      }
    }
  });
});
