import { expect, it } from "vitest";
import { slotOfGroup } from "./groupSlot";

const TUESDAY = { weekday: 2, startMinute: 600, endMinute: 720 };
const WEDNESDAYS = ["2026-10-21", "2026-10-28"].map((date) => ({ date, startMinute: 855, endMinute: 945 }));
const WEDNESDAY = { weekday: 3, startMinute: 855, endMinute: 945 };

it.each([
  "Abgabe der Übungsblätter bis Dienstag 12 Uhr",
  "Anmeldung bis Dienstag, 20.10., 12 Uhr",
  "Anmeldung ab Montag, 10:00 Uhr",
  "Sprechstunde: Dienstag 10 Uhr",
  "Sprechstunde: Dienstag 10 - 12 Uhr",
  "Dienstag 10 - 12 Uhr Sprechstunde",
  "Dienstag 10 - 12, Fragestunde",
  "Please hand in by Monday 10 am",
  "Office hours: Tuesday 10 - 12",
  "Dienstag 10 Uhr",
])("takes no slot from the description %s", (description) => {
  expect(slotOfGroup("Gruppe 3", description, [])).toBeNull();
  expect(slotOfGroup("Gruppe 3", description, WEDNESDAYS)).toEqual({ slot: WEDNESDAY, sure: true });
});

it.each([
  ["Gruppe 3: Dienstag 10 - 12", "Abgabe bis Montag 10 Uhr", TUESDAY],
  ["Gruppe 3: Dienstag 10 - 12, Anmeldung bis 20.10.", "", TUESDAY],
  ["Gruppe 3: Dienstag 10 - 12", "HS 11", { ...TUESDAY, room: "11" }],
  ["Gruppe 3: Dienstag 10 Uhr", "Abgabe bis Montag 10 Uhr", { weekday: 2, startMinute: 600 }],
  ["Gruppe 3", "Dienstag 10 - 12, HS 11. Anmeldung bis 20.10.", { ...TUESDAY, room: "11" }],
  ["Gruppe 3", "WS 2026/27, Termin: dienstags 10 - 12 Uhr", TUESDAY],
  ["Gruppe 3 Dienstag", "10 - 12 Uhr", TUESDAY],
])("is sure of %s with the description %s", (title, description, slot) => {
  expect(slotOfGroup(title, description, [])).toEqual({ slot, sure: true });
});

it("takes a title's span before the sessions, and the sessions before its start alone", () => {
  expect(slotOfGroup("Gruppe 3: Dienstag 10 - 12", "", WEDNESDAYS)?.slot).toEqual(TUESDAY);
  expect(slotOfGroup("Gruppe 3: Dienstag 10 Uhr", "", WEDNESDAYS)?.slot).toEqual(WEDNESDAY);
});

it("only guesses from a slot in the middle of a description", () => {
  expect(slotOfGroup("Gruppe 3", "Wir treffen uns dienstags 10 - 12 Uhr.", [])).toEqual({ slot: TUESDAY, sure: false });
});

it.each(["Gruppe 3: Abgabe Dienstag 10:00", "Sprechstunde Dienstag 10 - 12", "Gruppe 3 bis Dienstag 12 Uhr"])(
  "takes no slot from the title %s",
  (title) => {
    expect(slotOfGroup(title, "", [])).toBeNull();
  },
);
