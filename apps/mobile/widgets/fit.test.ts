import { berlinToUtc, type WidgetDue, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { textWidth } from "../src/ui/textWidth";
import { widgetColours } from "./colours";
import { roomForms } from "../src/ui/boxLines";
import { SHRINK } from "../src/ui/textWidth";
import { cutLine, FIT_LAYOUT, lockHeadRoom, rowWidth, setText, smallTitleRoom, tileTitleRoom, timeWidth, todayRows } from "./fit";
import { widgetSizes } from "./size";
import { nextProps, todayProps } from "./today";

const colours = widgetColours();
const IPHONE_18_PRO = widgetSizes({ width: 402, height: 874 });
const PRO_MAX = widgetSizes({ width: 430, height: 932 });
const SE = widgetSizes({ width: 375, height: 667 });
const MONDAY = { date: "2026-11-23", minute: 8 * 60 };

/** The demo's central deadline that the simulator showed cut on 23.11. */
const CENTRAL = "Anmeldefrist Steuern verstehen (RWT)";

const due = (extra: Partial<WidgetDue> = {}): WidgetDue => ({ kind: "deadline", start: "2026-11-23", end: "2026-11-23", estimated: false, resit: false, ...extra });

function session(start: number, extra: Partial<WidgetSession>): WidgetSession {
  return {
    date: "2026-11-23",
    startMinute: start,
    endMinute: start + 120,
    moduleCode: "S100",
    moduleName: "Mathe",
    kind: "lecture",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
    ...extra,
  };
}

const snapshot = (dues: WidgetDue[], sessions: WidgetSession[] = []): WidgetSnapshot => ({
  generatedAt: berlinToUtc(MONDAY.date, MONDAY.minute),
  today: MONDAY.date,
  weeks: [{ monday: MONDAY.date, isoWeek: 48, empty: null, sessions }],
  due: dues,
});

/** Every line of a set text within `width` points at its size: nothing for the extension to cut. */
const fits = (set: { text: string; size: number }, width: number) => set.text.split("\n").every((line) => textWidth(line, "semibold", set.size) <= width);

describe("widget sizes", () => {
  it("gives the small and medium widgets their sizes from Apple's table, an unknown screen the largest it holds", () => {
    expect(IPHONE_18_PRO).toMatchObject({ small: { width: 158, height: 158 }, medium: { width: 338, height: 158 } });
    expect(PRO_MAX).toMatchObject({ small: { width: 170, height: 170 }, medium: { width: 364, height: 170 } });
    expect(SE).toMatchObject({ small: { width: 148, height: 148 }, medium: { width: 321, height: 148 } });
    expect(widgetSizes({ width: 1366, height: 1024 }).small).toEqual({ width: 170, height: 170 });
  });
});

describe("a deadline's title", () => {
  it("takes a second and third line where the small widget has room, a smaller size where it needs one, never a cut", () => {
    for (const sizes of [SE, IPHONE_18_PRO, PRO_MAX]) {
      const item = nextProps(snapshot([due({ title: CENTRAL })]), MONDAY, colours, sizes).items[0];
      const room = smallTitleRoom(sizes.small, false);
      expect(item?.titleLines).toBe(3);
      expect(item?.title.split("\n").join(" ")).toBe(CENTRAL);
      expect(fits({ text: item?.title ?? "", size: item?.titleSize ?? 0 }, room.width)).toBe(true);
      expect(item?.titleSize).toBeGreaterThanOrEqual(13);
    }
    // The larger the widget, the larger the title.
    expect(nextProps(snapshot([due({ title: CENTRAL })]), MONDAY, colours, PRO_MAX).items[0]).toMatchObject({ title: "Anmeldefrist\nSteuern\nverstehen (RWT)", titleSize: 17 });
  });

  it("keeps a short title on one line at the full size", () => {
    expect(nextProps(snapshot([due({ moduleCode: "B110", moduleName: "BWL" })]), MONDAY, colours, IPHONE_18_PRO).items[0]).toMatchObject({ title: "BWL", titleSize: 20, titleLines: 1 });
  });

  it("fits the medium widget's tile in three lines down to 12 pt", () => {
    const item = todayProps(snapshot([due({ title: CENTRAL })]), MONDAY, colours, IPHONE_18_PRO).deadline[0];
    expect(item).toMatchObject({ title: "Anmeldefrist\nSteuern verstehen\n(RWT)", titleSize: 12, titleLines: 3 });
    expect(fits({ text: item?.title ?? "", size: 12 }, tileTitleRoom(IPHONE_18_PRO.medium, false).width)).toBe(true);
  });

  it("gives way to a shorter form the app has, the module's name, before the extension cuts", () => {
    const long = "Klausur Grundlagen der Volkswirtschaftslehre (Wiederholungstermin für das Sommersemester)";
    const item = todayProps(snapshot([due({ title: long, moduleCode: "B100", moduleName: "VWL" })]), MONDAY, colours, IPHONE_18_PRO).deadline[0];
    expect(item).toMatchObject({ title: "VWL", titleSize: 15 });
  });

  it("ends in its first lines and '…' only where no form fits at the smallest size, at a whole word", () => {
    const room = { width: 60, height: 30 };
    expect(setText(["Anmeldefrist Steuern verstehen"], room, [12], "semibold")).toEqual({ text: "Anmelde-\nfrist…", size: 12, lines: 2 });
    expect(cutLine("Athene Mentoring: Anmeldung", textWidth("Athene Mentoring: An", "semibold"), "semibold", 12)).toBe("Athene Mentoring…");
  });
});

/** Central titles without a module from the public `ecoba-daten/v1/termine.json` (23.11.), which became "Frist" (review 23.11.). */
const CODELESS = [
  "Prüfungsanmeldung Haupttermin WS 2026/27",
  "Prüfungsanmeldung Nachholtermin SS 2027",
  "Anmeldung Intensivsprachkurse Fremdsprachenzentrum",
  "Bewerbungsschluss Female Mentoring mit Lenovo",
  "Athene Mentoring: Anmeldung für Studentinnen (freiwillig)",
  "Belegung freier Plätze in TCP-Kursen per Mail: überfachliche Kurse für Schlüsselqualifikationen (freiwillig)",
];
const SCREENS = [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 375, height: 812 }, { width: 402, height: 874 }, { width: 414, height: 896 }, { width: 430, height: 932 }, { width: 744, height: 1133 }, { width: 1024, height: 1366 }];

describe("a title without a module that doesn't fit", () => {
  it("is never replaced by the bare kind: its first lines end in '…', within the room, on every widget and screen", () => {
    // The lines as one text: a word broken at its syllables joined again, the no-break space in "WS 2026/27" a space.
    const flat = (text: string) => text.replace(/-\n/g, "").replace(/\n/g, " ").replaceAll(String.fromCharCode(0xa0), " ").replace(/…$/, "");
    for (const screen of SCREENS) {
      const sizes = widgetSizes(screen);
      for (const title of CODELESS) {
        for (const kind of ["deadline", "exam"] as const) {
          const item = nextProps(snapshot([due({ title, kind })]), MONDAY, colours, sizes).items[0];
          const tile = todayProps(snapshot([due({ title })]), MONDAY, colours, sizes).deadline[0];
          for (const text of [item?.title, item?.head, tile?.title]) {
            expect(text).not.toMatch(/^(Frist|Prüfung)$/);
            // The title's own beginning, whole or cut.
            expect(title.startsWith(flat(text ?? "").replace(/:$/, ""))).toBe(true);
          }
          expect(item?.inline).not.toMatch(/^(Frist|Prüfung) /);
          const small = smallTitleRoom(sizes.small, false);
          expect(fits({ text: item?.title ?? "", size: item?.titleSize ?? 0 }, small.width)).toBe(true);
          expect((item?.titleLines ?? 9) * (item?.titleSize ?? 0) * 1.19).toBeLessThanOrEqual(small.height);
          expect(fits({ text: item?.head ?? "", size: item?.headSize ?? 0 }, lockHeadRoom(sizes.lock).width)).toBe(true);
          expect(textWidth(item?.inline ?? "", "regular", 17)).toBeLessThanOrEqual(sizes.inline);
        }
      }
    }
    const item = nextProps(snapshot([due({ title: CODELESS[0] })]), MONDAY, colours, IPHONE_18_PRO).items[0];
    expect(item).toMatchObject({ title: "Prüfungs-\nanmeldung\nHaupttermin…", titleSize: 13, titleLines: 3, head: "Prüfungsanmeldung\nHaupttermin…", inline: "Prüfungsanmeldung… heute" });
  });

  it("keeps the kind where there was never a title", () => {
    expect(nextProps(snapshot([due()]), MONDAY, colours, SE).items[0]).toMatchObject({ title: "Frist", head: "Frist", inline: "Frist heute" });
  });
});

describe("the lock screen", () => {
  it("sets a central title in two lines of the rectangular widget, narrower than it, and the date beside the countdown below", () => {
    const item = nextProps(snapshot([due({ title: CENTRAL })]), MONDAY, colours, IPHONE_18_PRO).items[0];
    // Three lines, as the widget's neighbours have: four reached its rounded corners (simulator, 23.11.).
    expect(item).toMatchObject({ head: "Anmeldefrist Steuern\nverstehen (RWT)", headSize: 14, headLines: 2, countdown: "heute · Mo 23.11.", stamp: "" });
    expect(fits({ text: item?.head ?? "", size: 14 }, lockHeadRoom(IPHONE_18_PRO.lock).width)).toBe(true);
    // A head on one line keeps the date on a line of its own.
    expect(nextProps(snapshot([due({ title: "Belegung" })]), MONDAY, colours, IPHONE_18_PRO).items[0]).toMatchObject({ headLines: 1, countdown: "heute", stamp: "Mo 23.11." });
  });

  it("keeps the marks under a two-line head where the date doesn't fit beside the countdown", () => {
    const item = nextProps(snapshot([due({ title: CENTRAL, start: "2026-11-30", end: "2026-11-30", startMinute: 720, estimated: true })]), MONDAY, colours, IPHONE_18_PRO).items[0];
    expect(item).toMatchObject({ countdown: "in 7 Tagen · geschätzt", stamp: "" });
  });

  it("takes its sizes from Apple's table: the rectangular widget and the inline line per screen", () => {
    expect(widgetSizes({ width: 414, height: 896 })).toMatchObject({ small: { width: 169 }, lock: { width: 160, height: 72 }, inline: 248 });
    expect(widgetSizes({ width: 414, height: 736 })).toMatchObject({ lock: { width: 170, height: 76 }, inline: 248 });
    expect(SE).toMatchObject({ lock: { width: 153, height: 68 }, inline: 225 });
    expect(IPHONE_18_PRO).toMatchObject({ lock: { width: 160, height: 72 }, inline: 234 });
    expect(PRO_MAX).toMatchObject({ lock: { width: 172, height: 76 }, inline: 257 });
    // On a 414 × 896 phone the head is set for 150 pt, not the 161 of a widget as wide as the small one and 2 more.
    expect(lockHeadRoom(widgetSizes({ width: 414, height: 896 }).lock).width).toBe(150);
    const head = nextProps(snapshot([due({ title: "Anmeldefrist Steuern verstehen (RWT) für Erstsemester" })]), MONDAY, colours, widgetSizes({ width: 414, height: 896 })).items[0];
    expect(fits({ text: head?.head ?? "", size: head?.headSize ?? 0 }, 150)).toBe(true);
  });

  it("guesses no more room than a 320 pt phone or an iPad can have, by the ratios of Apple's phone rows", () => {
    // Apple's rows: the inline line is 0.60 of the screen's width, the rectangular widget at most the SE's share of it.
    const zoomed = widgetSizes({ width: 320, height: 568 });
    expect(zoomed.inline).toBeLessThanOrEqual(0.6 * 320);
    expect(zoomed.lock.width).toBeLessThanOrEqual((320 * 153) / 375);
    expect(zoomed.lock.height).toBeLessThanOrEqual((320 * 68) / 375);
    // An iPad's rectangular widget no wider or higher beside its small widget than on any phone in Apple's table.
    const phones = ([[375, 667], [360, 780], [390, 844], [414, 736], [414, 896], [428, 926]] as const).map(([width, height]) => widgetSizes({ width, height }));
    const share = (key: "width" | "height") => Math.min(...phones.map((p) => p.lock[key] / p.small.width));
    for (const [width, height] of [[744, 1133], [768, 1024], [810, 1080], [834, 1112], [820, 1180], [1024, 1366]] as const) {
      const pad = widgetSizes({ width, height });
      expect(pad.lock.width).toBeLessThanOrEqual(pad.small.width * share("width"));
      expect(pad.lock.height).toBeLessThanOrEqual(pad.small.width * share("height"));
      expect(pad.inline).toBe(225);
    }
  });

  it("cuts a central title above the clock to the device's line, never its countdown and never to the bare kind", () => {
    // 228 pt at 17 pt: whole on a 234 pt line, over a 225 pt one (iPhone SE, mini, X).
    const bachelor = due({ title: "Abgabe Bachelorarbeit" });
    expect(nextProps(snapshot([bachelor]), MONDAY, colours, IPHONE_18_PRO).items[0]?.inline).toBe("Abgabe Bachelorarbeit heute");
    expect(nextProps(snapshot([bachelor]), MONDAY, colours, SE).items[0]?.inline).toBe("Abgabe Bachelorarb… heute");
    expect(nextProps(snapshot([due({ title: CENTRAL })]), MONDAY, colours, IPHONE_18_PRO).items[0]?.inline).toBe("Anmeldefrist Steuern… heute");
    // The next word's first letters where four or more fit.
    expect(nextProps(snapshot([due({ title: CODELESS[2] })]), MONDAY, colours, SE).items[0]?.inline).toBe("Anmeldung Intensivs… heute");
    expect(nextProps(snapshot([due({ title: "Belegung" })]), MONDAY, colours, IPHONE_18_PRO).items[0]?.inline).toBe("Belegung heute");
  });
});

describe("the Heute widget's rows", () => {
  const rows = (sessions: WidgetSession[], sizes = IPHONE_18_PRO) => todayProps(snapshot([], sessions), MONDAY, colours, sizes).sessions;

  it("put the room beside the time in the longest form that fits, the module's name and kind on their own line", () => {
    const list = [session(600, { room: "Kupferbau, Hörsaal 21" }), session(840, { moduleCode: "B290", moduleName: "Global Strategy", kind: "seminar", room: "Brechtbau, Raum 037" })];
    expect(rows(list).map((row) => [row.time, row.detail, row.title])).toEqual([
      ["10:00–12:00", "HS 21", "Mathe · Vorlesung"],
      ["14:00–16:00", "Raum 037", "Global Strategy · Seminar"],
    ]);
    // A wider widget keeps the building.
    expect(rows(list, PRO_MAX)[1]?.detail).toBe("Brechtbau 037");
    expect(rows(list, widgetSizes({ width: 1024, height: 1366 }))[0]?.detail).toBe("Kupferbau, HS 21");
  });

  it("measure the time as drawn, with monospaced digits: 85.5 pt of the line on the iPhone SE and iPad mini simulators", () => {
    expect(timeWidth("14:00–16:00")).toBeGreaterThanOrEqual(85.5);
    expect(timeWidth("14:00–16:00")).toBeLessThan(87);
  });

  it("keep every room whole on every widget: beside the time where a form fits, else leading the name's line", () => {
    const ROOMS = ["Kupferbau, Hörsaal 21", "Brechtbau, Raum 037", "Neue Aula, Audimax", "Alte Physik, Raum 0.012", "Hörsaalzentrum Morgenstelle, N03"];
    const MODULES: Array<Partial<WidgetSession>> = [
      { moduleCode: "B290", moduleName: "Global Strategy", kind: "seminar" },
      { moduleCode: "B240", moduleName: "Managerial Accounting: Control Systems and Incentives" },
      { moduleCode: undefined, moduleName: undefined, kind: "tutorial" },
    ];
    for (const screen of [...SCREENS, { width: 360, height: 780 }, { width: 810, height: 1080 }, { width: 834, height: 1112 }]) {
      const medium = widgetSizes(screen).medium;
      const width = rowWidth(medium);
      // What the simulator leaves beside the time: the time as drawn and the gap (91.5 pt on the iPhone SE and iPad mini).
      const space = width - 85.5 - FIT_LAYOUT.row.detailGap;
      for (const room of ROOMS) {
        for (const module of MODULES) {
          const [row] = rows([session(840, { room, ...module })], widgetSizes(screen));
          const label = `${screen.width}×${screen.height} ${room} ${module.moduleCode ?? "-"}`;
          if (row?.detail) {
            expect(roomForms(room, "short"), label).toContain(row.detail);
            expect(textWidth(row.detail, "regular", 12) * SHRINK, label).toBeLessThanOrEqual(space);
          } else {
            expect(roomForms(room, "short").some((form) => row?.title === form || row?.title.startsWith(`${form} · `)), `${label}: ${row?.title}`).toBe(true);
            expect(textWidth(row?.title ?? "", "regular", 12) * SHRINK, label).toBeLessThanOrEqual(width);
          }
        }
      }
    }
    // iPhone SE: "Raum 0.012" doesn't fit beside the time; iPad mini: "Audimax"; a 320 pt phone: even "HS 21".
    const strategy = { moduleCode: "B290", moduleName: "Global Strategy", kind: "seminar" } as const;
    expect(rows([session(840, { room: "Alte Physik, Raum 0.012", ...strategy })], SE)[0]).toMatchObject({ detail: "", title: "Alte Physik 0.012 · Global" });
    expect(rows([session(840, { room: "Neue Aula, Audimax", ...strategy })], widgetSizes({ width: 744, height: 1133 }))[0]).toMatchObject({ detail: "", title: "Audimax · Global" });
    expect(rows([session(840, { room: "Kupferbau, Hörsaal 21", ...strategy })], widgetSizes({ width: 320, height: 568 }))[0]).toMatchObject({ detail: "", title: "HS 21 · Global" });
    // The demo's Monday on an iPhone SE: cut to "Raum 0…" beside the time (simulator, 23.11.), whole on the name's line.
    expect(rows([session(840, { room: "Brechtbau, Raum 037", ...strategy })], SE)[0]).toMatchObject({ detail: "", title: "Brechtbau 037 · Global" });
    expect(rows([session(840, { room: "Brechtbau, Raum 037", ...strategy })], widgetSizes({ width: 375, height: 812 }))[0]).toMatchObject({ detail: "Raum 037" });
  });

  it("name a module whose whole name doesn't fit by a shorter form, then by its first whole words, as the week does", () => {
    const bracketed = session(600, { moduleCode: "B100", moduleName: "Makro (für Lehramtsstudierende im Nebenfach)" });
    expect(rows([bracketed], SE)[0]?.title).toBe("Makro · Vorlesung");
    const long = session(600, { moduleCode: "B240", moduleName: "Managerial Accounting: Control Systems and Incentives" });
    expect(rows([long], SE)[0]?.title).toBe("Managerial · Vorlesung");
    expect(rows([long], PRO_MAX)[0]?.title).toBe("Managerial Accounting · Vorlesung");
  });

  it("are as many as the widget's height holds under the heading, closer where that keeps a third, the rest in '+ n weitere'", () => {
    const R = FIT_LAYOUT.row;
    // Heights from Apple's table: iPad mini 141, iPhone SE 148, iPhone mini / X 155, iPhone 18 Pro 158.
    const expected: Record<number, { rows: number; gap: number }> = { 141: { rows: 2, gap: 6 }, 148: { rows: 3, gap: 3 }, 155: { rows: 3, gap: 5 }, 158: { rows: 3, gap: 6 } };
    for (const [height, set] of Object.entries(expected)) {
      const medium = { width: 321, height: Number(height) };
      expect(todayRows(medium)).toEqual(set);
      // Heading and rows within the content, which is the widget less its margins.
      expect(R.heading + set.rows * (R.height + set.gap)).toBeLessThanOrEqual(medium.height - 2 * FIT_LAYOUT.margin);
    }
    const four = [480, 600, 720, 840].map((start) => session(start, { room: "Kupferbau, Hörsaal 21" }));
    expect(todayProps(snapshot([], four), MONDAY, colours, SE)).toMatchObject({ rowGap: 3, more: "+ 1 weitere" });
    expect(todayProps(snapshot([], four), MONDAY, colours, SE).sessions).toHaveLength(3);
    const mini = todayProps(snapshot([], four), MONDAY, colours, widgetSizes({ width: 744, height: 1133 }));
    expect(mini).toMatchObject({ rowGap: 6, more: "+ 2 weitere" });
    expect(mini.sessions).toHaveLength(2);
  });

  it("say a cancellation and the cohort's word in the room's place", () => {
    expect(rows([session(600, { room: "Kupferbau, Hörsaal 21", cancelReason: "cancelled", exception: true })])[0]).toMatchObject({ detail: "Fällt aus", struck: true });
    expect(rows([session(600, { room: "Kupferbau, Hörsaal 21", unofficial: { room: "Kupferbau, Hörsaal 22" } })])[0]?.detail).toBe("inoffiziell: HS 22");
  });
});
