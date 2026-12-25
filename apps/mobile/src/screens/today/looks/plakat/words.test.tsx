import { expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.safeArea,
);
vi.mock("expo-symbols", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import type { Block, Day, Registration } from "../dayTypes";
import { dayStates } from "../testing/dayStates";
import { farWords } from "./PlakatLead";
import { stripWords } from "./RegistrationStrip";

const BREAK = dayStates()["the Christmas break"] as Day;
const lead = BREAK.lead as Block;

it("counts the days to what they lead to: the break's end, or an exam that comes before it", () => {
  expect(farWords(BREAK, lead)).toEqual({ title: "Weihnachtspause", over: null });
  expect(farWords({ ...BREAK, pause: "Vorlesungsfrei" }, lead).title).toBe("vorlesungsfrei");
  // Lectures don't begin with the exam: "21 Tage vorlesungsfrei" would be wrong.
  expect(farWords({ ...BREAK, pause: "Vorlesungsfrei" }, { ...lead, exam: true })).toEqual({
    title: "bis zur Prüfung",
    over: "Vorlesungsfrei, noch",
  });
  expect(farWords({ ...BREAK, pause: null }, lead).title).toBe("bis Do 07.01.");
});

it("says the last day to register, a guessed end and a window without one as they are", () => {
  const item: Registration = {
    key: "r",
    count: 4,
    what: "4 Prüfungen nicht angemeldet",
    left: "noch 4 Tage",
    days: 4,
    warn: true,
    open: () => undefined,
  };
  expect(stripWords(item)).toEqual({ value: "4", headline: "Tage zum Anmelden", below: item.what });
  expect(stripWords({ ...item, days: 0, left: "nur noch heute" }).value).toBe("heute");
  expect(stripWords({ ...item, left: "noch 4 Tage · geschätzt" }).below).toBe(`${item.what}, geschätzt`);
  expect(stripWords({ ...item, days: null, left: "" })).toMatchObject({
    value: "4",
    headline: "Prüfungen nicht angemeldet",
  });
});
