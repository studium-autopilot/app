import { berlinToUtc, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { widgetColours } from "./colours";
import { clockMinutes, learnAt, learnProps } from "./learn";
import { classProps } from "./nextClass";

const colours = widgetColours();
const at = (date: string, clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return { date, minute: (h ?? 0) * 60 + (m ?? 0) };
};
const ms = (date: string, clock: string) => berlinToUtc(date, at(date, clock).minute);

function session(date: string, start: string, end: string, extra: Partial<WidgetSession> = {}): WidgetSession {
  return {
    date,
    startMinute: at(date, start).minute,
    endMinute: at(date, end).minute,
    moduleCode: "B110",
    moduleName: "BWL",
    kind: "lecture",
    room: "Kupferbau HS 25",
    colour: 1,
    online: false,
    cancelReason: null,
    exception: false,
    placeholder: false,
    ...extra,
  };
}

const snapshot: WidgetSnapshot = {
  generatedAt: ms("2026-11-09", "09:30"),
  today: "2026-11-09",
  weeks: [
    {
      monday: "2026-11-09",
      isoWeek: 46,
      empty: null,
      sessions: [
        session("2026-11-09", "10:15", "11:45"),
        session("2026-11-10", "08:15", "09:45", { cancelReason: "cancelled", exception: true }),
        session("2026-11-10", "16:15", "17:45", {
          moduleCode: undefined,
          kind: "seminar",
          room: undefined,
          online: true,
        }),
        session("2026-11-12", "10:15", "11:45", { placeholder: true }),
      ],
    },
  ],
  due: [],
};

describe("lock-screen next class (rule 10)", () => {
  it("names the next session by code and kind, never the course title, keeps a running one and skips cancelled/placeholders", () => {
    expect(classProps(snapshot, at("2026-11-09", "09:30")).items[0]).toMatchObject({
      title: "B110 · Vorlesung",
      code: "B110",
      room: "Kupferbau HS 25",
    });
    expect(classProps(snapshot, at("2026-11-09", "11:00")).items[0]).toMatchObject({ day: "jetzt", code: "B110" });
    expect(classProps(snapshot, at("2026-11-09", "18:00")).items[0]).toMatchObject({
      title: "Seminar",
      room: "online",
    });
    expect(classProps(snapshot, at("2026-11-11", "08:00")).items).toEqual([]);
  });

  it('writes the room above the clock in its shortest form, so the line stays whole (review 13.12.: "Kupferbau, Hörsa…")', () => {
    const hall: WidgetSnapshot = {
      ...snapshot,
      weeks: [
        {
          ...snapshot.weeks[0]!,
          sessions: [session("2026-11-09", "10:15", "11:45", { room: "Kupferbau, Hörsaal 21" })],
        },
      ],
    };
    const item = classProps(hall, at("2026-11-09", "09:30")).items[0];
    expect(item).toMatchObject({ inline: "10:15 B110 · HS 21", room: "Kupferbau, Hörsaal 21" });
    expect(item!.inline.length).toBeLessThanOrEqual(25);
  });
});

describe("lock-screen Lernen", () => {
  const learning: WidgetLearning = {
    plan: [
      { date: "2026-11-09", today: [{ minutes: 25 }], spent: 10 },
      { date: "2026-11-10", today: [{ minutes: 60 }], spent: 0 },
    ],
    cards: [
      { from: ms("2026-11-09", "09:30"), count: 16 },
      { from: ms("2026-11-10", "04:00"), count: 30 },
    ],
  };

  it("turns the plan over at midnight and the cards at the learning day's start", () => {
    expect(learnAt(learning, ms("2026-11-09", "23:00"), colours)).toMatchObject({
      value: "25 Min.",
      cards: "16 Karten",
    });
    expect(learnAt(learning, ms("2026-11-10", "01:00"), colours)).toMatchObject({
      value: "1 Std.",
      cards: "16 Karten",
    });
    expect(learnAt(learning, ms("2026-11-10", "04:00"), colours)).toMatchObject({
      value: "1 Std.",
      cards: "30 Karten",
    });
  });

  it("asks for the setup when nobody has set up the app, also days later", () => {
    const nobody: WidgetLearning = { plan: [], cards: [] };
    for (const day of ["2026-11-09", "2026-11-12"])
      expect(learnAt(nobody, ms(day, "09:30"), colours)).toMatchObject({ value: "einrichten", cards: "" });
    const later = ms("2026-11-15", "09:30");
    expect(learnAt({ ...learning, cards: [] }, later, colours).value).toBe("nichts eingeplant");
  });

  it('keeps the line above the clock whole: hours as h:mm (review 13.12.: "13 Ka…")', () => {
    expect(clockMinutes(25)).toBe("25 Min.");
    expect(clockMinutes(155)).toBe("2:35");
    expect(clockMinutes(60)).toBe("1:00");
    const props = learnProps({ today: [{ minutes: 155 }], spent: 0 }, 13, colours);
    expect(props.inline).toBe("Lernen: 2:35 · 13 Karten");
    expect(props.inline.length).toBeLessThanOrEqual(25);
    expect(learnProps({ today: [], spent: 30 }, 0, colours).inline).toBe("Lernen: geschafft");
    expect(learnProps({ today: [], spent: 0, asks: true }, 0, colours).inline).toBe("Lernen: einrichten");
  });
});
