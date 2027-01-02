import { linkedPage } from "@studium-autopilot/bridge";
import { berlinToUtc, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { OUTDATED, timelineEnd, widgetTimelines } from "./timeline";
import { windowsWidgets } from "./windowsWidgets";

const snapshot: WidgetSnapshot = {
  generatedAt: berlinToUtc("2026-11-09", 9 * 60 + 30),
  today: "2026-11-09",
  weeks: [
    {
      monday: "2026-11-09",
      isoWeek: 46,
      empty: null,
      sessions: [
        {
          date: "2026-11-09",
          startMinute: 615,
          endMinute: 705,
          moduleCode: "B110",
          moduleName: "R&D <Methoden>",
          kind: "lecture",
          room: "HS 9",
          colour: 1,
          online: false,
          cancelReason: null,
          exception: false,
          placeholder: false,
        },
      ],
    },
  ],
  due: [
    {
      id: "central:steuern",
      kind: "deadline",
      start: "2026-11-11",
      end: "2026-11-11",
      startMinute: 720,
      title: "Anmeldefrist Steuern",
      estimated: false,
      resit: false,
    },
  ],
};
const nothing: WidgetSnapshot = { ...snapshot, weeks: [], due: [] };
const cards = windowsWidgets(snapshot, undefined, undefined);
const first = (widget: keyof typeof cards, of = cards) => of[widget].data.entries[0];

/** The names a template takes from the data at its place: `inner` has those under a `$data`. */
function names(node: unknown, found: Map<string, Set<string>>, place = ""): void {
  if (typeof node === "string") {
    const expressions = [...node.matchAll(/\$\{([^}]*)\}/g)].map((match) => match[1]!.replace(/'[^']*'/g, ""));
    for (const name of expressions.flatMap((words) => words.match(/(?<![.$\w])[a-z]\w*(?!\w*\()/gi) ?? []))
      found.set(place, (found.get(place) ?? new Set()).add(name));
  } else if (Array.isArray(node)) for (const one of node) names(one, found, place);
  else if (node && typeof node === "object") {
    const { $data, ...rest } = node as Record<string, unknown>;
    names(Object.values(rest), found, typeof $data === "string" ? $data.slice(2, -1) : place);
  }
}

describe("the cards for Windows' widget board", () => {
  it("change when the phones' widgets do, and end with them", () => {
    const phones = widgetTimelines(snapshot);
    const minute = (time: number) => Number(new Date(time).toISOString().replace(/\D/g, "").slice(0, 12));
    for (const widget of ["next", "today", "learn"] as const) {
      const { entries } = cards[widget].data;
      const times = phones[widget].slice(1).map(({ date }) => minute(date.getTime()));
      expect(entries.map(({ at }) => at)).toEqual([
        0,
        ...times,
        minute(timelineEnd(phones[widget], snapshot.generatedAt)),
      ]);
      expect(entries.at(-1)).toMatchObject({ sentence: OUTDATED });
    }
  });

  it("have a value for every place of their template, which would show its name otherwise", () => {
    for (const { template, data: all } of Object.values(cards)) {
      const wanted = new Map<string, Set<string>>();
      const { $data, ...inside } = template;
      expect($data).toContain("utcNow()");
      names(inside, wanted);
      for (const data of all.entries) {
        for (const [place, needed] of wanted)
          for (const one of place ? (data[place] as object[]) : [data])
            // The week's picture stands only where no sentence does.
            for (const name of needed)
              if (!("sentence" in one && one.sentence && /^(grid|alt)$/.test(name))) expect(one).toHaveProperty(name);
      }
    }
  });

  it("say there is no deadline only when there is none", () => {
    expect(first("today")).toMatchObject({ due: [{ title: "Anmeldefrist Steuern" }], noDeadline: "" });
    const empty = windowsWidgets(nothing, undefined, undefined);
    expect(first("today", empty)).toMatchObject({ due: [], noDeadline: "Keine Fristen" });
  });

  it("list the deadlines and exams after the next one, each with its kind", () => {
    const [deadline] = snapshot.due;
    const exam = {
      ...deadline!,
      id: "central:bwl",
      kind: "exam" as const,
      title: "BWL",
      start: "2026-11-18",
      end: "2026-11-18",
    };
    const both = windowsWidgets({ ...snapshot, due: [exam, deadline!] }, undefined, undefined);
    expect(first("next", both)).toMatchObject({
      due: [{ title: "Anmeldefrist Steuern", label: "" }],
      later: [
        {
          title: "BWL",
          when: "Prüfung · Mi 18.11. · in 9 Tagen · 12:00",
          link: "studiumautopilot://termine/central%3Abwl",
        },
      ],
    });
    // The board writes "Nächste Frist" over the card; that the next one is an exam it can't know.
    const alone = windowsWidgets({ ...snapshot, due: [exam] }, undefined, undefined);
    expect(first("next", alone)).toMatchObject({ due: [{ label: "Nächste Prüfung" }], later: [] });
  });

  it("name the day or week only where it isn't the one the widget is named after", () => {
    expect(first("today")).toMatchObject({ heading: "" });
    expect(first("week")).toMatchObject({ heading: "KW 46" });
    const evening = { ...snapshot, generatedAt: berlinToUtc("2026-11-08", 20 * 60), today: "2026-11-08" };
    expect(first("today", windowsWidgets(evening, undefined, undefined))).toMatchObject({ heading: "Morgen" });
  });

  it("open the page they are about", () => {
    expect(first("next")).toMatchObject({ link: "studiumautopilot://termine/central%3Asteuern" });
    expect(first("learn")).toMatchObject({ link: "studiumautopilot://lernplan" });
    // The app refuses to start on a link it doesn't know.
    for (const widget of ["next", "today", "week", "learn"] as const)
      expect(linkedPage(first(widget)?.link)).not.toBeNull();
    for (const id of ["ilias:exc/5310130/submission/1b6e9c7f/2026-11-18", "alma:20262/einführung in r&d/2026-11-18"]) {
      const due = [{ ...snapshot.due[0]!, id }];
      const { link } = first("next", windowsWidgets({ ...snapshot, due }, undefined, undefined))!;
      expect(linkedPage(link)).toBe(`/termine/${encodeURIComponent(id)}`);
    }
  });

  // The board reports a tap to Microsoft, an `Action.OpenUrl` with its address: a deadline's id.
  it("keep the page a tap opens from the board's own report", () => {
    expect(new Set(JSON.stringify(cards).match(/Action\.\w+/g))).toEqual(new Set(["Action.Execute"]));
  });

  it("draw the week with its names as text, and say it in words", () => {
    const { grid, alt } = first("week") as { grid: { light: string }; alt: string };
    expect(decodeURIComponent(grid.light)).toContain("R&amp;D");
    expect(alt).toContain("R&D");
    expect(alt).toMatch(/^Mo 9\. ab \d+ Uhr /);
  });

  it("draw a word too wide for its box narrower, not cut, and leave one that fits as it is", () => {
    const [plan] = snapshot.weeks;
    const sessions = plan!.sessions.map((session) => ({ ...session, moduleName: "Methoden" }));
    const drawn = (measure?: (words: string, font: string) => number) => {
      const week = first(
        "week",
        windowsWidgets({ ...snapshot, weeks: [{ ...plan!, sessions }] }, undefined, undefined, measure),
      );
      return decodeURIComponent((week as { grid: { light: string } }).grid.light);
    };
    expect(drawn()).toMatch(/textLength="[\d.]+" lengthAdjust="spacingAndGlyphs">Methoden</);
    expect(drawn()).toMatch(/text-anchor="start">HS\s9</);
    // As this PC measures it.
    expect(drawn((words, font) => (font.startsWith("600 10px Segoe UI") ? words.length : 0))).not.toContain(
      "textLength",
    );
  });
});
