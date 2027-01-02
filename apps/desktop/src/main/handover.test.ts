import { expect, it } from "vitest";
import { berlinToUtc } from "@studium-autopilot/core";
import type { DesktopReminder } from "@studium-autopilot/bridge";
import { handedOver, routeOfClick } from "./handover";

const at = (date: string, hour: number) => berlinToUtc(date, hour * 60);
const REMINDER: DesktopReminder = {
  id: "deadline-1",
  at: at("2026-11-16", 18),
  title: "Frist morgen",
  body: "Abgabe 3 in B110 morgen, 12:00",
  route: "/termine/a",
};

it("gives Windows the reminder with the words it needs once it was missed, for a day", () => {
  expect(handedOver(REMINDER)).toEqual({
    tag: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
    at: REMINDER.at,
    title: "Frist morgen",
    body: "Abgabe 3 in B110 morgen, 12:00",
    launch: "page:/termine/a",
    late: [
      {
        until: at("2026-11-17", 0),
        title: "Verpasste Erinnerung von heute, 18:00",
        body: "Frist morgen\nAbgabe 3 in B110 morgen, 12:00",
      },
      {
        until: at("2026-11-17", 18),
        title: "Verpasste Erinnerung von gestern, 18:00",
        body: "Frist morgen\nAbgabe 3 in B110 morgen, 12:00",
      },
    ],
  });
});

it("names a reminder the same each time, and anew when anything about it changed", () => {
  const tag = handedOver(REMINDER).tag;
  expect(handedOver({ ...REMINDER }).tag).toBe(tag);
  const changed: Partial<DesktopReminder>[] = [
    { id: "deadline-2" },
    { at: REMINDER.at + 60_000 },
    { title: "Frist heute" },
    { body: "Abgabe 3 in B110 morgen, 14:00" },
    { route: "/termine/b" },
  ];
  for (const change of changed) expect(handedOver({ ...REMINDER, ...change }).tag).not.toBe(tag);
});

it("opens the page of a clicked reminder, and none for anything else Windows hands back", () => {
  expect(routeOfClick(handedOver(REMINDER).launch)).toBe("/termine/a");
  for (const other of ["", "type=click&tag=1", "/termine/a", "page:", "page:https://example.org"])
    expect(routeOfClick(other)).toBeNull();
});
