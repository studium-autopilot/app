import { bundledCatalog, type CourseSeries, type Session } from "@studium-autopilot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

const given = vi.hoisted(() => ({
  snapshot: {} as Record<string, unknown>,
  now: { date: "2026-11-17", minute: 0 },
  put: [] as string[],
}));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useSnapshotSelector: <T,>(select: (s: typeof given.snapshot) => T) => select(given.snapshot),
  useActions: () => ({ settings: { putAwayLoginCard: async () => given.put.push("login") } }),
}));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: given.now.date, now: given.now, ms: 0 }) }));
vi.mock("../dates/useOpenExam", () => ({ useOpenExam: () => () => undefined }));
vi.mock("../model/modules", () => ({ useModuleColour: () => () => "#336699" }));

import { LoginCard } from "./LoginCard";
import { TodayNext } from "./TodayNext";

const course = (id: string, moduleCode: string, over: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source: "alma",
  moduleCode,
  kind: "lecture",
  title: id,
  semester: "WS 2026/27",
  ...over,
});
const lesson = (seriesId: string, date: string, hour: number, over: Partial<Session> = {}): Session => ({
  seriesId,
  date,
  startMinute: hour * 60,
  endMinute: hour * 60 + 90,
  room: `Raum ${hour}`,
  online: false,
  status: "normal",
  ...over,
});
const TUESDAY = "2026-11-17";
const uniLogin = { state: "verified", stored: true, userName: null, pausedUntil: null, interactive: null };
const loaded = {
  uniLogin,
  central: { state: "current", checkedAt: 1, notice: null },
  refresh: { lastSuccessAt: 1, feedsReadAt: { ilias: 1, alma: 1 }, running: false, problem: null },
};

beforeEach(() => {
  given.put.length = 0;
  given.now = { date: TUESDAY, minute: 7 * 60 };
  given.snapshot = {
    study: {
      catalog: bundledCatalog(),
      calendar: { semesters: [], examPeriods: [] },
      profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
      modules: [],
      events: [],
      eventStates: [],
      courses: [],
    },
    timetable: {
      series: [course("math", "S100"), course("law", "B180"), course("micro", "E210")],
      sessions: [
        lesson("law", TUESDAY, 8, { status: "cancelled", cancelledBy: "source" }),
        lesson("math", TUESDAY, 12),
        lesson("micro", TUESDAY, 16),
      ],
    },
    courseGroups: [],
    connections: loaded,
    settings: { loginCardPutAway: false },
  };
});
const shown = () => cleanText(renderUi(<TodayNext empty={null} />, { width: 393, height: 852 }).text());

describe("TodayNext", () => {
  it("names what falls out first, then the next class with time and room, then the rest of the day", () => {
    const text = shown();
    const order = ["Jahresabschluss", "fällt aus", "Mathe", "12:00–13:30 · Raum 12", "Mikro II", "bis 17:30 · Raum 16"];
    const places = order.map((words) => text.indexOf(words));
    expect(places, text).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("names the day of every class that isn't today's, and only of those", () => {
    // The cancelled class in the card says "heute"; the rest of the day needs no day.
    expect(shown()).toContain("bis 17:30 · Raum 16");
    expect(shown()).not.toMatch(/(heute|Di 17\.11\.) · bis 17:30/);
    const back = "2027-01-07";
    given.now = { date: "2026-12-24", minute: 10 * 60 };
    given.snapshot["timetable"] = {
      series: [course("math", "S100"), course("law", "B180"), course("micro", "E210")],
      sessions: [
        lesson("law", back, 8, { status: "cancelled", cancelledBy: "source" }),
        lesson("math", back, 12),
        lesson("micro", back, 16),
      ],
    };
    expect(shown()).toContain("Do 07.01. · bis 17:30 · Raum 16");
    expect(shown()).toMatch(/Do 07\.01\. · .*Mathe/s);
    given.now = { date: "2027-01-06", minute: 10 * 60 };
    expect(shown()).toContain("morgen · bis 17:30 · Raum 16");
  });

  it("says that it doesn't know before the first data, and what the week says once it knows", () => {
    given.snapshot["timetable"] = { series: [], sessions: [] };
    expect(shown()).toContain("Keine Lehrveranstaltungen");
    given.snapshot["connections"] = { ...loaded, central: { ...loaded.central, checkedAt: null } };
    expect(shown()).toContain("Noch nicht geladen");
    expect(shown()).not.toContain("Keine");
  });
});

describe("LoginCard", () => {
  const card = () => renderUi(<LoginCard />, { width: 393, height: 852 });
  const login = (over: object, putAway = false) => {
    given.snapshot["connections"] = { ...loaded, uniLogin: { ...uniLogin, ...over } };
    given.snapshot["settings"] = { loginCardPutAway: putAway };
  };

  it("leads to the login while there is none, until the student puts it away", () => {
    login({ stored: false, state: "none" });
    const later = card().findByLabel("Später");
    expect(card().text()).toContain("Mit der Uni verbinden");
    (later.props["onPress"] as () => void)();
    expect(given.put).toEqual(["login"]);
    login({ stored: false, state: "none" }, true);
    expect(card().text()).toBe("");
  });

  it("is away with a login, and stays for one the university refused", () => {
    expect(card().text()).toBe("");
    login({ state: "rejected" }, true);
    expect(card().text()).toContain("abgelehnt");
    expect(card().text()).not.toContain("Später");
  });
});
