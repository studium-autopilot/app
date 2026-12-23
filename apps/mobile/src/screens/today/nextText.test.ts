import {
  bundledCatalog,
  type CourseSeries,
  type NextItem,
  type Session,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { nextWords } from "./nextText";

const catalog = bundledCatalog();
const TODAY = "2026-11-16";
const HOUR = 60;

function lesson(session: Partial<Session> = {}, series: Partial<CourseSeries> = {}, groups = 0): NextItem {
  return {
    kind: "class",
    groups,
    series: {
      id: "s",
      source: "alma",
      moduleCode: "S100",
      kind: "lecture",
      title: "Mathematik",
      semester: "WS 2026/27",
      ...series,
    } as CourseSeries,
    session: {
      seriesId: "s",
      date: TODAY,
      startMinute: 10 * HOUR,
      endMinute: 12 * HOUR,
      room: "Hörsaal 21",
      online: false,
      status: "normal",
      ...session,
    },
  };
}

function exam(event: Partial<StudyEvent>): NextItem {
  const full = { id: "e", title: "Klausur S100 Mathe", start: "2027-02-08", ...event } as StudyEvent;
  return {
    kind: "exam",
    exam: {
      event: full,
      date: full.start,
      ...(full.startMinute === undefined ? {} : { startMinute: full.startMinute }),
      sitting: "main",
      interimTest: false,
      estimated: false,
      done: false,
      open: true,
    },
  } as NextItem;
}

const say = (item: NextItem, at = 7 * HOUR, today = TODAY) => {
  const words = nextWords(item, catalog, false, today, at);
  return { ...words, title: cleanText(words.title), lead: cleanText(words.lead), row: cleanText(words.row) };
};

describe("nextWords", () => {
  it("says when and where, then until when it runs", () => {
    expect(say(lesson())).toMatchObject({
      title: "Mathe · Vorlesung",
      states: [],
      lead: "heute · 10:00–12:00 · Hörsaal 21",
      row: "bis 12:00 · Hörsaal 21",
    });
    expect(say(lesson(), 10 * HOUR).lead).toBe("läuft bis 12:00 · Hörsaal 21");
  });

  it("names the day of a class of another day", () => {
    expect(say(lesson({ date: "2026-11-17" }), 20 * HOUR).lead).toBe("morgen · 10:00–12:00 · Hörsaal 21");
  });

  it("says a cancelled class falls out, without a room and never as running", () => {
    const off = say(lesson({ status: "cancelled" }), 11 * HOUR);
    expect(off.states).toEqual([{ label: "fällt aus", tone: "warn" }]);
    expect(off.row).toBe("bis 12:00");
  });

  it("says what changed, with the usual room or time beside the new one", () => {
    const room = { status: "changed", usual: { room: "Hörsaal 10", startMinute: 600, endMinute: 720 } } as const;
    expect(say(lesson(room))).toMatchObject({
      states: [{ label: "Raum geändert", tone: "warn" }],
      lead: "heute · 10:00–12:00 · Hörsaal 21 statt Hörsaal 10",
    });
    const time = { status: "changed", usual: { room: "Hörsaal 21", startMinute: 480, endMinute: 600 } } as const;
    expect(say(lesson(time), 10 * HOUR)).toMatchObject({
      states: [{ label: "Zeit geändert", tone: "warn" }],
      lead: "läuft bis 12:00 · 10:00–12:00 statt 08:00–10:00 · Hörsaal 21",
    });
  });

  it("claims no room and no group while the student's of several isn't known", () => {
    const words = say(lesson({}, { kind: "tutorial", group: "Gruppe 3" }, 2));
    expect(words.title).toBe("Mathe · Tutorium");
    expect(words.states).toEqual([{ label: "je nach Gruppe", tone: "neutral" }]);
    expect(words.lead).toBe("heute · 10:00–12:00 · 2 Gruppen");
  });

  it("keeps the cohort's word apart from the official room", () => {
    expect(say(lesson({ unofficial: { room: "Hörsaal 9" } }))).toMatchObject({
      lead: "heute · 10:00–12:00 · Hörsaal 21",
      chat: "inoffiziell: Hörsaal 9",
    });
  });

  it("says an exam's time, that it runs, and nothing it doesn't know", () => {
    const day = "2027-02-08";
    const timed = exam({ startMinute: 12 * HOUR, endMinute: 13.5 * HOUR });
    expect(say(timed, 8 * HOUR, day).lead).toBe("heute · 12:00–13:30");
    expect(say(timed, 12.5 * HOUR, day).lead).toBe("läuft bis 13:30");
    expect(say(exam({}), 8 * HOUR, day).lead).toBe("heute");
    expect(say(exam({ startMinute: 12 * HOUR }), 13 * HOUR, day).lead).toBe("läuft");
  });
});
